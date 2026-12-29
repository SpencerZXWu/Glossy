const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

function fixture(sequence) {
  const node = () => ({ append() {}, replaceChildren() {}, setAttribute() {} });
  const nav = {};
  const group = node();
  const Glossy = {
    i18n: { language: () => "zh" },
    async invoke(cmd) {
      assert.equal(cmd, "pro_workspace");
      const result = sequence.shift();
      if (result instanceof Error) throw result;
      return result;
    }
  };
  const document = { createElement: node, createTextNode: node, getElementById: id => nav[id] ??= node() };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/js/pro.js"), "utf8"), {
    window: { Glossy }, document, setTimeout: fn => fn()
  });
  const panel = Glossy.pro.mount({
    overview: node(), editor: node(), management: node(), group, workspace: node(),
    profilesNav: node(), glossary: () => null, setProfiles() {}
  });
  return { panel, nav, group };
}

test("Pro startup retries temporary failures and shares one read across focus events", async () => {
  const reads = [Error("starting"), Error("read"), 4];
  const {panel, nav, group} = fixture(reads);
  const pending = panel.refresh();
  assert.equal(panel.refresh(), pending);
  await pending;
  assert.equal(reads.length, 0);
  assert.equal(group.hidden, false);
  assert.equal(nav.proDocumentNav.hidden, false);
});

test("A signed base pack, a bad signature and no pack have distinct states", async () => {
  const reads = [0, Error("signature"), 2, null];
  const {panel, nav, group} = fixture(reads);
  await panel.refresh();
  assert.equal(group.hidden, false);
  assert.equal(nav.proCompareNav.hidden, true);
  await panel.refresh();
  assert.equal(group.hidden, true);
  assert.equal(reads.length, 2);
  await panel.refresh();
  assert.equal(nav.proCompareNav.hidden, false);
  assert.equal(nav.proAiNav.hidden, true);
  await panel.refresh();
  assert.equal(panel.installed(), false);
});
