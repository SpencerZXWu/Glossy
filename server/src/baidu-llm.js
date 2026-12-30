// SCF only. Never use instance memory or /tmp for a shared spending decision.
import { wallet } from "./entitlements.js";
import { createHash, createHmac, randomUUID } from "node:crypto";

const debit = `
local n = redis.call('GET', KEYS[1])
if not n or not string.match(n,'^%d+$') or tonumber(n) > tonumber(ARGV[2]) or tonumber(n) <= 0 or tonumber(n) < tonumber(ARGV[1]) then return 0 end
if tonumber(ARGV[1]) > 0 then redis.call('DECRBY',KEYS[1],ARGV[1]) end
return 1`;
const reply = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{
  "content-type":"application/json","cache-control":"no-store"
}});
// Only locally generated diagnostic identifiers may leave the relay.
class RelayError extends Error {}
const fail = code => {throw new RelayError(code)};
async function checked(stage, run) {
  try { return await run(); }
  catch (error) {
    if (error instanceof RelayError) throw error;
    fail(stage + (error?.name === "TimeoutError" ? "_timeout" : "_network"));
  }
}
function providerError(value) {
  if (String(value) === "54004") fail("quota");
  fail(/^\d{4,8}$/.test(String(value)) ? "baidu_" + value : "baidu_response");
}
const languages=new Set("auto en zh cht jp kor fra de spa pt it ru nl pl ara th vie cs dan fin el hu rom swe".split(" "));
const language = v => languages.has(v);
const positive = n => Number.isSafeInteger(n) && n>0;
const formats = new Set("doc docx pdf ppt pptx xls xlsx txt xml htm html".split(" "));

