/**
 * Deterministic multi-window anomaly evaluator for pre-aggregated metrics.
 * The caller must supply windows from one already-authorized tenant scope.
 * This module accepts no tenant, actor, route, credential, or payload fields.
 * It performs no I/O and its digest is an ephemeral fingerprint, not an attestation.
 */

export type AnomalyStatus = "healthy" | "degraded" | "unknown";
export type AnomalyCode =
  | "invalid_metrics"
  | "insufficient_baseline"
  | "insufficient_samples"
  | "stale_window"
  | "error_rate_spike"
  | "p95_latency_spike";
export type AnomalySeverity = "warning" | "critical";

export interface MetricWindow {
  windowStartMs: number;
  windowEndMs: number;
  sampleCount: number;
  errorCount: number;
  p95LatencyMs: number | null;
}

export interface AnomalyEvaluationInput {
  evaluatedAtMs: number;
  /** Chronologically ordered, non-overlapping baseline windows from one tenant scope. */
  baselineWindows: readonly MetricWindow[];
  currentWindow: MetricWindow;
}

export interface DetectedMetricAnomaly {
  code: "error_rate_spike" | "p95_latency_spike";
  severity: AnomalySeverity;
  observed: number;
  baselineMedian: number;
  baselineMad: number;
  threshold: number;
}

export interface AnomalyEvidence {
  schema: "aston.observability.anomaly.v1";
  status: AnomalyStatus;
  evaluatedAtMs: number;
  baselineWindowCount: number;
  current: {
    windowStartMs: number;
    windowEndMs: number;
    sampleCount: number;
    errorCount: number;
    errorRate: number | null;
    p95LatencyMs: number | null;
  };
  baseline: {
    errorRateMedian: number | null;
    errorRateMad: number | null;
    p95LatencyMedianMs: number | null;
    p95LatencyMadMs: number | null;
  };
  anomalies: Array<{
    code: AnomalyCode;
    severity: AnomalySeverity;
    observed?: number;
    threshold?: number;
  }>;
  thresholds: typeof ANOMALY_THRESHOLDS;
  /** SHA-256 over the sanitized report; not signed, durable, or externally anchored. */
  evidenceDigest: string;
}

export const ANOMALY_THRESHOLDS = Object.freeze({
  minBaselineWindows: 3,
  maxBaselineWindows: 24,
  minSamplesPerWindow: 5,
  maxSamplesPerWindow: 1_000_000,
  maxWindowMs: 86_400_000,
  maxCurrentWindowAgeMs: 120_000,
  madScale: 1.4826,
  errorRateMadMultiplier: 3,
  errorRateMinimumIncrease: 0.02,
  p95MadMultiplier: 3,
  p95MinimumIncreaseMs: 100,
  p95MinimumRatio: 2,
  criticalErrorRate: 0.25,
  criticalP95LatencyMs: 5_000,
});

function safeInt(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
}

