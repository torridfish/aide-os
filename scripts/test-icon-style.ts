import test from "node:test";
import assert from "node:assert/strict";
import { resolveIconStyle } from "../lib/icon-style.ts";

test("resolves the available icon styles and safely defaults invalid values", () => {
  assert.equal(resolveIconStyle("bold"), "bold");
  assert.equal(resolveIconStyle("line"), "line");
  assert.equal(resolveIconStyle(null), "line");
  assert.equal(resolveIconStyle("unknown"), "line");
});
