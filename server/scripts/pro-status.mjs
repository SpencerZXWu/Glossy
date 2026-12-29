import {inventory,products} from "../src/entitlements.js";

const caps={text:900000,doc:450000};
const number=n=>n.toLocaleString("en-US");
const valid=(n,cap)=>Number.isSafeInteger(n)&&n>=0&&n<=cap;

export async function status(command,initial){
  const snapshot=await command(["MGET",inventory,"glossy:llm:lifetime:text","glossy:llm:lifetime:doc"]);
  if(!Array.isArray(snapshot)||snapshot.length!==3||snapshot.some(x=>x==null))
    throw Error("缺少库存或全局预算，请检查数据库连接。请勿重置库存。");
  let stock;
  try {stock=JSON.parse(snapshot[0]);} catch {throw Error("库存格式异常，无法计算。");}
  const rows=["text","doc"].map((kind,i)=>{
    const raw=String(snapshot[i+1]), remaining=Number(raw), available=stock?.[kind];
    if(!/^\d+$/.test(raw)||!valid(remaining,caps[kind])||!valid(available,caps[kind]))
      throw Error("库存或预算数值异常，无法计算。");
    const start=initial?.[kind];
    const allocated=valid(start,caps[kind])&&start>=available?start-available:null;
    return {name:i?"文档":"文本",remaining,available,allocated,spent:caps[kind]-remaining,
      copies:Math.floor(available/products.PRO[i])};
  });
  const lines=["Glossy Pro 额度概览（字）","项目                文本          文档"];
  for(const [label,key] of [["全局剩余预算","remaining"],["未分配库存  ","available"],["累计发码分配","allocated"],["累计预算扣减","spent"]]){
    lines.push(label+rows.map(r=>(r[key]===null?"--":number(r[key])).padStart(14)).join(""));
  }
  const copies=Math.min(...rows.map(r=>r.copies));
  lines.push("按库存还可生成 "+number(copies)+" 份 Pro 激活码。");
  if(rows.some(r=>r.allocated===null)) lines.push("-- 表示缺少有效的建库基数，无法计算累计分配。");
  for(const row of rows) if(row.remaining<row.available)
    lines.push("警告："+row.name+"全局预算低于未分配库存，请暂停发码并核账。");
  lines.push("发码时扣库存，翻译时扣预算。预算扣减含建库前测试和未回补的预扣，不代表百度账单。");
  return lines.join("\n");
}
