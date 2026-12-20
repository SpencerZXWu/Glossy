(function (Glossy) {
  "use strict";
  const cjk = /[\u3400-\u9fff]/u;
  const protectedLine = (s) => /^\s|^(?:[-*+•●▪] |(?:\d+[.)、]|[（(]\d+[）)]|[一二三四五六七八九十]+[、.])\s*|#{1,6}\s|>|```|~~~)/u.test(s)
    || /^(?:const |let |var |import |from |def |class |function |return |SELECT |INSERT |CREATE |\/\/)/u.test(s)
    || /(?:https?:\/\/|www\.|\t|\||[{}]|;\s*$|^\S+@\S+|^\w:\\)/u.test(s);

  // Plain text has no reliable paragraph geometry. Only propose joins in
  // paragraphs with at least three long, consistently wrapped lines.
  function analyze(value, options = {}) {
    const source = String(value ?? "");
    const lines = source.split(/\r\n|\n|\r/);
    const suggestions = [];
    let fenced = false;
    const blocked = lines.map((line) => {
      if (/^\s*(```|~~~)/u.test(line)) { fenced = !fenced; return true; }
      return fenced || !line.trim() || protectedLine(line);
    });
    for (let start = 0; start < lines.length;) {
      if (blocked[start]) { start++; continue; }
      let end = start;
      while (end < lines.length && !blocked[end]) end++;
      const lengths = lines.slice(start, end).map((s) => Array.from(s).length);
      const longest = lengths.reduce((a, b) => Math.max(a, b), 0);
      for (let i = start; i + 1 < end; i++) {
        const left = lines[i], right = lines[i + 1];
        if (/[.!?。！？：:；;…][”’"')）\]]*\s*$/u.test(left)) continue;
        const brokenWord = /[a-z]{2,}-$/u.test(left) && /^[a-z]{2,}\b/u.test(right);
        if (brokenWord) {
          suggestions.push({ line: i, kind: "hyphen", selected: options.hyphen === true });
          continue;
        }
        if (/-\s*$/u.test(left)) continue;
        const minimum = cjk.test(left) ? 24 : 45;
        if (end - start < 3 || left.length < minimum || right.length < minimum / 2
          || left.length < longest * .82) continue;
        if (options.join !== false) suggestions.push({ line: i, kind: "join", selected: true });
      }
      start = end;
    }
    return { source, lines, newlines: source.match(/\r\n|\n|\r/g) || [], blocked, suggestions };
  }

  function compose(plan, options = {}) {
    const breaks = new Map(plan.suggestions.filter((s) => s.selected).map((s) => [s.line, s.kind]));
    let output = "";
    plan.lines.forEach((raw, i) => {
      let line = raw;
      if (options.spaces && !plan.blocked[i]) {
        line = line.replace(/([\u3400-\u9fff]) +(?=[\u3400-\u9fff])/gu, "$1").replace(/ {2,}/gu, " ");
      }
      if (i) {
        const kind = breaks.get(i - 1);
        if (kind === "hyphen") output = output.replace(/-$/u, "");
        else if (kind !== "join") output += plan.newlines[i - 1];
        else if (!(cjk.test(output.slice(-1)) && cjk.test(line.charAt(0)))) output += " ";
      }
      output += line;
    });
    return output;
  }

  function mount(target, { read, write, onLayout }) {
    const labels = new Map();
    const el = (tag, cls, text) => {
      const item = document.createElement(tag);
      if (cls) item.className = cls;
      if (text) {
        item.textContent = text;
        if (labels.has(text)) item.setAttribute("data-i18n", labels.get(text));
      }
      return item;
    };
    const t = (key) => {
      const fullKey = "cleanup." + key, text = Glossy.i18n.t(fullKey);
      labels.set(text, fullKey);
      return text;
    };
    const panel = el("details", "text-cleanup");
    const summary = el("summary", "", t("title"));
    panel.append(summary, el("p", "hint", t("hint")));
    const controls = el("div", "cleanup-options");
    const checks = {};
    for (const key of ["join", "hyphen", "spaces"]) {
      const label = el("label", "check");
      const box = el("input"); box.type = "checkbox"; box.checked = key === "join";
      checks[key] = box;
      label.append(box, el("span", "", t(key))); controls.append(label);
    }
    const previews = el("div", "cleanup-previews");
    const before = el("textarea"), after = el("textarea");
    for (const [field, key] of [[before, "before"], [after, "after"]]) {
      const label = el("label", "cleanup-preview");
      field.readOnly = true; field.rows = 6;
      field.setAttribute("aria-label", t(key));
      field.setAttribute("data-i18n-aria-label", "cleanup." + key);
      label.append(el("span", "", t(key)), field); previews.append(label);
    }
    const changes = el("div", "cleanup-changes");
    const status = el("p", "hint"); status.setAttribute("role", "status");
    const actions = el("div", "cleanup-actions");
    const button = (key, action) => {
      const b = el("button", "ghost", t(key)); b.type = "button";
      b.addEventListener("click", action); actions.append(b); return b;
    };
    let plan, original = null, applied = null;
    const opts = () => Object.fromEntries(Object.entries(checks).map(([key, box]) => [key, box.checked]));
    const update = () => {
      after.value = compose(plan, opts());
      apply.disabled = after.value === plan.source;
      status.textContent = t(after.value === plan.source ? "unchanged" : "ready");
      onLayout?.();
    };
    const preview = () => {
      plan = analyze(read(), opts()); before.value = plan.source;
      changes.replaceChildren();
      for (const suggestion of plan.suggestions) {
        const label = el("label", "check cleanup-change");
        const box = el("input"); box.type = "checkbox"; box.checked = suggestion.selected;
        box.addEventListener("change", () => { suggestion.selected = box.checked; update(); });
        label.append(box, el("span", "", `${t(suggestion.kind)} · ${suggestion.line + 1} → ${suggestion.line + 2}\n${plan.lines[suggestion.line].slice(-45)} ↵ ${plan.lines[suggestion.line + 1].slice(0, 45)}`));
        changes.append(label);
      }
      update();
    };
    button("preview", preview);
    const apply = button("apply", () => {
      if (read() !== plan.source) { preview(); status.textContent = t("stale"); return; }
      original = plan.source; applied = after.value;
      write(applied); undo.disabled = false; apply.disabled = true; status.textContent = t("applied");
    });
    const undo = button("undo", () => {
      if (read() !== applied) { status.textContent = t("conflict"); return; }
      write(original); applied = original = null; undo.disabled = true; preview();
    });
    undo.disabled = true; apply.disabled = true;
    panel.append(controls, previews, changes, status, actions);
    controls.addEventListener("change", preview);
    panel.addEventListener("toggle", () => { if (panel.open) preview(); else onLayout?.(); });
    panel.addEventListener("cleanup-reset", () => {
      original = applied = null;
      undo.disabled = true;
      preview();
    });
    target.append(panel);
    // Enter inside the preview never submits an OCR translation.
    panel.addEventListener("keydown", (event) => event.stopPropagation());
    return panel;
  }
  Glossy.textCleanup = { analyze, compose, mount };
})(window.Glossy = window.Glossy || {});
