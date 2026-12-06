import test from "node:test";
import assert from "node:assert/strict";
import { withOperationSpan } from "../src/observability/operation-span.ts";
import type { TraceContext } from "../src/observability/request-span.ts";

const trace: TraceContext = {
  traceId: "a".repeat(32),
  spanId: "b".repeat(16),
  parentSpanId: null,
  traceparent: `00-${"a".repeat(32)}-${"b".repeat(16)}-01`,
};

async function capture<T>(run: () => Promise<T>) {
  const originalLog = console.log;
  const originalWarn = console.warn;
  const logs: string[] = [];
  const warnings: string[] = [];
  console.log = (value?: unknown) => logs.push(String(value));
  console.warn = (value?: unknown) => warnings.push(String(value));
  try {
    return { value: await run(), logs, warnings };
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
  }
}

test("emits a correlated child span with bounded operation and outcome fields", async () => {
  const points: any[] = [];
  const captured = await capture(() => withOperationSpan(
    trace,
    { DEPLOY_PROFILE: "staging-test", OBSERVABILITY: { writeDataPoint: (point) => points.push(point) } },
    "audit.chain_verify",
    async () => ({ state: "verified" }),
    () => "success",
  ));
  assert.deepEqual(captured.value.value, { state: "verified" });
  assert.match(captured.value.spanId, /^[a-f0-9]{16}$/);
  assert.equal(captured.logs.length, 1);
  const span = JSON.parse(captured.logs[0]);
  assert.equal(span.schema, "aston.operation.span.v1");
  assert.equal(span.trace_id, trace.traceId);
  assert.equal(span.parent_span_id, trace.spanId);
  assert.equal(span.span_id, captured.value.spanId);
  assert.equal(span.operation_id, captured.value.spanId);
  assert.equal(span.operation, "audit.chain_verify");
  assert.equal(span.outcome, "success");
  assert.equal(points.length, 1);
  assert.deepEqual(points[0].blobs, ["audit.chain_verify", "success", "staging-test"]);
});

test("records an error outcome and rethrows dependency exceptions without leaking details", async () => {
  const captured = await capture(async () => {
    await assert.rejects(
      withOperationSpan(trace, {}, "d1.health_probe", async () => {
        throw new Error("private tenant payload");
      }, () => "success"),
      /private tenant payload/,
    );
  });
  assert.equal(captured.logs.length, 1);
  const span = JSON.parse(captured.logs[0]);
  assert.equal(span.outcome, "error");
  assert.equal(span.operation, "d1.health_probe");
  assert.ok(!captured.logs[0].includes("private tenant payload"));
});

test("classify failures are recorded as errors and propagated", async () => {
  const captured = await capture(async () => {
    await assert.rejects(
      withOperationSpan(trace, {}, "audit.external_anchor_verify", async () => true, () => {
        throw new Error("classifier failure");
      }),
      /classifier failure/,
    );
  });
  assert.equal(JSON.parse(captured.logs[0]).outcome, "error");
});

test("telemetry sink failure is non-fatal and warning is redacted", async () => {
  const captured = await capture(() => withOperationSpan(
    trace,
    { OBSERVABILITY: { writeDataPoint: () => { throw new Error("sink credential"); } } },
    "d1.health_probe",
    async () => 42,
    () => "success",
  ));
  assert.equal(captured.value.value, 42);
  assert.equal(captured.logs.length, 1);
  assert.equal(captured.warnings.length, 1);
  assert.ok(!captured.warnings[0].includes("sink credential"));
});

test("unavailable dependencies are distinguished from errors", async () => {
  const captured = await capture(() => withOperationSpan(
    trace, {}, "audit.external_anchor_verify",
    async () => ({ available: false }),
    () => "unavailable",
  ));
  const span = JSON.parse(captured.logs[0]);
  assert.equal(span.outcome, "unavailable");
  assert.equal(span.result_code, 0);
});


test("runtime-invalid outcome is rejected and never becomes a telemetry dimension", async () => {
  const captured = await capture(async () => {
    await assert.rejects(
      withOperationSpan(
        trace, {}, "d1.health_probe",
        async () => 1,
        (() => "tenant-secret-label") as any,
      ),
      /invalid_operation_outcome/,
    );
  });
  assert.equal(captured.logs.length, 1);
  const span = JSON.parse(captured.logs[0]);
  assert.equal(span.outcome, "error");
  assert.equal(span.operation, "d1.health_probe");
  assert.ok(!captured.logs[0].includes("tenant-secret-label"));
});

test("runtime-invalid operation is rejected before dependency execution or telemetry", async () => {
  let executed = false;
  const captured = await capture(async () => {
    await assert.rejects(
      withOperationSpan(
        trace, {}, "tenant-secret-operation" as any,
        async () => { executed = true; return 1; },
        () => "success",
      ),
      /invalid_operation_name/,
    );
  });
  assert.equal(executed, false);
  assert.equal(captured.logs.length, 0);
});
