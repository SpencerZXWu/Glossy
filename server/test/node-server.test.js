import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createHandler } from "../src/handler.js";
import { clientIpFrom, createRequestListener } from "../src/node-server.js";
import { createFileStore } from "../src/store-file.js";
import { isLanguageTag } from "../src/upstream.js";

const NOW = Date.parse("2025-09-01T10:00:00Z");
const silent = { log() {}, error() {} };

async function serve(t, { handler, maxBody } = {}) {
  const server = createServer(createRequestListener({ handler, log: silent, maxBody }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function startGlossy(t, { maxBody } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "glossy-cloud-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const calls = [];
  const ocrCalls = [];
  const handler = createHandler({
    store: createFileStore({ file: join(dir, "quota.json") }),
    ocrStore: createFileStore({ file: join(dir, "quota-month.json") }),
    upstream: {
      isLanguageTag,
      configured: true,
      ocrConfigured: true,
      ocrVendor: "baidu",
      translate: async (input) => {
        calls.push(input);
        return { ok: true, from: "en", to: "zh", translation: "你好" };
      },
      ocr: async (input) => {
        ocrCalls.push(input);
        return { ok: true, text: "recognized", language: "CHN_ENG" };
      },
    },
    config: {
      BAIDU_APP_ID: "app",
      BAIDU_KEY: "key",
      ENABLE_LEGACY_OCR: "1",
      IP_SALT: "salt",
      DAILY_CHARS_PER_CLIENT: "100",
      DAILY_CHARS_PER_IP: "150",
      DAILY_CHARS_TOTAL: "1000",
      MAX_CHARS_PER_REQUEST: "50",
      MAX_REQUESTS_PER_MINUTE: "30",
    },
    now: () => NOW,
  });

  return { base: await serve(t, { handler, maxBody }), calls, ocrCalls };
}

test("answers /v1/health over real HTTP", async (t) => {
  const { base } = await startGlossy(t);
  const response = await fetch(`${base}/v1/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "glossy-cloud",
    paused: false,
    ocrPaused: false,
    day: "2025-09-01",
    configured: true,
    ocr: true,
    ocrVendor: "baidu",
    vendors: [],
    // Whether the allowance it metters is one set of numbers for the whole
    // deployment. This one counts in one file, so it is its own only.
    counters: { shared: false },
    // Which of the switches about the builds this deployment serves are on.
    // All of them are off here, which is what a deployment that sets nothing
    // looks like — and what every App met before this field existed.
    version: { blockBelow: null, minVersion: null, announcement: false },
  });
});

test("carries a screenshot that is much bigger than a sentence", async (t) => {
  const image = Buffer.alloc(150 * 1024, 7).toString("base64");
  const { base, ocrCalls } = await startGlossy(t, {
    maxBody: (path) => (path === "/v1/ocr" ? 4 * 1024 * 1024 : 64 * 1024),
  });

  const response = await fetch(`${base}/v1/ocr`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId: "install-0001", image }),
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).text, "recognized");
  assert.equal(ocrCalls[0].image, image);

  const plain = await fetch(`${base}/v1/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId: "install-0001", text: "a".repeat(70 * 1024), to: "zh" }),
  });
  assert.equal(plain.status, 413, "其他接口仍然只收小请求");
});

test("translates through the whole stack and reports the usage", async (t) => {
  const { base, calls } = await startGlossy(t);

  const response = await fetch(`${base}/v1/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: "Good morning.",
      clientId: "client-0000000000000001",
      to: "zh",
      vendor: "Youdao",
    }),
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.translation, "你好");
  assert.equal(body.chars, 13);
  assert.deepEqual(body.usage, { client: 13, remaining: 87 });
  // The vendor the App picked travels to the upstream, lower-cased.
  assert.deepEqual(calls, [{ text: "Good morning.", from: "auto", to: "zh", vendor: "youdao" }]);

  const quota = await (await fetch(`${base}/v1/quota?client=client-0000000000000001`)).json();
  assert.equal(quota.usage.client, 13);
  assert.equal(quota.remaining, 87);
});

test("keeps working when the gateway adds a path prefix", async (t) => {
  const { base } = await startGlossy(t);

  const health = await fetch(`${base}/release/v1/health`);
  assert.equal(health.status, 200);

  const missing = await fetch(`${base}/release/nope`);
  assert.equal(missing.status, 404);
});

test("refuses a body over the cap without calling the handler", async (t) => {
  const { base, calls } = await startGlossy(t);

  const response = await fetch(`${base}/v1/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "x".repeat(70 * 1024), clientId: "client-0000000000000001", to: "zh" }),
  });

  assert.equal(response.status, 413);
  assert.equal((await response.json()).code, "too_long");
  assert.deepEqual(calls, []);
});

test("hands the address the gateway appended to the handler", async (t) => {
  const seen = [];
  const base = await serve(t, {
    handler: async (request) => {
      seen.push(request.headers.get("cf-connecting-ip"));
      return Response.json({ ok: true });
    },
  });

  await fetch(`${base}/v1/health`, { headers: { "x-forwarded-for": "203.0.113.7, 11.163.17.77, 10.132.167.34" } });
  await fetch(`${base}/v1/health`, { headers: { "x-real-ip": "8.8.8.8" } });
  await fetch(`${base}/v1/health`);

  assert.deepEqual(seen, ["203.0.113.7", "8.8.8.8", null]);
});

test("reads a client address out of whichever header is present", () => {
  assert.equal(clientIpFrom({ "x-forwarded-for": "203.0.113.7" }), "203.0.113.7");
  // 网关追加的边缘节点和内网跳转每个请求都不一样，必须跳过它们。
  assert.equal(clientIpFrom({ "x-forwarded-for": "203.0.113.7, 11.163.17.77, 10.132.167.34" }), "203.0.113.7");
  // 客户端自己伪造的前缀同样落在最后两段之外，不会被当成真实地址。
  assert.equal(clientIpFrom({ "x-forwarded-for": "7.7.7.7, 203.0.113.7, 11.163.17.77, 10.132.167.34" }), "203.0.113.7");
  assert.equal(clientIpFrom({ "x-forwarded-for": ["203.0.113.7", "11.163.17.77, 10.132.167.34"] }), "203.0.113.7");
  assert.equal(clientIpFrom({ "x-real-ip": "203.0.113.7" }), "203.0.113.7");
  assert.equal(clientIpFrom({}, ["x-forwarded-for"]), "");
});
