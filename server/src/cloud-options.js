import { hex, sha256Hex, hmacSha256 } from "./signing.js";
// These routes are opt-in and are never a fallback for another provider.
import { md5 } from "./md5.js";
import { translateWithLlm } from "./llm.js";

export const MANUAL_VENDORS = ["tencent", "llm", "deepseek", "microsoft", "caiyun", "niutrans", "qwen", "volc"];

const errors = {
  upstream_error: "翻译服务暂时无法返回译文。",
  upstream_credentials: "翻译服务认证失败，请切换其他服务。",
  upstream_unreachable: "暂时无法连接翻译服务。",
  upstream_limit: "该翻译服务的额度或请求频率已达上限。",
  unsupported_language: "该服务不支持此翻译方向。",
};
function fail(code) {
  return { ok: false, code, message: errors[code] };
}

function language(tag) {
  const id = String(tag || "auto").toLowerCase().replaceAll("_", "-");
  if (/^(zh-(tw|hk|hant)|cht)/.test(id)) return "zh-TW";
  if (id.startsWith("zh")) return "zh-CN";
  if (id === "nb") return "no";
  return id.split("-")[0];
}

function codes(input, simplified, traditional, norwegian = "no") {
  const convert = tag => {
    switch (language(tag)) {
      case "zh-CN": return simplified;
      case "zh-TW": return traditional;
      case "no": return norwegian;
      default: return language(tag);
    }
  };
  return [convert(input.from), convert(input.to)];
}

async function post(fetchImpl, url, headers, body, parse) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(9000),
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  } catch {
    return fail("upstream_unreachable");
  }
  if ([401, 403].includes(response.status)) return fail("upstream_credentials");
  if ([402, 429].includes(response.status)) return fail("upstream_limit");
  if (!response.ok) return fail("upstream_error");
  try {
    return parse(await response.json());
  } catch {
    return fail("upstream_error");
  }
}

function answer(translation, from, to) {
  if (typeof translation !== "string" || !translation.trim()) return fail("upstream_error");
  return { ok: true, translation, from: language(from), to };
}

function microsoft(config, fetchImpl, input) {
  const [from, to] = codes(input, "zh-Hans", "zh-Hant", "nb");
  const host = config.MICROSOFT_CLOUD === "china" ? "api.translator.azure.cn" : "api.cognitive.microsofttranslator.com";
  const query = new URLSearchParams({ "api-version": "3.0", to });
  if (from !== "auto") query.set("from", from);
  const headers = { "Ocp-Apim-Subscription-Key": config.MICROSOFT_KEY };
  const region = config.MICROSOFT_REGION?.trim();
  if (region && region !== "global") headers["Ocp-Apim-Subscription-Region"] = region;
  return post(fetchImpl, `https://${host}/translate?${query}`, headers, [{ Text: input.text }], data =>
    answer(data[0]?.translations?.[0]?.text, data[0]?.detectedLanguage?.language || input.from, input.to));
}

function caiyun(config, fetchImpl, input) {
  const [from, to] = codes(input, "zh", "zh-Hant");
  const targets = ["zh", "zh-Hant", "en", "ja", "ko"];
  const sources = [...targets, "de", "es", "fr", "it", "pt", "ru", "tr", "vi"];
  const chinese = code => code === "zh" || code === "zh-Hant";
  if (!targets.includes(to) || from === to ||
      (from !== "auto" && (!sources.includes(from) || (!chinese(from) && !chinese(to))))) {
    return fail("unsupported_language");
  }
  return post(fetchImpl, "https://api.interpreter.caiyunai.com/v1/translator",
    { "X-Authorization": "token " + config.CAIYUN_TOKEN },
    { source: [input.text], trans_type: from + "2" + to, detect: from === "auto", media: "text" },
    data => answer(Array.isArray(data.target) ? data.target[0] : data.target, input.from, input.to));
}

function niutrans(config, fetchImpl, input) {
  const [from, to] = codes(input, "zh", "cht");
  const params = { from, to, appId: config.NIUTRANS_APP_ID, srcText: input.text, timestamp: String(Date.now()) };
  // NiuTrans v2 signs the unescaped UTF-8 values, including the key only in the digest.
  const fields = { ...params, apikey: config.NIUTRANS_API_KEY };
  params.authStr = md5(Object.keys(fields).sort().map(k => k + "=" + fields[k]).join("&"));
  return post(fetchImpl, "https://api.niutrans.com/v2/text/translate", {}, params, data => {
    const code = String(data.errorCode || "");
    if (["10001", "13001"].includes(code)) return fail("upstream_limit");
    if (["13005", "13007"].includes(code)) return fail("unsupported_language");
    if (code === "20001") return fail("upstream_credentials");
    return answer(data.tgtText, data.from || input.from, input.to);
  });
}

