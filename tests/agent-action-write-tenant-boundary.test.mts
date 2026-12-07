import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("AGENT-TEN-WRITE-01 / every agent action status write is scoped by tenant and plan", () => {
  const source = readFileSync(new URL("../src/agents/governed.ts", import.meta.url), "utf8");
  const updates = [...source.matchAll(/UPDATE agent_actions SET[\\s\\S]*?WHERE ([^\x60]+)\x60/g)];
  assert.equal(updates.length, 3, "expected blocked (risk + access) and executed action writes");
  for (const update of updates) {
    assert.match(update[1], /tenant = \\?/);
    assert.match(update[1], /plan_id = \\?/);
    assert.match(update[1], /id = \\?/);
  }
  assert.doesNotMatch(source, /UPDATE agent_actions SET[^\\x60]*WHERE id = \\?/);
});
