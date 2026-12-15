/**
 * The quota rules, kept pure so every host can share them: the Cloudflare
 * Durable Object and the plain Node store used by the domestic cloud all run
 * this same code over their own copy of the state.
 *
 * State is a plain object with two maps:
 *   usage   `${scope}|${id}` -> { chars, requests }
 *   minutes `${ipHash}|${minute}` -> requests
 */

const TOTAL_SCOPE = "total";
const TOTAL_ID = "all";
const OVERFLOW_ID = "*";
const MONTH_SCOPE = "client";

export function createState() {
  return { usage: new Map(), minutes: new Map() };
}

/** Keys are shared with the Durable Object's SQL rows, so keep the separator. */
export function usageKey(scope, id) {
  return `${scope}|${id}`;
}

/** Returns a copy: the caller must not alias the object the state keeps. */
export function readUsage(state, scope, id) {
  const row = state.usage.get(usageKey(scope, id)) ?? state.usage.get(usageKey(scope, OVERFLOW_ID));
  return { chars: row?.chars ?? 0, requests: row?.requests ?? 0 };
}

/**
 * New buckets collapse into one shared row once the map is full, so a flood of
 * invented install ids cannot grow the state without bound.
 */
function keyFor(state, scope, id, maxBuckets) {
  const key = usageKey(scope, id);
  if (state.usage.has(key) || state.usage.size < maxBuckets) return key;
  return usageKey(scope, OVERFLOW_ID);
}

function add(state, scope, id, chars, maxBuckets) {
  const key = scope === TOTAL_SCOPE ? usageKey(scope, id) : keyFor(state, scope, id, maxBuckets);
  const current = state.usage.get(key) ?? { chars: 0, requests: 0 };
  current.chars += chars;
  current.requests += 1;
  state.usage.set(key, current);
}

/** Counters for the App's status line. */
export function peek(state, { clientId, ipHash }) {
  return {
    client: readUsage(state, "client", clientId).chars,
    ip: readUsage(state, "ip", ipHash).chars,
    total: readUsage(state, TOTAL_SCOPE, TOTAL_ID).chars,
    ...(state.usage.has("budget|all") ? { budget: readUsage(state, "budget", "all") } : {}),
  };
}

/**
 * Books `chars` characters. Every check happens before anything is written, so
 * a rejected request leaves the counters untouched.
 */
export function reserve(state, { clientId, ipHash, chars, limits, now, minute, ocr = false }) {
  const maxBuckets = limits.maxTrackedBuckets ?? 5000;

  if (limits.requestsPerMinute > 0) {
    pruneMinutes(state, minute);
    const bucket = `${ipHash}|${minute}`;
    const used = state.minutes.get(bucket) ?? 0;
    if (used >= limits.requestsPerMinute) {
      return {
        ok: false,
        code: "rate_limited",
        message: "请求太频繁了，休息一下再试。",
        retryAfter: Math.max(1, Math.ceil((minute * 60000 + 60000 - now) / 1000)),
        limit: limits.requestsPerMinute,
      };
    }
  }

  const client = readUsage(state, "client", clientId);
  const ip = readUsage(state, "ip", ipHash);
  const total = readUsage(state, TOTAL_SCOPE, TOTAL_ID);

  // Gross reservations survive refunds. A timeout may still cost money.
  const gross = readUsage(state, "budget", "all");
  const budget = Math.max(total.chars, gross.chars);
  const readings = readUsage(state, "budget", "ocr").requests;
  if (ocr && limits.ocrDaily && readings >= limits.ocrDaily) {
    return { ok: false, code: "daily_ocr_cap", message: "今日公共识图次数已用完，请使用本地识图。" };
  }
  if (chars > 0 && limits.paidRequests && gross.requests >= limits.paidRequests) {
    return { ok: false, code: "daily_request_cap", message: "今日公共调用次数已用完，请切换自备密钥或离线翻译。" };
  }
  const checks = [
    [client.chars, limits.charsPerClient, "client_quota_exceeded", "今天的免费翻译额度用完了，明天再来吧。"],
    [ip.chars, limits.charsPerIp, "ip_quota_exceeded", "这个网络今天的免费翻译额度用完了，明天再来吧。"],
    [chars > 0 ? budget : total.chars, limits.charsTotal, "global_quota_exceeded", "今天的公共翻译额度已经用完了，请稍后再来。"],
  ];
  for (const [used, limit, code, message] of checks) {
    if (limit > 0 && used + chars > limit) {
      return { ok: false, code, message, limit, used, remaining: Math.max(0, limit - used) };
    }
  }

  if (ocr) state.usage.set("budget|ocr", { chars: 0, requests: readings + 1 });
  if (chars > 0 && limits.paidRequests !== undefined) {
    state.usage.set("budget|all", { chars: budget + chars, requests: gross.requests + 1 });
  }
  add(state, "client", clientId, chars, maxBuckets);
  add(state, "ip", ipHash, chars, maxBuckets);
  add(state, TOTAL_SCOPE, TOTAL_ID, chars, maxBuckets);
  if (limits.requestsPerMinute > 0) {
    const bucket = `${ipHash}|${minute}`;
    state.minutes.set(bucket, (state.minutes.get(bucket) ?? 0) + 1);
  }

  return {
    ok: true,
    used: client.chars + chars,
    remaining: limits.paidRequests !== undefined ? available(peek(state, { clientId, ipHash }), limits) :
      limits.charsPerClient > 0 ? Math.max(0, limits.charsPerClient - client.chars - chars) : null,
  };
}

