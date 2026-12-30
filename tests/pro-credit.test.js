const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

function panel() {
  const nodes = new Map();
  const element = () => ({
    children: [], value: "", querySelectorAll: () => [], setAttribute() {},
    replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); }
  });
  function get(id) {
    if (!nodes.has(id)) nodes.set(id,element());
    return nodes.get(id);
  }
  const data = {text:99988,doc:50000,textToday:12,docToday:0,seats:1};
  const Glossy = { i18n:{language:()=>"zh"}, invoke:async()=>data };
  const document = {getElementById:get,createElement:element};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../src/js/pro-credit.js"),"utf8"),
    {window:{Glossy},document});
  Glossy.credit.render(true);
  return {get,data,Glossy,refresh:Glossy.credit.refresh};
}

test("balances work with the previous relay and with an empty Redis history", async()=>{
  const {get,data,refresh}=panel();
  get("creditCode").value="unfinished";
  await refresh();
  assert.match(get("creditEmpty").textContent,/尚未提供/);
  assert.equal(get("creditCode").value,"unfinished");
  assert.equal(get("textCreditDaily").textContent,"今日可用 9,988 字");
  data.history={};
  await refresh();
  assert.match(get("creditEmpty").textContent,/暂无记录/);
  assert.equal(get("creditMore").hidden,true);
});

test("credit details use Beijing time and distinguish refunds from deductions", async()=>{
  const {get,data,refresh}=panel();
  data.history=Array.from({length:6},(_,i)=>({
    time:Date.UTC(2026,11,28,17)/1000,event:i?"debit":"refund",kind:"doc",delta:i?-12:12
  }));
  await refresh();
  const list=get("creditRows");
  assert.equal(list.children.length,4);
  const [label,date,amount]=list.children[0].children;
  assert.equal(label.textContent,"文档 · 退回");
  assert.equal(date.textContent,"2026-12-29 01:00");
  assert.equal(amount.textContent,"+12 字");
  assert.equal(list.children[1].children[2].textContent,"-12 字");
  get("creditMore").onclick();
  assert.equal(list.children.length,6);
  get("creditMore").onclick();
  assert.equal(list.children.length,4);
  await get("creditRelease").onclick();
  await get("creditRelease").onclick();
  assert.equal(list.children.length,0);
  assert.equal(get("creditHistory").hidden,true);
});

function historyTest(){
  const {get,data,Glossy,refresh}=panel();
  Glossy.documentAction=job=>job==="local"?{label:"download"}:null;
  data.history=["local","other","local"].map((job,i)=>({time:1700000000,kind:"doc",job,event:i===2?"refund":"debit",delta:i===2?10:-10}));
  return refresh().then(()=>assert.deepEqual(get("creditRows").children.map(row=>row.children[0].children.length),[1,0,0]));
}
test("Only locally matched document debits have a download action",historyTest);

test("credit warnings distinguish total, daily and low balances", async()=>{
  const {get,data,refresh,Glossy}=panel();
  Object.assign(data,{text:0,textToday:10000,doc:4800,docToday:20000});
  await refresh();
  assert.match(get("textCreditWarning").textContent,/余额已用完/);
  assert.match(get("docCreditWarning").textContent,/今日已达/);
  data.docToday=0;
  data.text=100000;
  data.textToday=0;
  await refresh();
  assert.match(get("docCreditWarning").textContent,/余额较低/);
  assert.equal(get("textCreditWarning").hidden,true);
  Glossy.invoke=async()=>{throw Error("timeout");};
  await refresh();
  assert.match(get("creditNote").textContent,/上次查询/);
});

test("filter the latest 30 credit entries before expanding", async()=>{
  const {get,data,refresh}=panel();
  data.history=Array.from({length:31},(_,i)=>({event:"debit",kind:i<29?"text":"doc",delta:-1,time:1}));
  await refresh();
  get("creditKind").value="doc";
  get("creditKind").onchange();
  assert.equal(get("creditRows").children.length,1);
  assert.equal(get("creditMore").hidden,true);
  data.history.pop();
  data.history.pop();
  await refresh();
  assert.match(get("creditEmpty").textContent,/没有此类/);
});
