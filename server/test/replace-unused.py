from pathlib import Path
import json,subprocess,fakeredis
root=Path(__file__).resolve().parents[1]
js="""import {replaceUnused} from './scripts/replace-unused.mjs';
import {digest} from './src/entitlements.js';
let args;
const next=await replaceUnused(async command=>{args=command;return 'OK'},'a'.repeat(64));
if(!next.code.startsWith("PRO-")||digest(next.code)!==next.id||args[4]!=="glossy:{pro}:account:"+next.id)throw Error();
console.log(JSON.stringify(args));"""
args=json.loads(subprocess.check_output(["node","--input-type=module","-e",js],cwd=root))
db=fakeredis.FakeRedis(decode_responses=True)
old,new=args[3:5]
stock="glossy:{pro}:stock"
db.set(stock,"unchanged")
base=dict(text=100000,doc=50000)
for extra,outcome in [({"devices":{}},"used"),({"history":[]},"used"),({"frozen":True},"frozen"),({"text":1},"changed")]:
    raw=json.dumps({**base,**extra})
    db.set(old,raw)
    assert db.execute_command(*args)==outcome and db.get(old)==raw and not db.exists(new)
db.set(old,json.dumps(base))
db.set(new,"occupied")
assert db.execute_command(*args)=="duplicate" and db.get(new)=="occupied"
db.delete(new)
assert db.execute_command(*args)=="OK" and not db.exists(old) and json.loads(db.get(new))==base
assert db.execute_command(*args)=="missing" and db.get(stock)=="unchanged"
print("PASS: unused PRO rotation, protected accounts, collision, replay, inventory")
