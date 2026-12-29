"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { empty, validate, merge, entryProblems } = require("../src/js/glossary.js");
const fixture = () => ({ enabled: true, activeId: "one", libraries: [{
  id: "one", name: "Computing", sourceLang: "auto", targetLang: "zh-CN",
  entries: [{ source: "API", target: "接口", preserve: false, caseSensitive: false }],
}] });

test("terminology import preserves existing data, activation and credentials isolation", () => {
  const existing = fixture(), incoming = fixture(); incoming.libraries[0].entries[0].target = "应用接口";
  incoming.libraries[0].enabled = true;
  const result = merge(existing, incoming, () => "new-id");
  assert.equal(result.added[0].enabled, false);
  assert.equal(result.config.activeId, "one"); assert.equal(result.config.enabled, true);
  assert.equal(result.config.libraries[0].entries[0].target, "接口");
  assert.equal(result.added[0].name, "Computing (2)");
  assert.equal(result.added[0].id, "new-id");
  assert.equal(existing.libraries.length, 1);
  assert.equal(merge(result.config, incoming).duplicates, 1);
  result.added[0].entries[0].target = "changed";
  assert.equal(incoming.libraries[0].entries[0].target, "应用接口");
  const firstImport = merge(empty(), fixture(), () => "first").config;
  assert.equal(firstImport.enabled, false); assert.equal(firstImport.activeId, "");
});

test("identical libraries are skipped and capacity overflow fails without partial import", () => {
  const same = merge(fixture(), fixture());
  assert.equal(same.duplicates, 1); assert.equal(same.added.length, 0);
  const existing = fixture();
  existing.libraries = Array.from({ length: 20 }, (_, i) => ({ ...fixture().libraries[0], id: i ? "id-" + i : "one", name: "Library " + i }));
  const incoming = fixture(); incoming.libraries[0].entries[0].target = "独特译法";
  assert.throws(() => merge(existing, incoming, () => "overflow"), /glossary_invalid/);
  assert.equal(existing.libraries.length, 20);
});

test("conflicting case rules are rejected while distinct case-sensitive terms are accepted", () => {
  const config = fixture();
  config.libraries[0].entries.push({ source: "api", target: "different", preserve: false, caseSensitive: true });
  assert.throws(() => validate(config), /glossary_conflict/);
  config.libraries[0].entries[0].caseSensitive = true;
  assert.doesNotThrow(() => validate(config));
});

test("empty, malformed and excessive terms cannot be saved or imported", () => {
  assert.deepEqual(validate(empty()), empty());
  for (const change of [
    (c) => { c.activeId = "unknown"; },
    (c) => { c.libraries[0].enabled = "no"; },
    (c) => { c.libraries[0].entries[0].target = ""; },
    (c) => { c.libraries[0].entries[0].source = "API\n"; },
    (c) => { c.libraries[0].entries[0].source = "字".repeat(121); },
    (c) => { c.libraries[0].entries[0].preserve = "false"; },
    (c) => { c.libraries.push(c.libraries[0]); },
  ]) { const config = fixture(); change(config); assert.throws(() => validate(config), /glossary_invalid/); }
  const preserved = fixture(); preserved.libraries[0].entries[0].target = ""; preserved.libraries[0].entries[0].preserve = true;
  assert.doesNotThrow(() => validate(preserved));
});

test("editing marks both conflicting rows and identifies incomplete translations", () => {
  const entry = fixture().libraries[0].entries[0];
  const entries = [entry, { ...entry, source: "api", caseSensitive: true }, { ...entry, source: "Glossy", target: "" }];
  const problems = entryProblems(entries);
  assert.equal(problems.get(0), "glossary_conflict");
  assert.equal(problems.get(1), "glossary_conflict");
  assert.equal(problems.get(2), "glossary_invalid");
  entries[0] = { ...entry, caseSensitive: true }; entries[2].preserve = true;
  assert.equal(entryProblems(entries).size, 0);
});
