import {issue,prefix,products} from "../src/entitlements.js";

// Issuance creates only the two balances. Activation persists additional fields
// even after release/reset, so empty current seats alone cannot prove non-use.
export const replaceScript = `
local raw=redis.call('GET',KEYS[1])
if not raw then return 'missing' end
local account=cjson.decode(raw)
for k in pairs(account) do
  if k~='text' and k~='doc' and k~='frozen' then return 'used' end
end
if account.frozen then return 'frozen' end
if account.text~=tonumber(ARGV[1]) or account.doc~=tonumber(ARGV[2]) then return 'changed' end
if redis.call('RENAMENX',KEYS[1],KEYS[2])~=1 then return 'duplicate' end
return 'OK'`;

export async function replaceUnused(command,id){
  if(!/^[a-f0-9]{64}$/.test(id||""))throw Error("请输入发码时第二列的 64 位授权编号");
  const next=issue("PRO");
  const key=prefix+"account:";
  let result;
  try{
    result=await command(["EVAL",replaceScript,"2",key+id,key+next.id,...products.PRO.map(String)]);
  }catch{
    console.error("换码结果未确认，先用 show 核对新旧编号。仅在旧编号失效且新编号存在时使用以下新码。");
    console.error(next.code,next.id);
    throw Error("请求结果未知，请勿重复换码");
  }
  if(result!=="OK")throw Error(({
    missing:"找不到旧授权，请核对编号",
    used:"已激活过或状态不符合要求，不能换码",
    frozen:"授权已冻结，不能换码",
    changed:"额度与新品不符，不能换码",
    duplicate:"新编号冲突，旧码仍有效"
  })[result]||"换码未确认");
  return next;
}
