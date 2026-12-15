/**
 * The store for a deployment with more than one instance.
 *
 * A cloud function is copied: several instances answer at once, each with its
 * own memory and its own `/tmp`, so counters kept in either of those belong to
 * one instance rather than to the deployment. That is what makes an allowance
 * look untouched (a fresh instance has counted nothing yet), and what lets the
 * same allowance be spent several times over — by an instance that was scaled
 * out during a burst, and again by the instance that replaced one which was
 * recycled for being idle.
 *
 * This store keeps the counters in one Redis instance, so every instance sees
 * the same numbers, and it holds a short lock while it reads, decides and
 * writes, so two requests arriving together cannot both spend the same
 * characters.
 *
 * The rules themselves are still `policy.js`, unchanged: the shared state is
 * read, handed to the same functions the file store uses, and written back. A
 * second copy of the rules in Lua would be a second thing to keep in step.
 *
 * A failed reservation must stop the upstream call.
 */

import { setTimeout as sleep } from "node:timers/promises";

import {
  createState,
  peek as policyPeek,
  peekOcr as policyPeekOcr,
  refund as policyRefund,
  refundOcr as policyRefundOcr,
  reserve as policyReserve,
  reserveOcr as policyReserveOcr,
} from "./policy.js";
import { lockToken } from "./redis-link.js";
import { hydrateState, serializeState } from "./store-state.js";

// Only the current owner may commit a reservation or release its lock.
const COMMIT = `
if redis.call('get', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('set', KEYS[2], ARGV[2], 'EX', ARGV[3])
return 1`;

const RELEASE = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0`;

/** How long a shared counter is kept after it stops being written to. */
const DEFAULT_TTL_SECONDS = 40 * 24 * 60 * 60;

export function createRedisStore({
  link,
  prefix = "glossy:quota:",
  ttlSeconds = DEFAULT_TTL_SECONDS,
  lockTtlMs = 5000,
  waitMs = 3000,
} = {}) {
  let healthy = false;
  async function withLock(key, token) {
    const deadline = Date.now() + waitMs;
    for (;;) {
      const taken = await link.send("SET", key, token, "NX", "PX", String(lockTtlMs));
      if (taken === "OK") return;
      if (Date.now() >= deadline) {
        throw new Error(`等待共享计数锁超时：${key}`);
      }
      await sleep(20);
    }
  }

  /** Reads the shared counters, lets `work` decide, and writes them back. */
  async function shared(day, work) {
    const lock = `${prefix}lock:${day}`;
    const key = `${prefix}${day}`;
    const token = lockToken();
    await withLock(lock, token);
    try {
      const raw = await link.send("GET", key);
      const state = raw ? hydrateState(JSON.parse(raw)) : createState();
      const { value, dirty } = work(state);
      if (dirty) {
        const saved = await link.send("EVAL", COMMIT, "2", lock, key, token,
          JSON.stringify(serializeState(day, state)), String(ttlSeconds));
        if (saved !== 1) throw new Error("quota lock expired");
      }
      return value;
    } finally {
      // A lock left behind is a lock nobody can take, so the release is
      // attempted whatever happened above; its own failure is not worth
      // reporting, since the deadline ends it either way.
      await link.send("EVAL", RELEASE, "1", lock, token).catch(() => {});
    }
  }

  /** Reads the shared counters without taking the lock: nothing changes. */
  async function peekShared(day, work) {
    const raw = await link.send("GET", `${prefix}${day}`);
    return work(raw ? hydrateState(JSON.parse(raw)) : createState());
  }

  async function checked(run) {
    try {
      const result = await run();
      healthy = true;
      return result;
    } catch (cause) {
      healthy = false;
      throw Object.assign(new Error("共享计数不可用", { cause }), { code: "quota_unavailable" });
    }
  }

  const book = (day, input, reserve) => checked(() => shared(day, state => {
    const value = reserve(state, input);
    return { value, dirty: value.ok };
  }));
  const undo = (day, input, refund) => checked(() => shared(day, state => {
    refund(state, input);
    return { dirty: true };
  }));
  return {
    get shared() { return healthy; },
    probe: () => checked(async () => (await link.send("PING")) === "PONG"),
    reserve: (day, input) => book(day, input, policyReserve),
    reserveOcr: (day, input) => book(day, input, policyReserveOcr),
    refund: (day, input) => undo(day, input, policyRefund),
    refundOcr: (day, input) => undo(day, input, policyRefundOcr),
    peek: (day, input) => checked(() => peekShared(day, state => policyPeek(state, input))),
    peekOcr: (day, input) => checked(() => peekShared(day, state => policyPeekOcr(state, input))),
    snapshot: day => checked(() => peekShared(day, state => serializeState(day, state))),
  };
}
