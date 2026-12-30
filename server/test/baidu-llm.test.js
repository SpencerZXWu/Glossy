import {test} from "node:test";
import assert from "node:assert/strict";
import {createBaiduLLM} from "../src/baidu-llm.js";
const auth={account:"a".repeat(64)};
const headers={"x-glossy-device":"b".repeat(43)};
const env={BAIDU_APP_ID:"123", BAIDU_KEY:"dummy",BAIDU_LLM_FREE_ONLY:"1"};
const fileId="a".repeat(32);
const text={action:"text",q:"日",reference:"",to:"en"};
const upload={action:"upload",from:"en",to:"zh",name:"test.txt",content:"YWJj"};
function setup(balance=10,config=env,document=upload){
  const calls=[];
  const info={fileId,status:1,amount:0,charCount:10,lastFreeCharCount:10};
  const link={async send(command,script,count,key,n){
    if(key.startsWith("glossy:{pro}:"))return n==="balance"?JSON.stringify({doc:50000,docToday:0,text:100000,textToday:0,seats:1}):"ok";
    assert.equal(command,"EVAL");
    assert.match(key,/^glossy:llm:lifetime:(text|doc)$/);
    if(balance===null) throw Error("offline");
    if(balance<=0||balance<Number(n))return 0;
    balance-=Number(n);
    return 1;
  }};
  const api=async (url,options)=>{
    calls.push(url);
    const data=JSON.parse(options.body);
    if(url.endsWith("aiTextTranslate")){
      assert.equal(data.model_type,"llm");
      assert.equal(data.appid,"123");
      return Response.json({trans_result:[{dst:"day"}]});
    }
    if(url.includes("createjob")){
      assert.equal(data.input.filename,document.name);
      assert.equal(data.input.format,document.name.split(".").pop().toLowerCase());
      if(url.endsWith("createjob/trans")) {
        assert.equal(data.input.fileId,fileId);
        assert.equal(data.input.content,undefined);
      }
      assert.equal(data.input.transImage,0);
      assert.equal(data.input.modelType,"llm");
    }
    return Response.json({code:0,data:url.endsWith("createjob/quote")?{fileId}:url.endsWith("query/quote")?info:
      url.endsWith("createjob/trans")?{requestId:"123"}:{status:1,fileSrcUrl:"https://example.com/file"}});
  };
  const send=async input=>{
    const req=new Request("https://localhost/v1/baidu-llm",{method:"POST",headers,body:JSON.stringify({...auth,...input})});
    return (await createBaiduLLM(config,link,api)(req)).json();
  };
  return {send,calls,info};
}
test("no provider request without opt-in, shared counter or remaining budget",async()=>{
  for(const fixture of [setup(10,{}),setup(null),setup(0)]){
    assert.ok((await fixture.send(text)).code);
    assert.equal(fixture.calls.length,0);
  }
});
test("concurrent instances spend a shared budget once, not per process",async()=>{
  const {send,calls}=setup(1);
  const responses=await Promise.all([send(text),send(text),send(text)]);
  assert.equal(responses.filter(r=>r.code==="quota").length,2);
  assert.equal(calls.length,1);
});
test("free document requires both explicit confirmation and a second zero quote",async()=>{
  const {send,info,calls}=setup();
  const {data:{id}}=await send(upload);
  assert.equal((await send({...upload,action:"quote",id})).data.amount,0);
  const confirm={...upload,action:"translate",id,content:""};
  assert.equal((await send({...confirm,name:"bad.exe"})).code,"invalid");
  assert.equal((await send({...confirm,to:"fr"})).code,"invalid");
  for(const invalid of [{amount:1},{amount:undefined},{lastFreeCharCount:0},{lastFreeCharCount:9},{charCount:null},{fileId:"other"}]){
    const original={...info};
    Object.assign(info,invalid);
    assert.equal((await send(confirm)).code,"quota");
    Object.assign(info,original);
  }
  assert.equal(calls.filter(url=>url.endsWith("createjob/trans")).length,0);
  const result=await send(confirm);
  assert.equal((await send(confirm)).code,"quota");
  assert.equal((await send({...upload,action:"result",id:result.data.id})).data.url,"https://example.com/file");
  assert.equal(calls.filter(url=>url.endsWith("createjob/trans")).length,1);
});
test("PDF confirmation forwards filename and lowercase format without resending file bytes",async()=>{
  const pdf={...upload,name:"1h) Metallic bonding.PDF"};
  const {send}=setup(10,env,pdf);
  const {data:{id}}=await send(pdf);
  const confirm={...pdf,content:"",id};
  assert.equal((await send({...confirm,action:"quote"})).data.chars,10);
  assert.ok((await send({...confirm,action:"translate"})).data.id);
});
test("no Redis fallback to /tmp when ledger is unavailable",async()=>{
  const handler=createBaiduLLM(env,null,()=>assert.fail());
  const response=await handler(new Request("https://localhost",{method:"POST",headers,body:JSON.stringify({...auth,...text})}));
  assert.equal(response.status,503);
});

