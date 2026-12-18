const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFrontend } = require("./helpers/load-scripts.js");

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

test("settings no longer show or request a cloud balance", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  for (const file of ["index.html", "js/app.js", "js/popup.js"]) {
    const text = fs.readFileSync(path.join(__dirname, "../src", file), "utf8");
    assert.doesNotMatch(text, /cloud_status|cloudQuota|cloud-quota|cloud\.quota/i);
  }
});

test("each major release keeps the bilingual name across patch updates", () => {
  const title = require("../src/js/versions.js");
  assert.equal(title("2.4.1"), "2.4.1");
  assert.equal(title("3.0.0"), "3.0.0 钇 Yttrium");
  assert.equal(title("3.1.2"), "3.1.2 钇 Yttrium");
  assert.equal(title("4.0.0"), "4.0.0 锆 Zirconium");
  assert.equal(title("12.0.0"), "12.0.0 镉 Cadmium");
});

test("only local confirmation accepts Enter without modifiers", () => {
  const { Glossy } = loadFrontend({ files: ["keycombo.js", "shortcut-panel.js"] });
  Glossy.i18n = { t: id => id };
  const rows = [false, true].map(local => ({
    local, saved: "", hint: { dataset: {} }, record: {}, input: { dataset: {} }
  }));
  const confirmed = [];
  const panel = Glossy.createShortcutPanel(rows, () => null, assert.fail, () => {}, key => confirmed.push(key));
  for (const row of rows) panel.recordHotkey(row, { key: "Enter", preventDefault() {} });
  assert.deepEqual(rows.map(row => row.saved), ["", "Enter"]);
  assert.deepEqual(confirmed, ["Enter"]);
});

test("settings history arrows follow the current translation and its target language", async () => {
  const { Glossy } = loadFrontend({ files: ["history-panel.js"] });
  const entries = ["fr", "zh", "de"].map(targetLang => ({ result: { sourceText: "fox", targetLang } }));
  Glossy.invoke = async () => entries;
  const panel = Glossy.createHistoryPanel({ redrawing: () => {} });
  await panel.loadHistory();
  assert.equal(panel.historyNeighbor(entries[1].result, -1), entries[2]);
  assert.equal(panel.historyNeighbor(entries[1].result, 1), entries[0]);
  assert.equal(panel.historyNeighbor(entries[0].result, 1), null);
  assert.equal(panel.historyNeighbor(null, -1), null);
});

test("release diagrams have neutral atoms and the expected shell populations", () => {
  const { elementFor } = require("../src/js/versions.js");
  assert.deepEqual(elementFor("3.0.1"), {
    name: "钇", english: "Yttrium", protons: 39, neutrons: 50, shells: [2, 8, 18, 9, 2],
  });
  assert.equal(elementFor("2.0.0"), null);
  assert.equal(elementFor("13.0.0"), null);
  assert.deepEqual(elementFor("10.0.0").shells, [2, 8, 18, 18]);
  for (let major = 3; major <= 12; major++) {
    const { shells, protons } = elementFor(major + ".0.0");
    assert.equal(protons, major + 36);
    assert.equal(shells.reduce((sum, count) => sum + count), protons);
  }
});

test("3D release artwork preserves particle counts and scales with the atomic number", () => {
  const { build, orbit, project } = require("../src/js/atom-model.js");
  const { elementFor } = require("../src/js/versions.js");
  let previous = 0;
  for (let major = 3; major <= 12; major++) {
    const element = elementFor(major + ".0.0");
    const { size, layers, particles } = build(element);
    assert.ok(size > previous);
    previous = size;
    assert.equal(particles.filter(p => p.proton).length, element.protons);
    assert.equal(particles.filter(p => !p.proton).length, element.neutrons);
    assert.deepEqual(layers.map(layer => layer.count), element.shells);
    assert.equal(new Set(layers.map(layer => layer.plane[2])).size, layers.length);
    for (const layer of layers) {
      const path = orbit(layer, 0, 0, 0);
      const front = path(Math.PI / 2);
      const back = path(-Math.PI / 2);
      assert.ok(front.z > 0 && back.z < 0);
      assert.ok(project(front).scale > project(back).scale);
      assert.ok(Math.abs(Math.hypot(front.x, front.y, front.z) - layer.radius) < 1e-6);
      assert.notDeepEqual(orbit(layer, 1, 0, 0)(0), path(0));
    }
  }
});
