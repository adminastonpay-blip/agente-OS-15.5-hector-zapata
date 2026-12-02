# ASTON Observability — multi-window anomaly evaluator

## Purpose

`src/observability/anomaly-detector.ts` adds a deterministic evaluator for detecting regressions in aggregate error rate and p95 latency. It compares one current window with 3–24 historical windows from the **same already-authorized tenant scope**.

It complements the single-baseline relative regression check in `evaluateOperationalHealth`: this module uses a robust median/MAD baseline across multiple historical windows and does not replace the existing health evaluator.

## Method

- Baseline center: median of per-window rates/latencies.
- Dispersion: median absolute deviation (MAD), scaled by 1.4826.
- Error-rate alert threshold: the greater of baseline median + 3 scaled MADs or baseline median + 2 percentage points.
- p95 latency alert threshold: the greatest of baseline median + 3 scaled MADs, 2× baseline median, or baseline median + 100 ms.
- Extreme values are marked critical at 25% error rate or 5,000 ms p95; other detected regressions are warnings.
- Windows must be chronological, non-overlapping, bounded to 24 hours, and contain valid aggregate counters. Current windows older than 120 seconds or with fewer than five samples return `unknown`, never `healthy`.

The median/MAD approach is robust to a single extreme historical window. Each baseline window has equal weight; the caller is responsible for using comparable window sizes and one tenant scope per evaluation.

## Security and operational boundary

- The evaluator accepts only aggregate counters and latency values. It does not accept or emit tenant IDs, actor IDs, routes, credentials, IPs, request bodies, or payloads.
- The caller must authorize and tenant-scope the source data before invoking the evaluator. This pure function does not enforce identity or storage isolation.
- No storage, network, telemetry, or control action is performed. A detected anomaly is evidence for an operator; it does not trigger a write, mitigation, approval, kill switch, or automated remediation.
- `evidenceDigest` is a deterministic SHA-256 fingerprint of the sanitized report. It is ephemeral and is not a signature, persistent audit record, external timestamp, or attestation.
- This change is a tested library prototype only. It is not wired to Analytics Engine, D1, Durable Objects, an alerting route, or deployed Cloudflare infrastructure.
