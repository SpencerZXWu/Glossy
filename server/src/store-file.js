/**
 * The store for plain Node hosts (Tencent SCF Web 函数, a container, `npm run
 * dev:node`). It runs the shared policy over an in-memory state and mirrors
 * that state into one JSON file after every accepted request.
 *
 * Cloud functions freeze an idle instance instead of killing it, so the file is
 * what makes the counters survive a cold start. Only `/tmp` is writable on SCF.
 *
 * One instance counts one key: the host gives the day counters a file of their
 * own and the monthly readings another, so the two do not take each other's
 * counters away when their key moves on.
 */

import { readFileSync, renameSync, writeFileSync } from "node:fs";

import {
  createState,
  peek as policyPeek,
  peekOcr as policyPeekOcr,
  refund as policyRefund,
  refundOcr as policyRefundOcr,
  reserve as policyReserve,
  reserveOcr as policyReserveOcr,
} from "./policy.js";
import { hydrateState, serializeState } from "./store-state.js";

export function createFileStore({ file = "" } = {}) {
  let day = "";
  let state = createState();
  let warned = false;

  if (file) {
    try {
      const raw = JSON.parse(readFileSync(file, "utf8"));
      if (typeof raw?.day === "string") {
        day = raw.day;
        state = hydrateState(raw);
      }
    } catch {
      // No file yet, or it was truncated by a crash: start the day empty.
    }
  }

  function save() {
    if (!file) return;
    try {
      // Written through a temporary file so a crash mid-write cannot leave a
      // half-parsed counter file behind.
      const text = JSON.stringify(serializeState(day, state));
      writeFileSync(`${file}.tmp`, text, "utf8");
      renameSync(`${file}.tmp`, file);
    } catch (error) {
      if (!warned) {
        warned = true;
        console.error(`glossy-cloud: 无法写入计数文件 ${file}，额度只在内存里计数：${error}`);
      }
    }
  }

  /** Counters belong to one key — one UTC day, or one month — the same as the Durable Object. */
  function sync(nextDay) {
    if (nextDay !== day) {
      day = nextDay;
      state = createState();
    }
  }

  return {
    /**
     * Whether these counters are the deployment's own.
     *
     * They are not: this store counts in one process and one file, so a
     * deployment of several instances answers with several sets of numbers. The
     * report says so rather than pretending, because a number that moves when it
     * is asked twice for the same thing is worse than a number that is explained.
     */
    shared: false,
    reserve(nextDay, input) {
      sync(nextDay);
      const result = policyReserve(state, input);
      if (result.ok) save();
      return result;
    },
    refund(nextDay, input) {
      if (day !== nextDay) return;
      policyRefund(state, input);
      save();
    },
    peek(nextDay, input) {
      sync(nextDay);
      return policyPeek(state, input);
    },
    reserveOcr(nextDay, input) {
      sync(nextDay);
      const result = policyReserveOcr(state, input);
      if (result.ok) save();
      return result;
    },
    refundOcr(nextDay, input) {
      if (day !== nextDay) return;
      policyRefundOcr(state, input);
      save();
    },
    peekOcr(nextDay, input) {
      sync(nextDay);
      return policyPeekOcr(state, input);
    },
    /** Every counter of one key, as stored: what `/v1/stats` reads. */
    snapshot(nextDay) {
      sync(nextDay);
      return serializeState(day, state);
    },
  };
}