export function available(usage, limits) {
  if (limits.paidRequests && usage.budget?.requests >= limits.paidRequests) return 0;
  return Math.max(0, Math.min(
    limits.charsPerClient - usage.client,
    limits.charsPerIp - usage.ip,
    limits.charsTotal - Math.max(usage.total, usage.budget?.chars ?? 0),
  ));
}

/** Gives the characters back when the upstream call did not produce a translation. */
export function refund(state, { clientId, ipHash, chars }) {
  for (const [scope, id] of [
    ["client", clientId],
    ["ip", ipHash],
    [TOTAL_SCOPE, TOTAL_ID],
  ]) {
    const row = state.usage.get(usageKey(scope, id)) ?? state.usage.get(usageKey(scope, OVERFLOW_ID));
    if (row) row.chars = Math.max(0, row.chars - chars);
  }
}

/**
 * Books one screenshot reading against the counters of a month.
 *
 * A picture costs the operator one call of a monthly vendor allowance whatever
 * is on it, so what is counted is the number of readings and not the
 * characters: the daily allowance alone would let a handful of users spend the
 * whole month of a shared account between them in one afternoon.
 *
 * The state this is handed is the month's own. The daily counters are thrown
 * away at midnight, so the host keeps the readings in a store of their own,
 * keyed by the month and not by the day.
 */
export function reserveOcr(state, { clientId, limit, maxBuckets }) {
  const used = readUsage(state, MONTH_SCOPE, clientId).requests;
  if (limit > 0 && used >= limit) {
    return {
      ok: false,
      code: "ocr_month_quota_exceeded",
      message: `每月的截图翻译额度用完了（每月 ${limit} 次），下个月 1 号重新计算。`,
      limit,
      used,
      remaining: 0,
    };
  }

  add(state, MONTH_SCOPE, clientId, 0, maxBuckets ?? 5000);
  return {
    ok: true,
    used: used + 1,
    remaining: limit > 0 ? Math.max(0, limit - used - 1) : null,
  };
}

/** Gives a reading back when the picture was never read. */
export function refundOcr(state, { clientId }) {
  const row = state.usage.get(usageKey(MONTH_SCOPE, clientId)) ?? state.usage.get(usageKey(MONTH_SCOPE, OVERFLOW_ID));
  if (row) row.requests = Math.max(0, row.requests - 1);
}

/** How many readings this month has cost, for the settings window. */
export function peekOcr(state, { clientId }) {
  return { requests: readUsage(state, MONTH_SCOPE, clientId).requests };
}

/** Minute buckets are only needed for the current and previous minute. */
export function pruneMinutes(state, before) {
  for (const key of state.minutes.keys()) {
    const minute = Number(key.split("|").pop());
    if (Number.isFinite(minute) && minute < before) state.minutes.delete(key);
  }
}
