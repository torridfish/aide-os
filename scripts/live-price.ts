import assert from "node:assert/strict";
import { priceResult } from "../lib/live/price.ts";
import { priceTools } from "../lib/live/tools.ts";

// Deliberately not mocked: invokes the installed Hermes terminal tool and public TWSE API.
const result = priceResult.parse(await priceTools("hermes")!.getPrice.execute!({ symbol: "2330" }, { toolCallId: "live", messages: [] }));
assert.equal(result.demo, false);
assert.ok(result.ok, "TWSE lookup must succeed; inspect the server error above");
assert.equal(result.symbol, "2330");
assert.ok(result.price > 0);
assert.ok(result.asOf);
console.log(JSON.stringify({ mode: "real-hermes-terminal-tool", result }, null, 2));
