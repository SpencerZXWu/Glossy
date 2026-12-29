import test from "node:test";
import assert from "node:assert/strict";
import {status} from "../scripts/pro-status.mjs";
import {inventory} from "../src/entitlements.js";
const start={text:899932,doc:450000};
const sample=[JSON.stringify({text:799932,doc:400000}),"899932","448445"];
test("overview reads a single snapshot without writes and separates allocation from usage",async()=>{
  let calls=0;
  const out=await status(async args=>{
    calls++;
    assert.deepEqual(args,["MGET",inventory,"glossy:llm:lifetime:text","glossy:llm:lifetime:doc"]);
    return sample;
  },start);
  assert.equal(calls,1);
  assert.match(out,/累计发码分配 +100,000 +50,000/);
  assert.match(out,/累计预算扣减 +68 +1,555/);
  assert.match(out,/7 份 Pro/);
});
test("no assumed allocation without baseline, limit by documents and warn about shortage",async()=>{
  const out=await status(async()=>['{"text":799932,"doc":49999}',"100","0"]);
  assert.match(out,/累计发码分配 +-- +--/);
  assert.match(out,/0 份 Pro/);
  assert.match(out,/暂停发码/);
});
test("missing or malformed counters do not generate misleading totals",async()=>{
  for(const value of [null,"-1","", "450001", "1.2"])await assert.rejects(status(async()=>[...sample.slice(0,2),value],start));
  await assert.rejects(status(async()=>["{}", "900000","450000"],start));
});