function validWindow(value: unknown, evaluatedAtMs: number, allowSparse: boolean): value is MetricWindow {
  if (!value || typeof value !== "object") return false;
  const w = value as MetricWindow;
  if (!safeInt(w.windowStartMs, 1, Number.MAX_SAFE_INTEGER) ||
      !safeInt(w.windowEndMs, 1, Number.MAX_SAFE_INTEGER) ||
      w.windowStartMs >= w.windowEndMs || w.windowEndMs > evaluatedAtMs ||
      w.windowEndMs - w.windowStartMs > ANOMALY_THRESHOLDS.maxWindowMs ||
      !safeInt(w.sampleCount, 0, ANOMALY_THRESHOLDS.maxSamplesPerWindow) ||
      !safeInt(w.errorCount, 0, w.sampleCount)) return false;
  if (allowSparse && w.sampleCount < ANOMALY_THRESHOLDS.minSamplesPerWindow) {
    return w.p95LatencyMs === null ||
      (typeof w.p95LatencyMs === "number" && Number.isFinite(w.p95LatencyMs) && w.p95LatencyMs >= 0);
  }
  return w.sampleCount >= ANOMALY_THRESHOLDS.minSamplesPerWindow &&
    typeof w.p95LatencyMs === "number" && Number.isFinite(w.p95LatencyMs) && w.p95LatencyMs >= 0;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function medianAbsoluteDeviation(values: number[], center: number): number {
  return median(values.map((value) => Math.abs(value - center)));
}

async function sha256Json(payload: object): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payload)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeWindow(value: unknown): AnomalyEvidence["current"] {
  const w = value && typeof value === "object" ? value as Partial<MetricWindow> : {};
  const start = safeInt(w.windowStartMs, 1, Number.MAX_SAFE_INTEGER) ? w.windowStartMs : 0;
  const end = safeInt(w.windowEndMs, 1, Number.MAX_SAFE_INTEGER) ? w.windowEndMs : 0;
  const samples = safeInt(w.sampleCount, 0, ANOMALY_THRESHOLDS.maxSamplesPerWindow) ? w.sampleCount : 0;
  const errors = safeInt(w.errorCount, 0, samples) ? w.errorCount : 0;
  const p95 = typeof w.p95LatencyMs === "number" && Number.isFinite(w.p95LatencyMs) && w.p95LatencyMs >= 0
    ? w.p95LatencyMs : null;
  return {
    windowStartMs: start,
    windowEndMs: end,
    sampleCount: samples,
    errorCount: errors,
    errorRate: samples > 0 ? errors / samples : null,
    p95LatencyMs: p95,
  };
}

/**
 * Compares the current aggregate window with a robust median/MAD baseline.
 * Invalid, stale, or under-sampled input returns `unknown` and never healthy.
 */
