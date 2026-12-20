"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadFrontend, JS_DIR } = require("./helpers/load-scripts.js");
const { createModel, count, limit } = loadFrontend({ files: ["collection.js"] }).Glossy.collection;
test("collects in order without changing internal line breaks or losing repeated passages", () => {
  const m = createModel();
  assert.equal(m.add("  "), false);
  m.add("one\ntwo"); m.add("second"); m.add("second");
  assert.equal(m.text, "one\ntwo\n\nsecond\n\nsecond");
  const id = m.items[2].id;
  m.move(id, -1); m.move(id, -1);
  assert.equal(m.text, "second\n\none\ntwo\n\nsecond");
  m.remove(id); m.undo();
  assert.equal(m.items[0].id, id);
  m.add("  keep indentation\n    keep nested indentation\n");
  assert.ok(m.text.endsWith("  keep indentation\n    keep nested indentation\n"));
});
test("undo restores cleared and organized text, while editing invalidates a prepared version", () => {
  const m = createModel(); m.add("one"); m.add("two");
  m.prepare("organized"); m.clear(); m.undo();
  assert.equal(m.text, "organized");
  m.edit(m.items[0].id, "changed");
  assert.equal(m.text, "changed\n\ntwo");
  m.undo(); assert.equal(m.text, "organized");
  m.undo(); assert.equal(m.text, "one\n\ntwo");
});
test("typing within one edit session is a single undo operation", () => {
  const m = createModel(); m.add("start"); const id = m.items[0].id;
  m.edit(id, "s"); m.edit(id, "something");
  m.undo(); assert.equal(m.text, "start");
  m.edit(id, "first"); m.endEdit(); m.edit(id, "second");
  m.undo(); assert.equal(m.text, "first");
});
test("character limit matches native translation and counts supplementary Unicode once", () => {
  const source = fs.readFileSync(path.resolve(JS_DIR, "../../src-tauri/src/translate/mod.rs"), "utf8");
  assert.equal(limit, Number(source.match(/MAX_TEXT_CHARS: usize = (\d+)/)[1]));
  const m = createModel(); assert.equal(m.canSubmit, false);
  m.add("😀".repeat(limit)); assert.equal(count(m.text), limit); assert.equal(m.canSubmit, true);
  m.add("more"); assert.equal(m.canSubmit, false);
  assert.equal(m.items.length, 2);
});
test("undo history is bounded and returned items cannot mutate stored content", () => {
  const m = createModel();
  for (let i = 0; i < 30; i++) m.add(String(i));
  const items = m.items; items[0].text = "changed outside";
  assert.equal(m.items[0].text, "0");
  let times = 0; while (m.undo()) times++;
  assert.equal(times, 20); assert.equal(m.items.length, 10);
  assert.equal(m.move(-1, 1), false);
});
