// Only the local operator CLI issues credentials. Redis never stores the raw codes.
import { createHash, randomBytes } from "node:crypto";
export const products = {
  PRO: [100000, 50000], T10: [100000, 0], T50: [500000, 0], D5: [0, 50000]
};
export const digest = value => createHash("sha256").update(value).digest("hex");
export const prefix = "glossy:{pro}:";
export const inventory = prefix + "stock";
// Reserve capacity even for unsold codes so the same stock cannot back two orders.
export const issueScript = `
local raw=redis.call('GET',KEYS[1])
if not raw then return 'missing stock' end
if redis.call('EXISTS',KEYS[2])==1 then return 'duplicate' end
local stock=cjson.decode(raw)
local amount=cjson.decode(ARGV[1])
if stock.text<amount.text or stock.doc<amount.doc then return 'insufficient stock' end
stock.text=stock.text-amount.text
stock.doc=stock.doc-amount.doc
redis.call('SET',KEYS[1],cjson.encode(stock))
redis.call('SET',KEYS[2],ARGV[1])
return 'OK'`;
export const issue = sku => {
  if (!Object.hasOwn(products, sku)) throw Error("Unknown SKU");
  const code = sku + "-" + randomBytes(16).toString("hex");
  const id = digest(code);
  const [text,doc] = products[sku];
  const key = prefix + (sku === "PRO" ? "account:" : "voucher:") + id;
  return {code,id,command:["EVAL",issueScript,"2",inventory,key,JSON.stringify({text,doc})]};
};

// One atomic operation for both seats, daily limits and the two outstanding jobs.
// Device ids are hashes of random client secrets. Day is computed by the relay in Beijing time.
export const walletScript = `
local raw=redis.call('GET',KEYS[1])
if not raw then return 'license' end
local a=cjson.decode(raw)
local op,device,day,now,job,kind=ARGV[1],ARGV[2],ARGV[3],tonumber(ARGV[4]),ARGV[5],ARGV[6]
local units=tonumber(ARGV[7])
-- Bounded, non-content ledger. No text, file names, voucher codes or device IDs.
local function record(event,service,delta)
  if delta==0 then return end
  a.history=a.history or {}
  local row={time=now,event=event,kind=service,delta=delta}
  if service=="doc" and event~="redeem" then row.job=job end
  table.insert(a.history,1,row)
  if #a.history>30 then table.remove(a.history) end
end
local function save()
  redis.call('SET',KEYS[1],cjson.encode(a))
end
a.devices=a.devices or {}
a.jobs=a.jobs or {}
-- Requests can arrive out of order across Beijing midnight.
if a.day and day<a.day then day=a.day end
if a.day~=day then a.day=day a.used={text=0,doc=0} a.attempted=nil a.attempts=0 end
local function count(tbl)
  local n=0
  for _ in pairs(tbl) do n=n+1 end
  return n
end
if op=='finish' or op=='refund' then
  local j=a.jobs[job]
  if j and (not ARGV[8] or ARGV[8]=='' or j.attempt==ARGV[8]) then
    if op=='refund' then
      a[j.kind]=a[j.kind]+j.units
      record("refund",j.kind,j.units)
      if a.day==j.day then a.used[j.kind]=a.used[j.kind]-j.units end
    end
    a.jobs[job]=nil
    save()
  end
  return 'ok'
end
if a.frozen then return 'frozen' end
if op=='activate' and not a.devices[device] then
  if count(a.devices)>=2 then return 'seats' end
  a.devices[device]=true
  save()
end
if not a.devices[device] then return 'license' end
if op=='release' then
  a.devices[device]=nil
  save()
  return 'ok'
end
if op=='redeem' then
  local voucher=redis.call('GET',KEYS[2])
  if not voucher then return 'voucher' end
  local v=cjson.decode(voucher)
  a.text=a.text+v.text
  a.doc=a.doc+v.doc
  record("redeem","text",v.text)
  record("redeem","doc",v.doc)
  local nextValue=cjson.encode(a)
  redis.call('DEL',KEYS[2])
  redis.call('SET',KEYS[1],nextValue)
end
if op=='start' then
  -- Expired reservations remain available for manual reconciliation.
  local outstanding=0
  for id,j in pairs(a.jobs) do
    if j.expires<=now and j.units==0 then a.jobs[id]=nil
    elseif j.expires>now then outstanding=outstanding+1 end
  end
  if outstanding>=2 or count(a.jobs)>=100 then return 'busy' end
  if a.jobs[job] then return 'busy' end
  if a[kind]<math.max(1,units) then return 'balance' end
  if a.used[kind]+math.max(1,units)>(kind=='text' and 10000 or 20000) then return 'daily' end
  if (a.attempts or 0)>=2000 then return 'daily' end
  if (a.attempted and a.attempted[kind] or 0)+units>(kind=='text' and 20000 or 40000) then return 'daily' end
  -- A completed or refunded document must not be submitted again with the same
  -- two-hour upload ticket. Keep a short-lived marker beyond job settlement.
  if kind=='doc' and units>0 then
    if not KEYS[2] or not redis.call('SET',KEYS[2],'1','NX','EX',7500) then return 'busy' end
  end
  a.attempts=(a.attempts or 0)+1
  a.attempted=a.attempted or {text=0,doc=0}
  a.attempted[kind]=a.attempted[kind]+units
  a[kind]=a[kind]-units
  record("debit",kind,-units)
  a.used[kind]=a.used[kind]+units
  a.jobs[job]={attempt=ARGV[8],kind=kind,units=units,day=day,expires=now+((kind=='doc' and units>0) and 7200 or 60)}
  save()
  return 'ok'
end
if op=='check' then return 'ok' end
return cjson.encode({text=a.text,doc=a.doc,textToday=a.used.text,docToday=a.used.doc,seats=count(a.devices),history=a.history or {}})
`;

export function wallet(send, fail, input, secret) {
  const {action,code,account}=input;
  if(!/^[A-Za-z0-9_-]{43}$/.test(secret||"")) fail("license");
  if(action==="activate" && !/^PRO-[a-f0-9]{32}$/.test(code||"")) fail("license");
  const id=action==="activate"?digest(code):account;
  if(typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id)) fail("license");
  const device=digest(secret);
  async function run(op, job="", kind="", units=0, attempt="") {
    const keys=[prefix+"account:"+id];
    if(op==="start" && kind==="doc" && units>0) keys.push(prefix+"submitted:"+id+":"+job);
    if(op==="redeem"){
      if(!/^(T10|T50|D5)-[a-f0-9]{32}$/.test(code||"")) fail("voucher");
      keys.push(prefix+"voucher:"+digest(code));
    }
    const now=Date.now();
    const day=new Date(now+28800000).toISOString().slice(0,10);
    const result=await send(["EVAL",walletScript,String(keys.length),...keys,op,device,day,String(Math.floor(now/1000)),job,kind,String(units),attempt]);
    if(["license","frozen","voucher","daily","balance","busy","seats"].includes(result)) fail(result);
    if(result==="ok" && !["activate","balance","redeem"].includes(op))return {};
    if(typeof result!=="string"||!result.startsWith("{"))fail("redis_response");
    const summary=JSON.parse(result);
    if(!["activate","balance","redeem"].includes(op) ||
       !["text","doc","textToday","docToday","seats"].every(k=>Number.isSafeInteger(summary[k])&&summary[k]>=0)) fail("redis_response");
    return {...summary,account:id};
  }
  return {id,run};
}
