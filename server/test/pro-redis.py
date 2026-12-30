"""Offline integration test: pip install 'fakeredis[lua]' then run from server/."""
from pathlib import Path
import subprocess, json, concurrent.futures
import fakeredis
db = fakeredis.FakeRedis(decode_responses=True)
script = subprocess.check_output(["node","--input-type=module","-e","import {walletScript} from './src/entitlements.js';process.stdout.write(walletScript)"],cwd=Path(__file__).resolve().parents[1]).decode()
db.set("account",json.dumps(dict(text=100000,doc=50000)))
def call(op, device="a", job="", units=0, kind="text", day="d"):
    second = "submitted:"+job if op=="start" and kind=="doc" else "voucher"
    return db.eval(script,2,"account",second,op,device,day,"100",job,kind,str(units))
assert call("check")=="license"
assert json.loads(call("activate"))["text"]==100000
assert json.loads(call("activate","b"))["seats"]==2
assert call("activate","c")=="seats"
assert call("start",job="1",units=9000)=="ok"
assert call("start","b","2",1001)=="daily"
assert call("start","b","2",1000)=="ok"
assert call("start",job="3",kind="doc",units=1)=="busy"
assert call("refund",job="1")==call("refund",job="1")=="ok"
assert call("finish",job="2")=="ok"
assert call("start",job="4",units=20001,kind="doc")=="daily"
assert json.loads(call("activate"))["text"]==99000
db.set("voucher",json.dumps(dict(text=100000,doc=0)))
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    answers=list(pool.map(lambda _:call("redeem"),range(8)))
assert answers.count("voucher")==7
history=json.loads(call("balance"))["history"]
assert [(entry["event"],entry["delta"]) for entry in history]==[("redeem",100000),("refund",9000),("debit",-1000),("debit",-9000)]
assert all(set(entry)=={"time","event","kind","delta"} for entry in history)
assert call("release")=="ok"
assert call("check")=="license"
assert json.loads(call("activate","c",day="tomorrow"))["text"]==199000
assert json.loads(call("balance","b",day="tomorrow"))["textToday"]==0
assert call("start","b","midnight",5,day="tomorrow")=="ok"
assert call("finish","b","midnight",day="d")=="ok"
assert json.loads(call("balance","b",day="tomorrow"))["textToday"]==5
for i in range(35):
    assert call("start","b","test",1)=="ok"
    assert call("finish","b","test")=="ok"
assert len(json.loads(call("balance","b"))["history"])==30
assert call("start","b","late",12,"doc")=="ok"
assert db.eval(script,2,"account","submitted:next","start","b","d","9000","next","doc","2")=="ok"
assert "late" in json.loads(db.get("account"))["jobs"]
assert call("refund","b","late")==call("refund","b","late")=="ok"
assert json.loads(call("balance","b"))["doc"]==49998
assert call("start","b","late",12,"doc")=="busy"
assert 0 < db.ttl("submitted:late") <= 7500
assert call("start","b","done",3,"doc")=="ok"
assert call("finish","b","done")=="ok"
assert call("start","b","done",3,"doc")=="busy"
admin=(Path(__file__).resolve().parents[1]/"scripts/pro-admin.mjs").read_text(encoding="utf8").split("const script=`",1)[1].split("`;",1)[0]
assert db.eval(admin,1,"account","refund","next","9001")=="still active"
assert db.eval(admin,1,"account","settle","next","9001")=="still active"
assert json.loads(db.eval(admin,1,"account","settle","next","18000"))["doc"]==49995
assert db.eval(admin,1,"account","refund","next","18001")=="unknown or settled job"
db.set("account",json.dumps(dict(frozen=True)))
assert call("activate")=="frozen"
print("PASS: shared seats, daily reset, concurrent redemption, jobs, refund, freeze")

import threading, os
server = fakeredis.TcpFakeServer(("127.0.0.1", 0))
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    env=dict(os.environ, GLOSSY_TEST_REDIS_PORT=str(server.server_address[1]))
    subprocess.run(["node",str(Path(__file__).with_name("pro-flow.mjs"))],env=env,check=True,timeout=25)
finally:
    server.shutdown()
    server.server_close()
