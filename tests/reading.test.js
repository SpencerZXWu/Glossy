const test = require("node:test"), assert = require("node:assert/strict");
const { loadFrontend } = require("./helpers/load-scripts.js");
const { aligned } = loadFrontend({files:["reading-model.js"]}).Glossy.reading;
const { sequence } = loadFrontend({files:["reading-model.js"]}).Glossy.reading;
test("reading history keeps the opened result at its chronological position", () => {
  const current = {sourceText:"middle",targetLang:"zh-CN",translation:"opened"};
  const entries = [{result:{sourceText:"newest",targetLang:"zh-CN"}},{result:{...current,translation:"stored"}},{result:{sourceText:"oldest",targetLang:"zh-CN"}}];
  const state = sequence(current, entries);
  assert.equal(state.index, 1);
  assert.equal(state.results[1].translation, "opened");
  assert.equal(entries[1].result.translation, "stored");
});
test("missing or cleared history retains the current result without cross-language matching", () => {
  const current = {sourceText:"same",targetLang:"zh-CN"};
  assert.equal(sequence(current, [{result:{sourceText:"same",targetLang:"ja"}}]).results.length, 2);
  assert.equal(sequence(current, []).results.length, 1);
  assert.equal(sequence(null, []).index, -1);
});
test("reading uses only complete existing alignment", () => {
  const result = {sourceText:"First.\nSecond.",translation:"第一。第二。",pairs:[{source:"First.",translation:"第一。"},{source:"Second.",translation:"第二。"}]};
  assert.equal(aligned(result), true);
  assert.equal(aligned({...result,pairs:result.pairs.slice(0,1)}), false);
  assert.equal(aligned({...result,translation:"different"}), false);
  assert.equal(aligned({...result,sourceText:"additional text"}), false);
  assert.equal(aligned({...result,pairs:[{},{}]}), false);
  assert.equal(aligned({...result, sourceText:"now here", pairs:[{source:"now",translation:"第一。"},{source:"here",translation:"第二。"}]}), false);
});
