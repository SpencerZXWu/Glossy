"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFrontend } = require("./helpers/load-scripts.js");
const { analyze, compose } = loadFrontend({ files: ["text-cleanup.js"] }).Glossy.textCleanup;
const wrap = [
  "This paragraph contains a long sentence which continues across",
  "multiple printed lines because the original page has a fixed width",
  "and this final line completes the original paragraph.",
].join("\n");
test("suggests joins for consistently wrapped prose and allows each join to be rejected", () => {
  const p = analyze(wrap);
  assert.equal(p.suggestions.length, 2);
  assert.equal(compose(p), wrap.replaceAll("\n", " "));
  p.suggestions[0].selected = false;
  assert.ok(compose(p).includes("across\nmultiple"));
});
test("keeps paragraphs, separate questions, short lines, lists and code unchanged", () => {
  for (const text of ["First question?\nSecond question?", "标题\n第一行\n第二行", "1. First question\n2. Next question", "Name\nAddress\nCity", "```js\n"+wrap+"\n```", "const value = 1;\n    return value;", "| a | b |\n| c | d |", "https://example.com/a\nhttps://example.com/b", "  poetry\n  next line", "First sentence.\nNext sentence."]) {
    assert.equal(compose(analyze(text), { spaces: true }), text);
  }
  const p = analyze(wrap+"\n\n"+wrap);
  assert.ok(compose(p).includes("paragraph.\n\nThis"));
});
test("keeps uncertain hyphens until explicitly accepted", () => {
  const text = "The transla-\ntion continues here";
  assert.equal(compose(analyze(text)), text);
  assert.equal(compose(analyze(text, { hyphen: true })), "The translation continues here");
  assert.equal(compose(analyze("well-known\nword")), "well-known\nword");
});
test("space cleanup is optional, protects indentation and retains bilingual word separation", () => {
  const text = "这 是 中文  text  here\n  keep  code";
  assert.equal(compose(analyze(text)), text);
  assert.equal(compose(analyze(text), { spaces: true }), "这是中文 text here\n  keep  code");
});
test("preserves newline encoding, final newline, empty input and unselected content", () => {
  for (const text of ["", "\r\n", "a\rb\r", "a\r\nb\r\n", "a\r\nb\nc\rd", "<img src=x onerror=alert(1)>"])
    assert.equal(compose(analyze(text)), text);
  const windows = wrap.replaceAll("\n", "\r\n");
  assert.equal(compose(analyze(windows, { join: false })), windows);
});
test("Chinese joins do not insert spaces, and two-line uncertainty is preserved", () => {
  const lines = ["这是一段较长的中文文字用于验证在固定版面下产生的段内换行", "这些文字继续上一行的内容并且保留原文完整的语义和段落结构", "最后这一行结束原来的段落内容。"];
  assert.equal(compose(analyze(lines.join("\n"))), lines.join(""));
  const two = lines.slice(0,2).join("\n");
  assert.equal(compose(analyze(two)), two);
});
