# ASTON OS — Relative error-rate anomaly detection

The deterministic health evaluator now accepts an optional `baselineErrorRate` alongside the existing latency baseline. The value must be a finite ratio in the inclusive range `[0, 1]` and must represent a trusted aggregate for the same tenant/service scope and a comparable prior window. The evaluator itself is pure and does not retrieve or persist baselines.

A relative regression is considered only when the current window has at least `HEALTH_THRESHOLDS.minSamples` observations. The warning threshold is the greater of three times the baseline rate and the baseline plus two percentage points. This detects a material deterioration before the absolute five-percent error-rate threshold while avoiding division by zero and low-sample relative alerts.

`error_rate_regression` contributes to `degraded` status. It is a warning, while the existing absolute `high_error_rate` rule continues to control its own warning/critical severity. Both signals may appear in one report. Insufficient samples and stale windows still prevent a healthy result.

The optional field is additive: callers that omit `baselineErrorRate` retain the previous evaluation behavior. The evidence report includes the validated baseline value, so its SHA-256 fingerprint changes when the baseline changes. The digest remains an ephemeral integrity fingerprint, not a signature or durable attestation.

No automated remediation, tenant selection, authorization decision, or sensitive action is triggered by this anomaly. Human approval and existing SafetyInterlock controls remain unchanged.