export function createBaiduLLM(env, link, request=fetch) {
  const {BAIDU_APP_ID:appid, BAIDU_KEY:key, LLM_REDIS_URL:url, LLM_REDIS_TOKEN:token} = env;
  async function send(command) {
    let result;
    if(link) result=await checked("redis",()=>link.send(...command));
    else {
      if(!/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/i.test(url)||!token) fail("disabled");
      const res=await checked("redis",()=>request(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(4000),
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(command)}));
      if(!res.ok) fail("redis_http_"+res.status);
      const payload=await res.json().catch(()=>fail("redis_response"));
      if(payload?.error) fail("redis_command");
      result=payload?.result;
    }
    return result;
  }
  // Only settlement is idempotent. Never retry a provider submission.
  async function settle(account,op,job,attempt="") {
    try { await account.run(op,job,"",0,attempt); }
    catch (error) {
      if (!["redis_network","redis_timeout"].includes(error.message)) throw error;
      await account.run(op,job,"",0,attempt);
    }
  }
  async function reserve(kind,units){
    const result=await send(["EVAL",debit,"1","glossy:llm:lifetime:"+kind,String(units),kind==="text"?"900000":"450000"]);
    if(result!==1) fail("quota");
  }
  async function post(path,body,extra={}) {
    const res=await checked("baidu",()=>request("https://fanyi-api.baidu.com/"+path,{method:"POST",body,redirect:"error",
      headers:{"Content-Type":"application/json",...extra},signal:AbortSignal.timeout(15000)}));
    const data=await res.json().catch(()=>null);
    if(!res.ok) {
      if(data?.error_code || data?.code) providerError(data.error_code ?? data.code);
      fail("baidu_http_"+res.status);
    }
    if(!data || typeof data!=="object") fail("baidu_response");
    return data;
  }
  async function doc(path,payload) {
    const ts=String(Math.floor(Date.now()/1000));
    const body=JSON.stringify(payload);
    const sign=createHmac("sha256",key).update(appid+ts+body).digest("base64");
    const token=env.BAIDU_DOC_API_KEY?.trim() || env.BAIDU_LLM_API_KEY?.trim();
    const auth=token ? {Authorization:"Bearer "+token} : {"X-Timestamp":ts,"X-Sign":sign};
    const result=await post("transapi/doctrans/"+path,body,{"X-Appid":appid,...auth});
    if(String(result.code)!=="0"||!result.data) providerError(result.code);
    return result.data;
  }
  // Scope provider IDs to this translation direction and task type. Never accept
  // arbitrary Baidu request IDs from the public relay.
  function ticket(owner,type,id,from,to,job,expires=Date.now()+2*3600000) {
    const mac=createHmac("sha256",key).update(JSON.stringify(["glossy-job",owner,type,id,from,to,job,expires])).digest("base64url");
    return id+"."+expires+"."+job+"."+mac;
  }
  async function run(input,account,lease) {
    const {action,from,to,id,q,reference,name,content}=input;
    if(!language(to)||to==="auto") fail("invalid");
    if(action==="text"){
      if(typeof q!=="string"||!q.trim()||[...q].length>1800||typeof reference!=="string"||[...reference].length>500) fail("invalid");
      const salt=randomUUID().replaceAll("-","");
      const sign=createHash("md5").update(appid+q+salt+key).digest("hex");
      // Reserve conservatively, even for failed or timed out requests. No automatic refunds.
      await lease.start("text",[...q].length);
      const token=env.BAIDU_LLM_API_KEY?.trim();
      const payload={appid,q,from:"auto",to,model_type:"llm"};
      if(reference) payload.reference=reference;
      // One authentication method and one request per debit. Never retry a failed submission.
      if(!token) Object.assign(payload,{salt,sign});
      const data=await post("ait/api/aiTextTranslate",JSON.stringify(payload),
        token ? {Authorization:"Bearer "+token} : {});
      const status=data.error_code ?? data.code;
      if(status!=null && !["0","52000"].includes(String(status))) {
        // Diagnostics are restricted to a constant non-user sample, with no user-supplied context.
        if(String(status)==="53001" && q==="Hi" && to==="zh" && !reference){
          const message=data.error_msg ?? data.msg ?? data.message;
          const clean=typeof message==="string" && message.length<=160 &&
            /^[a-zA-Z\u4e00-\u9fff ，。！、：,.!?'()（）_-]+$/u.test(message) &&
            !/[a-zA-Z_-]{18,}/.test(message) &&
            ![appid,key,token].some(secret=>secret && message.includes(secret));
          const error=new RelayError("baidu_53001");
          if(clean) error.detail=message;
          throw error;
        }
        providerError(status);
      }
      if(!Array.isArray(data.trans_result)||!data.trans_result.length||
        data.trans_result.some(row=>typeof row?.dst!=="string"))fail("baidu_response");
      return {trans_result:data.trans_result.map(({dst})=>({dst}))};
    }
    if(!language(from)||from===to) fail("invalid");
    const model={modelType:"llm",transImage:0};
    const format=typeof name==="string" && name.includes(".") && name.split(".").pop().toLowerCase();
    if(action==="upload" || action==="translate"){
      if(!formats.has(format)||name.length>255||/[\\/\x00-\x1f]/.test(name))fail("invalid");
    }
    if(action==="upload"){
      if(typeof content!=="string"||
        !content.length||content.length>4194304||Buffer.from(content,"base64").toString("base64")!==content)fail("invalid");
      await lease.start("doc",0);
      const data=await doc("createjob/quote",{from,to,input:{...model,content,filename:name,format}});
      if(!/^[a-f0-9]{32}$/.test(data.fileId))fail("provider");
      return {id:ticket(account.id,"file",data.fileId,from,to,randomUUID())};
    }
    if(typeof id!=="string"||id.length>256) fail("invalid");
    const [raw,expires,job]=id.split(".");
    if(!(Number(expires)>Date.now())||ticket(account.id,action==="result"?"result":"file",raw,from,to,job,Number(expires))!==id)fail("invalid");
    await account.run("check");
    if(action==="result"){
      const data=await doc("query/trans",{requestId:Number(raw)});
      if(data.status===0)return {pending:true};
      if(data.status===2){
        await settle(account,"refund",job);
        fail("document_failed");
      }
      if(data.status!==1||!/^https:\/\//.test(data.fileSrcUrl))fail("provider");
      await settle(account,"finish",job);
      return {url:data.fileSrcUrl};
    }
    if(action!=="quote"&&action!=="translate")fail("invalid");
    const info=await doc("query/quote",{fileId:raw});
    if(info.status===0&&action==="quote")return {pending:true};
    if(info.status!==1||info.fileId!==raw||info.amount!==0||!positive(info.charCount)||
      !positive(info.lastFreeCharCount)||info.lastFreeCharCount<info.charCount)fail("quota");
    if(action==="quote"){
      const balance=await account.run("balance");
      if(balance.doc<info.charCount)fail("balance");
      if(balance.docToday+info.charCount>20000)fail("daily");
      return {chars:info.charCount,amount:0};
    }
    await lease.start("doc",info.charCount,job);
    const data=await doc("createjob/trans",{from,to,input:{...model,fileId:raw,filename:name,format},output:{mode:1}});
    if(!/^[1-9]\d*$/.test(String(data.requestId))||!positive(Number(data.requestId)))fail("provider");
    lease.hold=true;
    return {id:ticket(account.id,"result",String(data.requestId),from,to,job)};
  }
  return async req=>{
    if(req.method!=="POST")return reply({code:"invalid"},405);
    if(env.CLOUD_PAUSED==="1"||!appid||!key||env.BAIDU_LLM_FREE_ONLY!=="1")return reply({code:"disabled"},503);
    try {
      const input=await req.json();
      const account=wallet(send,fail,input,req.headers.get("x-glossy-device"));
      if(["activate","balance","redeem","release"].includes(input.action)){
        return reply({data:await account.run(input.action)});
      }
      let active,success=false;
      const attempt=randomUUID();
      const lease={
        async start(kind,units,job=randomUUID()){
          // A lost Redis response can hide a committed debit. Only compensate
          // this attempt, never another request using the same document ticket.
          try { await account.run("start",job,kind,units,attempt); }
          catch(error){
            if(["redis_network","redis_timeout","redis_response"].includes(error.message) || /^redis_http_5/.test(error.message)) active=job;
            throw error;
          }
          active=job;
          await reserve(kind,units);
        }
      };
      try {
        const data=await run(input,account,lease);
        success=true;
        return reply({data});
      } finally {
        // Never resubmit upstream work when Redis is temporarily unavailable.
        if(active&&!lease.hold) await settle(account,success?"finish":"refund",active,attempt)
          .catch(()=>console.warn("Glossy: settlement pending",account.id,active,success));
      }
    }
    catch(error){
      const code=error instanceof RelayError ? error.message : "unavailable";
      const status=code==="invalid"?400:code==="license"?401:
        ["seats","frozen","voucher"].includes(code)?403:
        ["quota","daily","balance","busy"].includes(code)?429:503;
      return reply({code,detail:error instanceof RelayError?error.detail:undefined},status);
    }
  };
}