test("REST ledger never receives source text and rejects unexpected replies",async()=>{
  for(const result of [null,0,"1",true]){
    const bodies=[];
    const handler=createBaiduLLM({...env,LLM_REDIS_URL:"https://example.upstash.io",LLM_REDIS_TOKEN:"dummy"},null,async(url,options)=>{
      bodies.push(options.body);
      return Response.json({result});
    });
    const resp=await handler(new Request("https://localhost",{method:"POST",headers,body:JSON.stringify({...auth,...text})}));
    assert.equal(resp.status,503);
    const commands=bodies.map(body=>JSON.parse(body));
    assert.deepEqual(commands.map(cmd=>cmd[4]),["start","refund"]);
    assert.ok(commands[0].at(-1));
    assert.equal(commands[0].at(-1),commands[1].at(-1));
    assert.equal(commands[0][8],commands[1][8]);
    assert.ok(bodies.every(body=>!body.includes(text.q)));
  }
});
test("global pause applies to the new endpoints",async()=>{
  const {send,calls}=setup(100,{...env,CLOUD_PAUSED:"1"});
  assert.equal((await send(text)).code,"disabled");
  assert.equal((await send(upload)).code,"disabled");
  assert.equal(calls.length,0);
});

test("only Unicode source characters consume the one-time budget",async()=>{
  const {send,calls}=setup(4);
  const input={...text,q:"日 A。",reference:"translate naturally"};
  assert.equal((await send({...input,q:input.q+"!"})).code,"quota");
  assert.ok((await send(input)).data);
  assert.equal((await send(text)).code,"quota");
  assert.equal(calls.length,1);
});

test("Baidu success codes must have a usable translation; failures expose only codes",async()=>{
  for(const [status,expected] of [[52000,"day"],["52000","day"],[0,"day"],[54001,"baidu_54001"],["52003","baidu_52003"],[54004,"quota"],["secret","baidu_response"]]){
    const handler=createBaiduLLM(env,{send:async(...args)=>args[3].startsWith("glossy:{pro}:")?"ok":1},async()=>Response.json({
      error_code:status,error_msg:"secret",trans_result:[{dst:"day"}]
    }));
    const response=await handler(new Request("https://localhost",{method:"POST",headers,body:JSON.stringify({...auth,...text})}));
    const data=await response.json();
    assert.equal(data.code??data.data.trans_result[0].dst,expected);
    assert.ok(!JSON.stringify(data).includes("secret"));
  }
});
test("network errors identify the failing service without exposing exception messages",async()=>{
  for(const stage of ["redis","baidu"]){
    const broken=async()=>{throw Error("secret")};
    const handler=createBaiduLLM(env,{send:stage==="redis"?broken:async(...args)=>args[3].startsWith("glossy:{pro}:")?"ok":1},broken);
    const response=await handler(new Request("https://localhost",{method:"POST",headers,body:JSON.stringify({...auth,...text})}));
    assert.deepEqual(await response.json(),{code:stage+"_network"});
  }
});

test("only a fixed probe may return sanitized 53001 diagnostics; bearer omits legacy signature", async()=>{
  for(const [q,msg,expected] of [["Hi","Service not activated","Service not activated"],["Hi","secret dummy",undefined],["Hi","account 123",undefined],["private","invalid",undefined]]){
    let sent;
    const handler=createBaiduLLM({...env,BAIDU_LLM_API_KEY:"token"},{send:async(...args)=>args[3].startsWith("glossy:{pro}:")?"ok":1},async(url,opt)=>{
      sent=opt;
      return Response.json({error_code:53001,error_msg:msg});
    });
    const r=await handler(new Request("https://localhost",{method:"POST",headers,body:JSON.stringify({...auth,...{...text,q,to:"zh"}})}));
    const data=await r.json();
    assert.equal(data.code,"baidu_53001");
    assert.equal(data.detail,expected);
    assert.equal(sent.headers.Authorization,"Bearer token");
    assert.equal(JSON.parse(sent.body).sign,undefined);
    assert.equal(JSON.parse(sent.body).reference,undefined);
  }
});

test("anonymous clients and old Pro clients cannot spend either shared allowance",async()=>{
  for(const input of [text,upload,{action:"activate",code:"invalid"},{...auth,action:"balance"}]){
    let calls=0;
    const handler=createBaiduLLM(env,{send:()=>calls++},()=>calls++);
    const res=await handler(new Request("https://localhost",{method:"POST",body:JSON.stringify(input)}));
    assert.equal((await res.json()).code,"license");
    assert.equal(calls,0);
  }
});
test("Redis errors cannot convert a failed personal debit into a paid request",async()=>{
  for(const failure of ["balance","frozen","daily","busy","license","seats"]){
    let sent=0;
    const handler=createBaiduLLM(env,{send:async()=>failure},()=>sent++);
    const res=await handler(new Request("https://localhost",{method:"POST",headers,body:JSON.stringify({...auth,...text})}));
    assert.equal((await res.json()).code,failure);
    assert.equal(sent,0);
  }
});
