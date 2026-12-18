/** Legacy fallback and opt-in manual cloud routing. */

import assert from "node:assert/strict";
import test from "node:test";

import { VENDORS, createUpstream, tencentMtWanted, upstreamConfigured } from "../src/upstream.js";

/** The pair the reader signs with, which is also this engine's. */
const KEYS = { TENCENT_SECRET_ID: "id-1", TENCENT_SECRET_KEY: "key-1" };

test("tencent machine translation is off unless a deployment asks for it", () => {
  // Reading pictures and translating text are separate products on that
  // account, so the keys being there says nothing about the second one. A
  // backend that answers every request with "not opened" is worse than one that
  // is not in the chain at all.
  assert.equal(tencentMtWanted(KEYS), false);
  assert.equal(tencentMtWanted({ ...KEYS, TENCENT_MT: "0" }), false);
  assert.equal(tencentMtWanted({ ...KEYS, TENCENT_MT: "off" }), false);
  assert.equal(tencentMtWanted({ ...KEYS, TENCENT_MT: "  " }), false);
  assert.equal(tencentMtWanted({ TENCENT_MT: "1" }), false, "no keys, no backend");
  assert.equal(tencentMtWanted({ ...KEYS, TENCENT_MT: "1" }), true);
  assert.equal(tencentMtWanted({ ...KEYS, TENCENT_MT: " on " }), true);
});

test("it is the last engine in the chain, and only when it is on", () => {
  const off = createUpstream({ BAIDU_APP_ID: "app", BAIDU_KEY: "key", ...KEYS });
  assert.deepEqual(off.vendors, ["baidu"]);
  assert.equal(upstreamConfigured(KEYS), false, "a reader alone is not a translator");

  const on = createUpstream({ BAIDU_APP_ID: "app", BAIDU_KEY: "key", ...KEYS, TENCENT_MT: "1" });
  assert.deepEqual(on.vendors, ["baidu", "tencent"]);
  // A deployment that opened nothing but this still has something to translate
  // with, which is what the health endpoint reports.
  assert.equal(upstreamConfigured({ ...KEYS, TENCENT_MT: "1" }), true);
});

test("Tencent stays outside the automatic vendor preferences", () => {
  assert.equal(VENDORS.includes("tencent"), false);
});

test("manual engines are isolated from the normal fallback chain", async t => {
  const config = { ...KEYS, TENCENT_MT: "1", LLM_API_KEY: "fake", CLOUD_CHOICES: "tencent,llm" };
  assert.deepEqual(createUpstream({ CLOUD_CHOICES: "tencent,llm" }).selectable, []);
  const relay = createUpstream(config);
  assert.deepEqual(relay.selectable, ["llm", "tencent"]);
  const urls = [];
  t.mock.method(globalThis, "fetch", async url => {
    urls.push(String(url));
    return new Response("{}", { status: 503 });
  });
  const input = { text: "Hello", from: "en", to: "zh-CN" };
  assert.equal((await relay.translate(input)).code, "not_configured");
  assert.equal(urls.length, 0);
  for (const vendor of ["tencent", "llm"]) {
    assert.equal((await relay.translate({ ...input, vendor })).vendor, vendor);
  }
  assert.equal(urls.length, 2);
  assert.match(urls[0], /tencentcloudapi/);
  assert.match(urls[1], /bigmodel/);
});
