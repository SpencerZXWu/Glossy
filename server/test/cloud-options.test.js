import "../src/node-crypto.js";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createUpstream } from "../src/upstream.js";
import { createHandler } from "../src/handler.js";

const keys = {
  DEEPSEEK_API_KEY: "fake-ds", MICROSOFT_KEY: "fake-ms", CAIYUN_TOKEN: "fake-cy",
  NIUTRANS_API_KEY: "fake-niu", NIUTRANS_APP_ID: "demo",
};
const names = ["deepseek", "microsoft", "caiyun", "niutrans"];
const config = { ...keys, CLOUD_CHOICES: names.join(",") };
const input = { text: "Hello &= 你好", from: "auto", to: "zh-CN" };

function mock(t, data, status = 200) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: new URL(url), headers: options.headers, body: JSON.parse(options.body) });
    return Response.json(data, { status });
  });
  return calls;
}

test("manual providers require valid configuration and an explicit selection", async t => {
  const calls = mock(t, {});
  assert.deepEqual(createUpstream(keys).selectable, []);
  assert.deepEqual(createUpstream({ CLOUD_CHOICES: config.CLOUD_CHOICES, NIUTRANS_APP_ID: "one" }).selectable, []);
  const relay = createUpstream(config);
  assert.deepEqual(relay.selectable, names);
  assert.equal((await relay.translate(input)).code, "not_configured");
  const handle = createHandler({ upstream: createUpstream(keys), store: { shared: true }, config: {} });
  for (const vendor of names) {
    const result = await handle(new Request("https://example.test/v1/translate", {
      method: "POST", body: JSON.stringify({ ...input, clientId: "install-0001", vendor }),
    }));
    assert.equal(result.status, 503);
  }
  assert.equal(calls.length, 0);
});

test("DeepSeek uses Flash without thinking or tool calls, limits output and keeps the key server-side", async t => {
  const calls = mock(t, { choices: [{ message: { content: '{"translation":"你好","sourceLang":"en"}' } }] });
  const result = await createUpstream(config).translate({ ...input, vendor: "deepseek" });
  assert.equal(result.translation, "你好");
  const [{ url, headers, body }] = calls;
  assert.equal(url.href, "https://api.deepseek.com/chat/completions");
  assert.equal(headers.Authorization, "Bearer fake-ds");
  assert.equal(body.model, "deepseek-flash");
  assert.equal(body.thinking.type, "disabled");
  assert.equal(body.max_tokens, 2048);
  assert.equal(body.tools, undefined);
  assert.equal(JSON.stringify(result).includes("fake-ds"), false);
});

test("Azure endpoints, auto detection and Chinese script tags", async t => {
  const calls = mock(t, [{ detectedLanguage: { language: "zh-Hant" }, translations: [{ text: "你好" }] }]);
  const result = await createUpstream(config).translate({ ...input, vendor: "microsoft" });
  assert.equal(result.from, "zh-TW");
  assert.equal(calls[0].url.hostname, "api.cognitive.microsofttranslator.com");
  assert.equal(calls[0].url.searchParams.get("to"), "zh-Hans");
  assert.equal(calls[0].url.searchParams.has("from"), false);
  assert.equal(calls[0].headers["Ocp-Apim-Subscription-Key"], keys.MICROSOFT_KEY);
  assert.deepEqual(calls[0].body, [{ Text: input.text }]);
  await createUpstream({ ...config, MICROSOFT_CLOUD: "china", MICROSOFT_REGION: "chinaeast2" })
    .translate({ ...input, from: "zh-TW", vendor: "microsoft" });
  assert.equal(calls[1].url.hostname, "api.translator.azure.cn");
  assert.equal(calls[1].url.searchParams.get("from"), "zh-Hant");
  assert.equal(calls[1].headers["Ocp-Apim-Subscription-Region"], "chinaeast2");
});

test("Caiyun submits one element and rejects unsupported directions before network access", async t => {
  const calls = mock(t, { target: ["你好"] });
  const relay = createUpstream(config);
  const result = await relay.translate({ ...input, vendor: "caiyun" });
  assert.equal(result.translation, "你好");
  assert.equal(calls[0].headers["X-Authorization"], "token fake-cy");
  assert.deepEqual(calls[0].body, { source: [input.text], trans_type: "auto2zh", detect: true, media: "text" });
  assert.equal((await relay.translate({ ...input, from: "ja", to: "en", vendor: "caiyun" })).code, "unsupported_language");
  assert.equal(calls.length, 1);
});

test("NiuTrans signs raw v2 fields and does not transmit the API key", async t => {
  const calls = mock(t, { from: "en", to: "cht", tgtText: "測試" });
  const result = await createUpstream(config).translate({ ...input, to: "zh-TW", vendor: "niutrans" });
  assert.equal(result.translation, "測試");
  const { body, url } = calls[0];
  assert.equal(url.href, "https://api.niutrans.com/v2/text/translate");
  const expected = "apikey=fake-niu&appId=demo&from=auto&srcText=" + input.text + "&timestamp=" + body.timestamp + "&to=cht";
  assert.equal(body.authStr, createHash("md5").update(expected).digest("hex"));
  assert.equal(JSON.stringify(body).includes("fake-niu"), false);
});

test("quota errors never spill over to another paid provider", async t => {
  const calls = mock(t, { error: "private upstream diagnostic" }, 429);
  const relay = createUpstream({ ...config, BAIDU_APP_ID: "b", BAIDU_KEY: "k" });
  for (const vendor of names) {
    const result = await relay.translate({ ...input, vendor });
    assert.equal(result.code, "upstream_limit");
    assert.equal(JSON.stringify(result).includes("private upstream diagnostic"), false);
  }
  assert.equal(calls.length, 4);
});

test("Qwen MT uses the Beijing workspace and translation options", async t => {
  const calls = mock(t, { choices: [{ message: { content: "你好" } }] });
  const relay = createUpstream({ CLOUD_CHOICES: "qwen", QWEN_API_KEY: "fake", QWEN_WORKSPACE_ID: "ws-demo" });
  assert.equal((await relay.translate({ ...input, vendor: "qwen" })).translation, "你好");
  const [{ url, body, headers }] = calls;
  assert.equal(url.hostname, "ws-demo.cn-beijing.maas.aliyuncs.com");
  assert.equal(headers.Authorization, "Bearer fake");
  assert.equal(body.model, "qwen-mt-lite");
  assert.deepEqual(body.translation_options, { source_lang: "auto", target_lang: "Chinese" });
  assert.deepEqual(body.messages, [{ role: "user", content: input.text }]);
});

test("Volc signs the text request and omits automatic source", async t => {
  const calls = mock(t, { TranslationList: [{ Translation: "你好", DetectedSourceLanguage: "en" }] });
  const relay = createUpstream({ CLOUD_CHOICES: "volc", VOLC_ACCESS_KEY_ID: "test-id", VOLC_SECRET_ACCESS_KEY: "test-secret" });
  assert.equal((await relay.translate({ ...input, vendor: "volc" })).translation, "你好");
  const [{ url, body, headers }] = calls;
  assert.equal(url.href, "https://translate.volcengineapi.com/?Action=TranslateText&Version=2020-06-01");
  assert.deepEqual(body, { TargetLanguage: "zh", TextList: [input.text] });
  assert.equal(headers["X-Content-Sha256"], createHash("sha256").update(JSON.stringify(body)).digest("hex"));
  assert.match(headers.Authorization, /Credential=test-id.*translate.*Signature=[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(calls).includes("test-secret"));
});
