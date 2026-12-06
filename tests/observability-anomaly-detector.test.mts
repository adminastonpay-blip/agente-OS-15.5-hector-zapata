import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMetricAnomalies } from "../src/observability/anomaly-detector.ts";

const baseline = () => [
  { windowStartMs: 1000, windowEndMs: 61000, sampleCount: 100, errorCount: 1, p95LatencyMs: 200 },
  { windowStartMs: 61000, windowEndMs: 121000, sampleCount: 100, errorCount: 2, p95LatencyMs: 210 },
  { windowStartMs: 121000, windowEndMs: 181000, sampleCount: 100, errorCount: 1, p95LatencyMs: 205 },
  { windowStartMs: 181000, windowEndMs: 241000, sampleCount: 100, errorCount: 1, p95LatencyMs: 215 },
  { windowStartMs: 241000, windowEndMs: 301000, sampleCount: 100, errorCount: 2, p95LatencyMs: 200 },
];
const current = (overrides: Record<string, unknown> = {}) => ({
  windowStartMs: 301000, windowEndMs: 361000, sampleCount: 100,
  errorCount: 1, p95LatencyMs: 220, ...overrides,
});
const evaluate = (currentWindow = current(), baselineWindows = baseline(), evaluatedAtMs = 370000) =>
  evaluateMetricAnomalies({ evaluatedAtMs, baselineWindows, currentWindow } as any);

test("stable current window remains healthy against a multi-window baseline", async () => {
  const result = await evaluate();
  assert.equal(result.status, "healthy");
  assert.deepEqual(result.anomalies, []);
  assert.equal(result.baselineWindowCount, 5);
  assert.equal(result.baseline.errorRateMedian, 0.01);
  assert.match(result.evidenceDigest, /^[a-f0-9]{64}$/);
});

test("detects an error-rate spike below the absolute health threshold", async () => {
  const result = await evaluate(current({ errorCount: 5 }));
  assert.equal(result.status, "degraded");
  assert.ok(result.anomalies.some((a) => a.code === "error_rate_spike" && a.severity === "warning"));
});

test("detects p95 latency regression using median and MAD", async () => {
  const result = await evaluate(current({ p95LatencyMs: 900 }));
  assert.equal(result.status, "degraded");
  assert.ok(result.anomalies.some((a) => a.code === "p95_latency_spike"));
});

test("escalates extreme aggregate regressions to critical", async () => {
  const result = await evaluate(current({ errorCount: 30, p95LatencyMs: 6000 }));
  assert.equal(result.status, "degraded");
  assert.ok(result.anomalies.some((a) => a.code === "error_rate_spike" && a.severity === "critical"));
  assert.ok(result.anomalies.some((a) => a.code === "p95_latency_spike" && a.severity === "critical"));
});

test("robust median baseline resists one extreme historical outlier", async () => {
  const history = baseline();
  history[4] = { ...history[4], errorCount: 80, p95LatencyMs: 20000 };
  const result = await evaluate(current({ errorCount: 5, p95LatencyMs: 900 }), history);
  assert.equal(result.baseline.errorRateMedian, 0.01);
  assert.equal(result.baseline.p95LatencyMedianMs, 210);
  assert.ok(result.anomalies.some((a) => a.code === "error_rate_spike"));
  assert.ok(result.anomalies.some((a) => a.code === "p95_latency_spike"));
});

test("insufficient baseline or current samples never claims healthy", async () => {
  const noBaseline = await evaluate(current(), baseline().slice(0, 2));
  assert.equal(noBaseline.status, "unknown");
  assert.ok(noBaseline.anomalies.some((a) => a.code === "insufficient_baseline"));
  const sparse = await evaluate(current({ sampleCount: 3, errorCount: 0, p95LatencyMs: null }));
  assert.equal(sparse.status, "unknown");
  assert.ok(sparse.anomalies.some((a) => a.code === "insufficient_samples"));
});

test("stale current windows fail closed", async () => {
  const result = await evaluate(current(), baseline(), 600000);
  assert.equal(result.status, "unknown");
  assert.ok(result.anomalies.some((a) => a.code === "stale_window"));
});

test("overlapping, future, or inconsistent windows are invalid", async () => {
  const overlap = baseline();
  overlap[2] = { ...overlap[2], windowStartMs: 120000 };
  for (const input of [
    { evaluatedAtMs: 370000, baselineWindows: overlap, currentWindow: current() },
    { evaluatedAtMs: 300000, baselineWindows: baseline(), currentWindow: current() },
    { evaluatedAtMs: 370000, baselineWindows: baseline(), currentWindow: current({ errorCount: 101 }) },
    { evaluatedAtMs: 370000, baselineWindows: baseline(), currentWindow: current({ p95LatencyMs: -1 }) },
  ]) {
    const result = await evaluateMetricAnomalies(input as any);
    assert.equal(result.status, "unknown");
    assert.ok(result.anomalies.some((a) => a.code === "invalid_metrics"));
  }
});

test("evidence digest is deterministic and changes when aggregate metrics change", async () => {
  const first = await evaluate();
  const repeated = await evaluate();
  const changed = await evaluate(current({ p95LatencyMs: 221 }));
  assert.equal(first.evidenceDigest, repeated.evidenceDigest);
  assert.notEqual(first.evidenceDigest, changed.evidenceDigest);
});

test("report exposes aggregate evidence only, without tenant or request identifiers", async () => {
  const result = await evaluate();
  const serialized = JSON.stringify(result).toLowerCase();
  for (const forbidden of ["tenant_id", "actor_id", "authorization", "api_key", "ip_address", "route", "payload"]) {
    assert.ok(!serialized.includes(forbidden), forbidden);
  }
});
