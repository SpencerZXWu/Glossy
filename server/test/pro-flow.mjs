// Invoked only by pro-redis.py against its isolated localhost Redis.
import assert from "node:assert/strict";
import {createRedisLink} from "../src/redis-link.js";
import {createBaiduLLM} from "../src/baidu-llm.js";
import {issue,inventory,prefix} from "../src/entitlements.js";
const port=Number(process.env.GLOSSY_TEST_REDIS_PORT);
if(!port)throw Error("Run with pro-redis.py");
const link=createRedisLink({host:"127.0.0.1",port});
const env={BAIDU_APP_ID:"test",BAIDU_KEY:"dummy",BAIDU_LLM_FREE_ONLY:"1"};
let requests=0, lost="", failText=false;
const unreliable={async send(...args){
  const value=await link.send(...args);
  if(lost && args[3].startsWith(prefix) && args[3+Number(args[2])]===lost){
    lost="";
    throw Error("response lost after commit");
  }
  return value;
}};
const handler=createBaiduLLM({...env,BAIDU_LLM_API_KEY:"test-token"},unreliable,async(url,options)=>{
  if(url.includes("/doctrans/")){
    assert.equal(options.headers.Authorization,"Bearer test-token");
    const fileId="1".repeat(32);
    const data=url.endsWith("createjob/quote")?{fileId}:url.endsWith("query/quote")?
      {fileId,status:1,amount:0,charCount:12,lastFreeCharCount:40000}:
      url.endsWith("createjob/trans")?{requestId:50}:{status:2};
    return Response.json({code:0,data});
  }
  requests++;
  if(failText) throw Error("provider offline");
  return Response.json({trans_result:[{dst:"你好"}]});
});
const pro=issue("PRO"),voucher=issue("T10");
async function call(action,extra={},device="a"){
  const body={action,account:pro.id,...extra};
  const req=new Request("https://localhost/v1/baidu-llm",{method:"POST",
    headers:device?{"x-glossy-device":device.repeat(43)}:{},body:JSON.stringify(body)});
  return (await handler(req)).json();
}
try {
  const text={q:"Hi",to:"zh",reference:""};
  assert.equal((await call("text",text,"")).code,"license");
  assert.equal(await link.send(...pro.command),"missing stock");
  await link.send("SET",inventory,JSON.stringify({text:200000,doc:50000}));
  assert.equal(await link.send(...pro.command),"OK");
  assert.equal(await link.send(...pro.command),"duplicate");
  assert.equal(await link.send(...voucher.command),"OK");
  assert.equal(await link.send(...issue("PRO").command),"insufficient stock");
  assert.equal((await call("text",text)).code,"license");
  assert.equal((await call("activate",{code:pro.code})).data.account,pro.id);
  assert.equal((await call("text",text)).code,"quota");
  assert.equal(requests,0);
  assert.equal((await call("balance")).data.text,100000);
  await link.send("SET","glossy:llm:lifetime:text","900000");
  assert.equal((await call("text",text)).data.trans_result[0].dst,"你好");
  assert.equal((await call("text",text,"b")).code,"license");
  assert.equal((await call("activate",{code:pro.code},"b")).data.text,99998);
  assert.equal((await call("activate",{code:pro.code},"c")).code,"seats");
  assert.equal((await call("redeem",{code:voucher.code})).data.text,199998);
  assert.equal((await call("redeem",{code:voucher.code},"b")).code,"voucher");
  assert.deepEqual((await call("release")).data,{});
  assert.equal((await call("text",text)).code,"license");
  assert.equal((await call("activate",{code:pro.code},"c")).data.text,199998);
  assert.equal(requests,1);
  await link.send("SET","glossy:llm:lifetime:doc","450000");
  const doc={from:"en",to:"zh"};
  const file=await call("upload",{...doc,name:"a.txt",content:"YWJj"},"c");
  const quote={...doc,id:file.data.id,name:"a.txt"};
  assert.equal((await call("quote",quote,"c")).data.chars,12);
  const job=await call("translate",quote,"c");
  assert.equal((await call("translate",quote,"c")).code,"busy");
  // An ambiguous duplicate must never roll back another device's live job.
  lost="start";
  assert.equal((await call("translate",quote,"b")).code,"redis_network");
  assert.equal((await call("balance",{},"c")).data.doc,49988);
  for(let i=0;i<2;i++)assert.equal((await call("result",{...doc,id:job.data.id},"c")).code,"document_failed");
  assert.equal((await call("balance",{},"c")).data.doc,50000);
  assert.equal((await call("translate",quote,"c")).code,"busy");
  assert.equal((await link.send("GET","glossy:llm:lifetime:doc")),"449988");
  const history=(await call("balance",{},"c")).data.history;
  assert.deepEqual(history.slice(0,4).map(x=>[x.event,x.kind,x.delta]),[
    ["refund","doc",12],["debit","doc",-12],["redeem","text",100000],["debit","text",-2]
  ]);
  assert.equal(history[1].job,job.data.id.split(".")[2]);
  assert.equal(history[0].job,history[1].job);
  assert.ok(!JSON.stringify(history).includes("a.txt"));
  assert.ok(history.every(x=>Number.isSafeInteger(x.time)));
  lost="start";
  assert.equal((await call("text",text,"c")).code,"redis_network");
  assert.equal(requests,1);
  assert.equal((await call("balance",{},"b")).data.text,199998);
  failText=true;
  lost="refund";
  assert.equal((await call("text",text,"c")).code,"baidu_network");
  assert.equal((await call("balance",{},"b")).data.text,199998);
  assert.equal(requests,2);
  failText=false;
  lost="finish";
  assert.ok((await call("text",text,"b")).data);
  assert.equal(requests,3);
  assert.equal((await call("balance",{},"c")).data.text,199996);
  assert.equal((await call("activate",{code:pro.code},"c")).data.text,199996);
  const raw=await link.send("GET",prefix+"account:"+pro.id);
  assert.ok(!raw.includes(pro.code)&&!raw.includes("c".repeat(43)));
  console.log("PASS: operator stock, issuance, activation, auth, budget, top-up, device transfer");
} finally {link.close()}
