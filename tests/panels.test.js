const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFrontend } = require("./helpers/load-scripts.js");

test("an older answer cannot overwrite the latest remaining quota", async () => {
  const { Glossy } = loadFrontend({ files: ["cloud-quota.js"] });
  const pending = [];
  Glossy.i18n = { t: (id, number) => number || id };
  Glossy.invoke = () => new Promise(resolve => pending.push(resolve));
  const line = { removeAttribute() {}, setAttribute() {} };
  const panel = Glossy.createQuotaPanel({ cloudQuota: line, service: { value: "cloud" } }, () => true);
  const first = panel.refreshCloudQuota();
  const last = panel.refreshCloudQuota();
  pending[1]({ limit: 500, remaining: 10 });
  await last;
  pending[0]({ limit: 500, remaining: 50 });
  await first;
  assert.equal(line.textContent, "10");
});

test("duplicate bindings cannot be saved in either direction", () => {
  const { Glossy } = loadFrontend({ files: ["keycombo.js", "shortcut-panel.js"] });
  Glossy.i18n = { t: id => id };
  const rows = [true, false].map(local => ({
    local, saved: local ? "Ctrl+Enter" : "Ctrl+Q", hint: { dataset: {} }, record: {}, input: { dataset: {} }
  }));
  const panel = Glossy.createShortcutPanel(rows, () => null, assert.fail, assert.fail, assert.fail);
  for (const row of rows) {
    panel.recordHotkey(row, { ctrlKey: true, key: row.local ? "q" : "Enter", preventDefault() {} });
    assert.equal(row.hint.textContent, "hotkey.taken");
  }
  assert.deepEqual(rows.map(r => r.saved), ["Ctrl+Enter", "Ctrl+Q"]);
});