export async function evaluateMetricAnomalies(input: AnomalyEvaluationInput): Promise<AnomalyEvidence> {
  const evaluatedAtMs = safeInt(input?.evaluatedAtMs, 1, Number.MAX_SAFE_INTEGER) ? input.evaluatedAtMs : 0;
  const baselineWindows = Array.isArray(input?.baselineWindows) ? input.baselineWindows : [];
  const current = safeWindow(input?.currentWindow);
  const report: Omit<AnomalyEvidence, "evidenceDigest"> = {
    schema: "aston.observability.anomaly.v1",
    status: "unknown",
    evaluatedAtMs,
    baselineWindowCount: baselineWindows.length,
    current,
    baseline: {
      errorRateMedian: null,
      errorRateMad: null,
      p95LatencyMedianMs: null,
      p95LatencyMadMs: null,
    },
    anomalies: [],
    thresholds: ANOMALY_THRESHOLDS,
  };

  const invalid = !safeInt(input?.evaluatedAtMs, 1, Number.MAX_SAFE_INTEGER) ||
    !Array.isArray(input?.baselineWindows) ||
    baselineWindows.length > ANOMALY_THRESHOLDS.maxBaselineWindows ||
    !validWindow(input?.currentWindow, evaluatedAtMs, true) ||
    baselineWindows.some((window) => !validWindow(window, evaluatedAtMs, false));

  if (!invalid) {
    for (let index = 1; index < baselineWindows.length; index++) {
      if (baselineWindows[index - 1].windowEndMs > baselineWindows[index].windowStartMs) {
        report.anomalies.push({ code: "invalid_metrics", severity: "critical" });
        break;
      }
    }
    const lastBaseline = baselineWindows[baselineWindows.length - 1];
    if (lastBaseline && lastBaseline.windowEndMs > input.currentWindow.windowStartMs) {
      report.anomalies.push({ code: "invalid_metrics", severity: "critical" });
    }
  }

  if (invalid || report.anomalies.some((anomaly) => anomaly.code === "invalid_metrics")) {
    if (!report.anomalies.some((anomaly) => anomaly.code === "invalid_metrics")) {
      report.anomalies.push({ code: "invalid_metrics", severity: "critical" });
    }
    return { ...report, evidenceDigest: await sha256Json(report) };
  }

  if (baselineWindows.length < ANOMALY_THRESHOLDS.minBaselineWindows) {
    report.anomalies.push({
      code: "insufficient_baseline",
      severity: "warning",
      observed: baselineWindows.length,
      threshold: ANOMALY_THRESHOLDS.minBaselineWindows,
    });
  }
  if (current.sampleCount < ANOMALY_THRESHOLDS.minSamplesPerWindow) {
    report.anomalies.push({
      code: "insufficient_samples",
      severity: "warning",
      observed: current.sampleCount,
      threshold: ANOMALY_THRESHOLDS.minSamplesPerWindow,
    });
  }
  const age = evaluatedAtMs - current.windowEndMs;
  if (age > ANOMALY_THRESHOLDS.maxCurrentWindowAgeMs) {
    report.anomalies.push({
      code: "stale_window",
      severity: "warning",
      observed: age,
      threshold: ANOMALY_THRESHOLDS.maxCurrentWindowAgeMs,
    });
  }

  if (baselineWindows.length >= ANOMALY_THRESHOLDS.minBaselineWindows) {
    const errorRates = baselineWindows.map((window) => window.errorCount / window.sampleCount);
    const latencies = baselineWindows.map((window) => window.p95LatencyMs as number);
    const errorMedian = median(errorRates);
    const errorMad = medianAbsoluteDeviation(errorRates, errorMedian);
    const latencyMedian = median(latencies);
    const latencyMad = medianAbsoluteDeviation(latencies, latencyMedian);
    report.baseline = {
      errorRateMedian: errorMedian,
      errorRateMad: errorMad,
      p95LatencyMedianMs: latencyMedian,
      p95LatencyMadMs: latencyMad,
    };

    const enoughCurrentSamples = current.sampleCount >= ANOMALY_THRESHOLDS.minSamplesPerWindow;
    const freshCurrentWindow = age <= ANOMALY_THRESHOLDS.maxCurrentWindowAgeMs;
    if (enoughCurrentSamples && freshCurrentWindow) {
      const errorThreshold = Math.max(
        errorMedian + ANOMALY_THRESHOLDS.errorRateMadMultiplier * ANOMALY_THRESHOLDS.madScale * errorMad,
        errorMedian + ANOMALY_THRESHOLDS.errorRateMinimumIncrease,
      );
      if (current.errorRate !== null && current.errorRate > errorThreshold) {
        report.anomalies.push({
          code: "error_rate_spike",
          severity: current.errorRate >= ANOMALY_THRESHOLDS.criticalErrorRate ? "critical" : "warning",
          observed: current.errorRate,
          threshold: errorThreshold,
        });
      }

      const latencyThreshold = Math.max(
        latencyMedian + ANOMALY_THRESHOLDS.p95MadMultiplier * ANOMALY_THRESHOLDS.madScale * latencyMad,
        latencyMedian * ANOMALY_THRESHOLDS.p95MinimumRatio,
        latencyMedian + ANOMALY_THRESHOLDS.p95MinimumIncreaseMs,
      );
      if (current.p95LatencyMs !== null && current.p95LatencyMs > latencyThreshold) {
        report.anomalies.push({
          code: "p95_latency_spike",
          severity: current.p95LatencyMs >= ANOMALY_THRESHOLDS.criticalP95LatencyMs ? "critical" : "warning",
          observed: current.p95LatencyMs,
          threshold: latencyThreshold,
        });
      }
    }
  }

  const degraded = report.anomalies.some((anomaly) =>
    anomaly.code === "error_rate_spike" || anomaly.code === "p95_latency_spike");
  const unknown = report.anomalies.some((anomaly) =>
    anomaly.code === "insufficient_baseline" || anomaly.code === "insufficient_samples" || anomaly.code === "stale_window");
  report.status = degraded ? "degraded" : unknown ? "unknown" : "healthy";
  return { ...report, evidenceDigest: await sha256Json(report) };
}
