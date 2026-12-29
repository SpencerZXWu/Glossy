(function (Glossy) {
  "use strict";
  const MAX_BYTES = 1024 * 1024;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const empty = () => ({ enabled: false, activeId: "", libraries: [] });
  const id = () => "term-" + globalThis.crypto.randomUUID();
  const length = (value) => Array.from(value).length;

  function entryProblems(entries) {
    const problems = new Map();
    entries.forEach((entry, index) => {
      if (!entry.source.trim() || length(entry.source) > 120
        || (!entry.preserve && !entry.target.trim()) || length(entry.target) > 240
        || /[\x00-\x1f\x7f-\x9f]/u.test(entry.source + entry.target)) {
        problems.set(index, "glossary_invalid");
      }
      entries.slice(0, index).forEach((other, previous) => {
        const same = entry.caseSensitive && other.caseSensitive ? entry.source === other.source
          : entry.source.toLowerCase() === other.source.toLowerCase();
        if (entry.source && same) {
          problems.set(previous, "glossary_conflict"); problems.set(index, "glossary_conflict");
        }
      });
    });
    return problems;
  }

  function validate(config) {
    const bad = () => { throw new Error("glossary_invalid"); };
    if (!config || typeof config.enabled !== "boolean" || typeof config.activeId !== "string"
      || !Array.isArray(config.libraries) || config.libraries.length > 20) bad();
    const ids = new Set();
    for (const lib of config.libraries) {
      if (!lib || (lib.enabled !== undefined && typeof lib.enabled !== "boolean") || typeof lib.id !== "string" || !lib.id || lib.id.length > 80 || ids.has(lib.id)
        || typeof lib.name !== "string" || !lib.name.trim() || length(lib.name) > 60
        || typeof lib.sourceLang !== "string" || typeof lib.targetLang !== "string"
        || !Array.isArray(lib.entries) || lib.entries.length > 500) bad();
      ids.add(lib.id);
      const seen = [];
      for (const entry of lib.entries) {
        if (!entry || typeof entry.source !== "string" || !entry.source.trim()
          || entry.source !== entry.source.trim() || length(entry.source) > 120
          || typeof entry.target !== "string" || length(entry.target) > 240
          || typeof entry.preserve !== "boolean" || typeof entry.caseSensitive !== "boolean"
          || (!entry.preserve && !entry.target.trim()) || /[\x00-\x1f\x7f-\x9f]/u.test(entry.source + entry.target)) bad();
        if (seen.some((other) => other.caseSensitive && entry.caseSensitive
          ? other.source === entry.source : other.source.toLowerCase() === entry.source.toLowerCase())) {
          throw new Error("glossary_conflict");
        }
        seen.push(entry);
      }
    }
    if ((config.activeId && !ids.has(config.activeId)) || (config.enabled && !config.activeId)
      || new TextEncoder().encode(JSON.stringify(config)).length > MAX_BYTES) bad();
    return config;
  }

  // Imports always add separate, inactive libraries. No automatic replacement or enablement.
  function merge(existing, incoming, nextId = id) {
    validate(existing); validate(incoming);
    const result = clone(existing), added = [], names = new Set(result.libraries.map((lib) => lib.name));
    let duplicates = 0;
    const signature = (lib) => JSON.stringify([lib.sourceLang, lib.targetLang, lib.entries]);
    const signatures = new Set(result.libraries.map(signature));
    for (const library of incoming.libraries) {
      if (signatures.has(signature(library))) { duplicates++; continue; }
      signatures.add(signature(library));
      const imported = clone(library);
      imported.id = nextId(); imported.enabled = false;
      let index = 2;
      while (names.has(imported.name)) imported.name = library.name.slice(0, 48) + " (" + index++ + ")";
      names.add(imported.name);
      result.libraries.push(imported); added.push(imported);
    }
    validate(result);
    return { config: result, added, duplicates };
  }

  function mount(root, { save }) {
    const t = (key, ...args) => Glossy.i18n.t("glossary." + key, ...args);
    const node = (tag, cls, key) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (key) { el.dataset.i18n = "glossary." + key; el.textContent = t(key); }
      return el;
    };
    const button = (key, action, parent, cls = "ghost") => {
      const el = node("button", cls === "ghost" ? cls : "ghost " + cls, key); el.type = "button";
      el.addEventListener("click", action); parent.append(el); return el;
    };
    let config = empty(), draft = null, dirty = false, busy = false, preview = null;
    let deleteArmed = false;
    const head = node("div", "panel-head"); head.append(node("h2", "", "title"));
    const enableLabel = node("label", "unit-toggle"), enabled = node("input", "switch");
    enabled.type = "checkbox"; enabled.id = "glossaryEnabled";
    enableLabel.append(enabled, node("span", "", "enabled")); head.append(enableLabel);
    const toolbar = node("div", "glossary-toolbar");
    const pickerLabel = node("label", "field", "library"), picker = node("select");
    picker.id = "glossaryLibrary"; pickerLabel.htmlFor = picker.id;
    const pickerField = node("div", "glossary-picker"); pickerField.append(pickerLabel, picker);
    toolbar.append(pickerField);
    button("new", () => {
      if (!canLeave()) return;
      if (config.libraries.length >= 20) { status.textContent = t("limit"); return; }
      draft = { id: id(), enabled: false, name: t("newName"), sourceLang: "auto", targetLang: "zh-CN", entries: [] };
      picker.replaceChildren(new Option(draft.name, draft.id)); picker.disabled = true;
      dirty = true; drawDraft(); status.textContent = t("dirty"); name.focus();
    }, toolbar, "glossary-primary");
    const exportButton = button("export", async () => {
      if (dirty) { status.textContent = t("unsavedExport"); return; }
      await operate(async () => {
        const path = await Glossy.invoke("glossary_export", { glossary: config });
        if (path) status.textContent = t("exported", path);
      });
    }, toolbar);
    const file = node("input"); file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
    button("import", () => { if (canLeave()) file.click(); }, toolbar);
    const status = node("p", "hint glossary-status"); status.setAttribute("role", "status");
    const count = node("p", "hint");
    const editor = node("div", "glossary-editor");
    const meta = node("div", "glossary-meta");
    const field = (key, input) => {
      const wrap = node("div", "field"), label = node("label", "", key);
      input.id = "glossary-" + key; label.htmlFor = input.id; wrap.append(label, input); meta.append(wrap);
      input.addEventListener("change", () => editDraft());
      return input;
    };
    const name = field("name", node("input")); name.type = "text"; name.maxLength = 60;
    name.addEventListener("input", () => editDraft());
    const source = field("sourceLang", node("select")), target = field("targetLang", node("select"));
    const rows = node("div", "glossary-rows");
    const searchLabel = node("label", "glossary-search"), search = node("input");
    search.type = "search"; search.id = "glossarySearch";
    searchLabel.append(node("span", "hint", "search"), search);
    search.placeholder = t("searchPlaceholder"); search.dataset.i18nPlaceholder = "glossary.searchPlaceholder";
    const noMatches = node("p", "hint", "noMatches"); noMatches.hidden = true;
    const rowCount = node("span", "hint"); searchLabel.append(rowCount);
    const actions = node("div", "glossary-actions");
    const add = button("add", () => {
      readDraft(); if (draft.entries.length >= 500) return;
      draft.entries.push({ source: "", target: "", preserve: false, caseSensitive: false });
      search.value = "";
      editDraft(); drawRows(); rows.lastElementChild?.querySelector("input")?.focus();
    }, actions);
    const saveButton = button("save", async () => {
      if (!draft) return;
      readDraft();
      const next = clone(config), at = next.libraries.findIndex((lib) => lib.id === draft.id);
      if (at < 0) next.libraries.push(clone(draft)); else next.libraries[at] = clone(draft);
      next.activeId = draft.id;
      next.enabled = next.libraries.some(lib => lib.enabled);
      await commit(next, "saved");
    }, actions, "glossary-primary");
    button("cancel", () => { dirty = false; preview = null; draw(); status.textContent = ""; }, actions);
    const remove = button("delete", async () => {
      if (!draft) return;
      if (!deleteArmed) { deleteArmed = true; remove.textContent = t("confirmDelete"); return; }
      const next = clone(config); next.libraries = next.libraries.filter((lib) => lib.id !== draft.id);
      if (next.activeId === draft.id) { next.activeId = next.libraries[0]?.id || ""; next.enabled = next.libraries.some(lib => lib.enabled); }
      await commit(next, "saved");
    }, actions);
    const emptyHint = node("p", "hint", "empty");
    editor.append(meta, searchLabel, rows, noMatches, actions);
    const previewBox = node("section", "glossary-preview"); previewBox.hidden = true;
    const previewText = node("p", "hint"), previewNames = node("ul");
    previewBox.append(node("h3", "", "preview"), previewText, previewNames);
    const confirmImport = button("confirmImport", async () => {
      if (!preview || !canLeave()) return;
      const result = merge(config, preview.incoming);
      if (!result.config.activeId && result.added.length) {
        result.config.activeId = result.added[0].id;
      }
      await commit(result.config, "imported");
    }, previewBox, "glossary-primary");
    button("cancel", () => { preview = null; previewBox.hidden = true; }, previewBox);
    const help = node("details", "glossary-support");
    help.append(node("summary", "", "help"), node("p", "hint", "support"), node("p", "hint", "sourceHint"));
    const trial = node("details", "glossary-support");
    const trialLabel = node("label", "field", "tryText");
    const trialText = node("input");
    trialText.id = "glossaryTrialText";
    trialText.maxLength = 1800;
    trialLabel.htmlFor = trialText.id;
    const trialOutput = node("p", "hint");
    trialOutput.setAttribute("role", "status");
    trial.append(node("summary", "", "tryTitle"), trialLabel, trialText);
    button("tryRun", async () => {
      if (!draft || !trialText.value.trim()) { trialOutput.textContent = t("tryEmpty"); return; }
      readDraft();
      await operate(async () => {
        const result = await Glossy.invoke("pro_glossary_preview", { library: draft, text: trialText.value.trim() });
        if (result.exact != null) trialOutput.textContent = t("tryExact", result.exact);
        else if (result.terms.length) trialOutput.textContent = result.terms.map(term => term.source + " → " + term.target).join(" · ");
        else trialOutput.textContent = t("tryNone");
      });
    }, trial);
    trial.append(trialOutput);
    editor.append(trial);
    root.append(head, node("p", "hint", "intro"), toolbar, count, status, emptyHint, editor, previewBox, help, file);

    function editDraft() {
      trialOutput.textContent = "";
      dirty = true; preview = null; previewBox.hidden = true; deleteArmed = false; remove.textContent = t("delete"); status.textContent = t("dirty");
      status.dataset.tone = "pending"; saveButton.disabled = false;
    }
    function canLeave() { if (dirty) status.textContent = t("dirty"); return !dirty && !busy; }
    function readDraft() {
      if (!draft) return;
      draft.name = name.value.trim(); draft.sourceLang = source.value; draft.targetLang = target.value;
      draft.entries = [...rows.children].map((row) => ({
        source: row.querySelector('[data-field="source"]').value.trim(),
        target: row.querySelector('[data-field="target"]').value.trim(),
        preserve: row.querySelector('[data-field="preserve"]').checked,
        caseSensitive: row.querySelector('[data-field="caseSensitive"]').checked,
      }));
    }
    async function operate(action) {
      if (busy) return;
      busy = true;
      root.inert = true; root.setAttribute("aria-busy", "true");
      try { await action(); } catch (error) {
        status.textContent = Glossy.errorMessage(error); status.dataset.tone = "error";
        if (draft) showProblems();
      }
      finally {
        busy = false; root.inert = false; root.removeAttribute("aria-busy");
        enabled.disabled = !draft;
      }
    }
    async function commit(next, message) {
      await operate(async () => {
        validate(next);
        const saved = await save(clone(next));
        config = clone(saved || next); dirty = false; preview = null; draw(); status.textContent = t(message); status.dataset.tone = "ok";
      });
    }
    function fillLanguage(select, selected, any) {
      select.replaceChildren();
      if (any) select.add(new Option(t("any"), "auto"));
      (Glossy.languageCodes || ["en", "zh-CN", "ja"]).forEach((item) => {
        const code = typeof item === "string" ? item : item.code;
        select.add(new Option(Glossy.i18n.languageName(code), code));
      });
      select.value = selected;
    }
    function drawRows() {
      rows.replaceChildren();
      (draft?.entries || []).forEach((entry, index) => {
        const row = node("div", "glossary-row");
        const textField = (key, value, max) => {
          const label = node("label", "glossary-term-field"), input = node("input");
          input.type = "text"; input.value = value; input.maxLength = max; input.dataset.field = key;
          label.append(node("span", "hint", key), input); row.append(label);
          input.addEventListener("input", editDraft); return input;
        };
        textField("source", entry.source, 120);
        const translation = textField("target", entry.target, 240); translation.disabled = entry.preserve;
        translation.placeholder = entry.preserve ? t("preserved") : t("translationPlaceholder");
        const switches = node("div", "glossary-term-options");
        for (const [key, label] of [["preserve", "preserve"], ["caseSensitive", "case"]]) {
          const wrap = node("label"), input = node("input"); input.type = "checkbox"; input.checked = entry[key]; input.dataset.field = key;
          input.addEventListener("change", () => {
            if (key === "preserve") {
              translation.disabled = input.checked;
              translation.placeholder = input.checked ? t("preserved") : t("translationPlaceholder");
            }
            editDraft(); clearRowError(row); filterRows();
          });
          wrap.append(input, node("span", "", label)); switches.append(wrap);
        }
        button("remove", () => { readDraft(); draft.entries.splice(index, 1); editDraft(); drawRows(); }, switches);
        const error = node("p", "glossary-row-error"); error.hidden = true; error.id = "glossary-error-" + index;
        for (const input of row.querySelectorAll('input[type="text"]')) {
          input.setAttribute("aria-describedby", error.id);
          input.addEventListener("input", () => { clearRowError(row); filterRows(); });
        }
        row.append(switches, error); rows.append(row);
      });
      add.disabled = !draft || draft.entries.length >= 500;
      filterRows();
    }
    function clearRowError(row) {
      row.dataset.invalid = "false";
      row.querySelector(".glossary-row-error").hidden = true;
      row.querySelectorAll("input").forEach((input) => input.removeAttribute("aria-invalid"));
    }
    function filterRows() {
      const needle = search.value.trim().toLowerCase();
      let visible = 0;
      for (const row of rows.children) {
        const values = [...row.querySelectorAll('input[type="text"]')].map((input) => input.value.toLowerCase());
        row.hidden = !!needle && !values.some((value) => value.includes(needle));
        if (!row.hidden) visible++;
      }
      rowCount.textContent = t("showing", visible, rows.children.length);
      noMatches.hidden = !needle || visible > 0;
    }
    function showProblems() {
      const problems = entryProblems(draft.entries);
      if (!problems.size) {
        if (!draft.name.trim()) { name.setAttribute("aria-invalid", "true"); name.focus(); }
        return;
      }
      search.value = ""; filterRows();
      for (const [index, code] of problems) {
        const row = rows.children[index]; if (!row) continue;
        row.dataset.invalid = "true";
        const error = row.querySelector(".glossary-row-error"); error.hidden = false; error.textContent = Glossy.errorMessage(code);
        row.querySelectorAll('input[type="text"]').forEach((input) => input.setAttribute("aria-invalid", "true"));
      }
      rows.children[problems.keys().next().value]?.querySelector("input")?.focus();
    }
    search.addEventListener("input", filterRows);
    name.addEventListener("input", () => name.removeAttribute("aria-invalid"));
    root.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault(); if (!busy && draft && dirty) saveButton.click();
      }
    });
    function drawDraft() {
      enabled.checked = !!draft?.enabled; enabled.disabled = !draft;
      editor.hidden = !draft; emptyHint.hidden = !!draft;
      if (!draft) return;
      name.value = draft.name; fillLanguage(source, draft.sourceLang, true); fillLanguage(target, draft.targetLang, false);
      name.removeAttribute("aria-invalid"); search.value = "";
      deleteArmed = false; remove.textContent = t("delete"); drawRows();
      saveButton.disabled = !dirty;
    }
    function draw() {
      trialOutput.textContent = "";
      picker.replaceChildren();
      for (const lib of config.libraries) lib.enabled ??= config.enabled && lib.id === config.activeId;
      if (!config.libraries.length) picker.add(new Option(t("none"), ""));
      config.libraries.forEach((lib) => picker.add(new Option((lib.enabled ? "✓ " : "") + lib.name, lib.id)));
      picker.value = config.activeId || config.libraries[0]?.id || ""; picker.disabled = !config.libraries.length;
      exportButton.disabled = !config.libraries.length;
      count.textContent = t("count", config.libraries.reduce((sum, lib) => sum + lib.entries.length, 0), config.libraries.length);
      draft = clone(config.libraries.find((lib) => lib.id === config.activeId) || config.libraries[0] || null);
      previewBox.hidden = !preview;
      if (preview) {
        confirmImport.disabled = preview.added.length === 0;
        previewText.textContent = t("previewHint", preview.added.length, preview.added.reduce((n, lib) => n + lib.entries.length, 0), preview.duplicates);
        previewNames.replaceChildren(...preview.added.map((lib) => { const li = node("li"); li.textContent = lib.name; return li; }));
      }
      drawDraft();
    }
    picker.addEventListener("change", async () => {
      if (!canLeave()) { picker.value = config.activeId; return; }
      await commit({ ...clone(config), activeId: picker.value }, "saved");
    });
    enabled.addEventListener("change", async () => {
      if (!draft || busy) return;
      draft.enabled = enabled.checked;
      if (dirty) { editDraft(); return; }
      const next = clone(config);
      next.activeId = draft.id;
      next.libraries.find(lib => lib.id === draft.id).enabled = draft.enabled;
      next.enabled = next.libraries.some(lib => lib.enabled);
      await commit(next, "saved");
      if (draft.enabled !== config.libraries.find(lib => lib.id === draft.id)?.enabled) draw();
    });
    file.addEventListener("change", async () => {
      const selected = file.files?.[0]; file.value = "";
      if (!selected || !canLeave()) return;
      await operate(async () => {
        if (selected.size > MAX_BYTES) throw new Error("glossary_invalid");
        const incoming = await Glossy.invoke("glossary_preview_import", { json: await selected.text() });
        preview = { ...merge(config, incoming), incoming }; draw();
      });
    });
    draw();
    return {
      sync(value) {
        const next = value || empty();
        if (JSON.stringify(next) === JSON.stringify(config)) return;
        config = clone(next);
        if (!dirty && !busy) { preview = null; draw(); }
      },
      relabel() {
        if (draft) readDraft();
        Glossy.i18n.apply(root);
        if (!config.libraries.length && picker.options[0]) picker.options[0].textContent = t("none");
        if (draft) { fillLanguage(source, draft.sourceLang, true); fillLanguage(target, draft.targetLang, false); }
        count.textContent = t("count", config.libraries.reduce((n, lib) => n + lib.entries.length, 0), config.libraries.length);
        filterRows();
      },
    };
  }
  const api = { validate, merge, mount, empty, entryProblems };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Glossy.glossary = api;
})(typeof window === "undefined" ? {} : window.Glossy);