const languages = new Map(Object.entries({
  zh: "Chinese", en: "English", ja: "Japanese", ko: "Korean", fr: "French",
  de: "German", es: "Spanish", pt: "Portuguese", it: "Italian", ru: "Russian",
}));

function qwen(config, fetchImpl, input) {
  const [from, to] = codes(input, "zh", "zh-TW");
  if (!languages.has(to) || (from !== "auto" && !languages.has(from))) return fail("unsupported_language");
  const host = config.QWEN_WORKSPACE_ID
    ? config.QWEN_WORKSPACE_ID + ".cn-beijing.maas.aliyuncs.com"
    : "dashscope.aliyuncs.com";
  return post(fetchImpl, "https://" + host + "/compatible-mode/v1/chat/completions",
    { Authorization: "Bearer " + config.QWEN_API_KEY }, {
      model: config.QWEN_MODEL || "qwen-mt-lite",
      messages: [{ role: "user", content: input.text }],
      translation_options: { source_lang: languages.get(from) || "auto", target_lang: languages.get(to) },
    }, data => {
      const result = data.choices?.[0];
      if (result?.finish_reason === "length") return fail("upstream_error");
      return answer(result?.message?.content, input.from, input.to);
    });
}

async function volc(config, fetchImpl, input) {
  const [from, to] = codes(input, "zh", "zh-TW");
  if (!languages.has(to) || (from !== "auto" && !languages.has(from))) return fail("unsupported_language");
  const host = "translate.volcengineapi.com";
  const query = "Action=TranslateText&Version=2020-06-01";
  const body = { TargetLanguage: to, TextList: [input.text] };
  if (from !== "auto") body.SourceLanguage = from;
  const hash = await sha256Hex(JSON.stringify(body));
  const now = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const scope = [now.slice(0, 8), "cn-north-1", "translate", "request"];
  const names = "content-type;host;x-content-sha256;x-date";
  const canonical = ["POST", "/", query, "content-type:application/json", "host:" + host,
    "x-content-sha256:" + hash, "x-date:" + now, "", names, hash].join("\n");
  const stringToSign = ["HMAC-SHA256", now, scope.join("/"), await sha256Hex(canonical)].join("\n");
  let key = new TextEncoder().encode(config.VOLC_SECRET_ACCESS_KEY);
  for (const part of scope) key = await hmacSha256(key, part);
  const signature = hex(await hmacSha256(key, stringToSign));
  const headers = {
    "X-Date": now, "X-Content-Sha256": hash,
    Authorization: "HMAC-SHA256 Credential=" + config.VOLC_ACCESS_KEY_ID + "/" + scope.join("/") +
      ", SignedHeaders=" + names + ", Signature=" + signature,
  };
  return post(fetchImpl, "https://" + host + "/?" + query, headers, body, data => {
    if (data.ResponseMetadata?.Error) return fail("upstream_error");
    const item = data.TranslationList?.[0];
    return answer(item?.Translation, item?.DetectedSourceLanguage || input.from, input.to);
  });
}

export function extraBackends(config, fetchImpl) {
  const list = [];
  if (config.QWEN_API_KEY?.trim() && /^[a-z0-9-]{0,63}$/i.test(config.QWEN_WORKSPACE_ID || "") &&
      ["qwen-mt-lite", "qwen-mt-flash"].includes(config.QWEN_MODEL || "qwen-mt-lite")) {
    list.push({ name: "qwen", call: input => qwen(config, fetchImpl, input) });
  }
  if (config.VOLC_ACCESS_KEY_ID?.trim() && config.VOLC_SECRET_ACCESS_KEY?.trim()) {
    list.push({ name: "volc", call: input => volc(config, fetchImpl, input) });
  }
  if (config.DEEPSEEK_API_KEY?.trim()) {
    list.push({ name: "deepseek", call: ({ text, from, to }) => translateWithLlm({
      text, from, to, fetchImpl, key: config.DEEPSEEK_API_KEY,
      endpoint: "https://api.deepseek.com/chat/completions",
      model: "deepseek-flash", deepseek: true, timeoutMs: 10000,
    }) });
  }
  if (config.MICROSOFT_KEY?.trim() && ["global", "china"].includes(config.MICROSOFT_CLOUD || "global")) {
    list.push({ name: "microsoft", call: input => microsoft(config, fetchImpl, input) });
  }
  if (config.CAIYUN_TOKEN?.trim()) list.push({ name: "caiyun", call: input => caiyun(config, fetchImpl, input) });
  if (config.NIUTRANS_APP_ID?.trim() && config.NIUTRANS_API_KEY?.trim()) {
    list.push({ name: "niutrans", call: input => niutrans(config, fetchImpl, input) });
  }
  return list;
}
