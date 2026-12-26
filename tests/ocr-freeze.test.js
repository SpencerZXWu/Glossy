"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function picker() {
  const calls = [], events = {}, documentEvents = {}, pending = [];
  const image = { src: "", decode: () => new Promise((resolve, reject) => pending.push({ resolve, reject })), removeAttribute() { this.src = ""; } };
  const node = { style: {}, setAttribute() {} };
  const document = { hidden: false, body: { classList: { remove() {}, add() {} } }, getElementById: id => id === "frozenFrame" ? image : node, addEventListener: (name, fn) => documentEvents[name] = fn };
  const Glossy = {
    i18n: { t: x => x, set() {}, apply() {} }, readSettings: async () => ({}),
    listen(name, fn) { events[name] = fn; return Promise.resolve(); },
    async invoke(name, args) { calls.push({ name, args }); if (name === "ocr_preview") return { session: 7, image: "data:image/png;base64,fixture" }; },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/js/ocr.js"), "utf8"), { document, window: { Glossy, addEventListener() {} }, console: { warn() {} } });
  return { calls, image, pending, document, documentEvents, begin: () => events["glossy://ocr"]({ payload: "once" }) };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
test("screenshot remains hidden until the actual frozen frame has decoded", async () => {
  const p = picker(), run = p.begin(); await tick();
  assert.equal(p.image.src, "data:image/png;base64,fixture");
  assert.equal(p.calls.some(x => x.name === "ocr_ready"), false);
  p.pending[0].resolve(); await run;
  assert.equal(p.calls.find(x => x.name === "ocr_ready").args.session, 7);
});
test("a cancelled frame cannot reveal itself after its decode completes", async () => {
  const p = picker(), run = p.begin(); await tick();
  p.document.hidden = true; p.documentEvents.visibilitychange();
  assert.equal(p.image.src, "");
  p.pending[0].resolve(); await run;
  assert.equal(p.calls.some(x => x.name === "ocr_ready"), false);
});
test("a failed decode cancels only the snapshot session it was given", async () => {
  const p = picker(), run = p.begin(); await tick();
  p.pending[0].reject(Error("decode failed")); await run;
  assert.equal(p.image.src, "");
  assert.equal(p.calls.find(x => x.name === "ocr_cancel").args.session, 7);
});
