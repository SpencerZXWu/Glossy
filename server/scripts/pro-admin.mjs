import {replaceUnused} from "./replace-unused.mjs";
// Operator-only. Set LLM_REDIS_URL and LLM_REDIS_TOKEN in the local process.
// Never ship credentials, customer codes or CLI output with the public app.
import {readFileSync} from "node:fs";
import {status} from "./pro-status.mjs";
import {issue,prefix,inventory} from "../src/entitlements.js";
const [op,id,amount="1"]=process.argv.slice(2);
const {LLM_REDIS_URL:url,LLM_REDIS_TOKEN:token}=process.env;
async function command(args){
  if(!/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/i.test(url)||!token)throw Error("Set LLM_REDIS_URL and LLM_REDIS_TOKEN for the same Upstash DB as SCF");
  const res=await fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(args)});
  if(!res.ok)throw Error("Redis HTTP "+res.status);
  const data=await res.json();
  if(data.error) throw Error("Redis command failed");
  return data.result;
}
if(op==="status"){
  let initial;
  try {
    const base=JSON.parse(readFileSync(new URL("./stock-start.json",import.meta.url),"utf8").replace(/^\uFEFF/,""));
    if(base.host===new URL(url).hostname) initial=base;
  } catch(error) {
    if(error.code!=="ENOENT") throw Error("请检查本地 stock-start.json 和数据库地址。");
  }
  console.log(await status(command,initial));
}else if(op==="init-stock"){
  // Run once, after disabling anonymous calls and confirming the two provider balances.
  const text=Number(await command(["GET","glossy:llm:lifetime:text"]));
  const doc=Number(await command(["GET","glossy:llm:lifetime:doc"]));
  if(!Number.isInteger(text)||!Number.isInteger(doc)||text<=0||doc<=0||text>900000||doc>450000)throw Error("Invalid global quota");
  if(await command(["SET",inventory,JSON.stringify({text,doc}),"NX"])!=="OK")throw Error("Already initialized; use stock");
  console.log({text,doc});
}else if(op==="stock"){
  console.log(await command(["GET",inventory]));
}else if(op==="replace"){
  if(process.argv.length!==4)throw Error("用法：replace 授权编号");
  const next=await replaceUnused(command,id);
  console.log("旧码已失效，库存不变。请保存新激活码和授权编号，并更新未发放的商品码。");
  console.log(next.code,next.id);
}else if(op==="issue"){
  const count=Number(amount);
  if(!Number.isInteger(count)||count<1||count>100)throw Error("Batch size 1 to 100");
  for(let i=0;i<count;i++){
    const item=issue(id);
    const result=await command(item.command);
    if(result!=="OK")throw Error("Issue failed: "+result);
    console.log(item.code,item.id);
  }
}else if(["show","freeze","resume","reset-devices","settle","refund"].includes(op)&&/^[a-f0-9]{64}$/.test(id)){
  const script=`
  local raw=redis.call('GET',KEYS[1])
  if not raw then return 'missing' end
  local a=cjson.decode(raw)
  local action=ARGV[1]
  if action=='freeze' then a.frozen=true end
  if action=='resume' then a.frozen=false end
  if action=='reset-devices' then a.devices={} end
  if action=='settle' then
    local job=a.jobs and a.jobs[ARGV[2]]
    if not job then return 'unknown or settled job' end
    if job.expires>tonumber(ARGV[3]) then return 'still active' end
    a.jobs[ARGV[2]]=nil
  end
  if action=='refund' then
    local job=a.jobs and a.jobs[ARGV[2]]
    if not job then return 'unknown or settled job' end
    if job.expires>tonumber(ARGV[3]) then return 'still active' end
    a[job.kind]=a[job.kind]+job.units
    if job.units>0 then
      a.history=a.history or {}
      table.insert(a.history,1,{time=tonumber(ARGV[3]),event="refund",kind=job.kind,delta=job.units,job=job.kind=="doc" and ARGV[2] or nil})
      if #a.history>30 then table.remove(a.history) end
    end
    if job.day==a.day then a.used[job.kind]=a.used[job.kind]-job.units end
    a.jobs[ARGV[2]]=nil
  end
  if action~='show' then redis.call('SET',KEYS[1],cjson.encode(a)) end
  local seats=0
  for _ in pairs(a.devices or {}) do seats=seats+1 end
  a.devices=seats
  return cjson.encode(a)`;
  console.log(await command(["EVAL",script,"1",prefix+"account:"+id,op,amount,String(Math.floor(Date.now()/1000))]));
}else{
  console.log("replace <account-id> | status | init-stock | stock | issue PRO|T10|T50|D5 [1..100]   •   show|freeze|resume|reset-devices <account-id>   •   refund|settle <account-id> <job-id>");
  process.exitCode=1;
}
