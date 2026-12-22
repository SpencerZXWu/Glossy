(function (Glossy) {
  "use strict";
  const LIMIT = 1800;
  const count = (text) => Array.from(text).length;

  function createModel() {
    let items = [], prepared = null, next = 1, editing = null;
    const history = [];
    const snapshot = () => ({ items: items.map((item) => ({ ...item })), prepared });
    const remember = () => {
      history.push(snapshot());
      if (history.length > 20) history.shift();
    };
    const changed = () => { prepared = null; editing = null; };
    const raw = () => items.map((item) => item.text).filter((text) => text.trim()).join("\n\n");
    return {
      get items() { return snapshot().items; },
      get canUndo() { return history.length > 0; },
      get text() { return prepared ?? raw(); },
      get characters() { return count(this.text); },
      get canSubmit() { return !!this.text.trim() && this.characters <= LIMIT; },
      add(value) {
        const text = String(value ?? "");
        if (!text.trim()) return false;
        remember(); changed(); items.push({ id: next++, text }); return true;
      },
      edit(id, text) {
        const item = items.find((item) => item.id === id);
        if (!item || item.text === text) return;
        if (editing !== id) remember();
        item.text = text; prepared = null; editing = id;
      },
      endEdit() { editing = null; },
      move(id, step) {
        const index = items.findIndex((item) => item.id === id), dest = index + step;
        if (index < 0 || dest < 0 || dest >= items.length || ![-1, 1].includes(step)) return false;
        remember(); changed();
        [items[index], items[dest]] = [items[dest], items[index]]; return true;
      },
      remove(id) {
        if (!items.some((item) => item.id === id)) return;
        remember(); changed(); items = items.filter((item) => item.id !== id);
      },
      clear() {
        if (!items.length && prepared === null) return;
        remember(); changed(); items = [];
      },
      prepare(text) {
        if (text === this.text) return;
        remember(); editing = null; prepared = text;
      },
      undo() {
        const last = history.pop();
        if (!last) return false;
        items = last.items; prepared = last.prepared; editing = null; return true;
      },
    };
  }

  function mount(target, { submit }) {
    const model = createModel();
    const t = (key, ...args) => Glossy.i18n.t("collection." + key, ...args);
    const node = (tag, cls, key) => {
      const item = document.createElement(tag);
      if (cls) item.className = cls;
      if (key) { item.textContent = t(key); item.setAttribute("data-i18n", "collection." + key); }
      return item;
    };
    const button = (key, action, parent) => {
      const b = node("button", "ghost", key); b.type = "button";
      b.addEventListener("click", action); parent.append(b); return b;
    };
    target.append(node("h2", "", "title"), node("p", "hint", "hint"));
    const draftLabel = node("label", "collection-draft", "draft");
    draftLabel.htmlFor = "collectionDraft";
    const draft = node("textarea", "demo-input"); draft.id = "collectionDraft"; draft.rows = 3;
    draft.placeholder = t("placeholder"); draft.setAttribute("data-i18n-placeholder", "collection.placeholder");
    target.append(draftLabel, draft);
    const addActions = node("div", "demo-actions");
    const message = node("p", "hint collection-message"); message.setAttribute("role", "status");
    const append = (value) => {
      if (!model.add(value)) { message.textContent = t("empty"); return false; }
      render(); message.textContent = t("added"); return true;
    };
    button("add", () => { if (append(draft.value)) draft.value = ""; }, addActions).id = "collectionAdd";
    const paste = button("paste", async () => {
      paste.disabled = true;
      try { append(await Glossy.invoke("read_clipboard")); }
      catch { message.textContent = t("pasteFailed"); }
      finally { paste.disabled = false; }
    }, addActions); paste.id = "collectionPaste";
    target.append(addActions, message);
    const list = node("ol", "collection-list"); target.append(list);
    const actions = node("div", "demo-actions");
    const undo = button("undo", () => { model.undo(); render(); message.textContent = t("undone"); }, actions); undo.id = "collectionUndo";
    const clear = button("clear", () => { model.clear(); render(); message.textContent = t("cleared"); }, actions); clear.id = "collectionClear";
    target.append(actions);
    const combinedLabel = node("label", "collection-draft", "preview"); combinedLabel.htmlFor = "collectionPreview";
    const preview = node("textarea", "demo-input"); preview.id = "collectionPreview"; preview.rows = 5; preview.readOnly = true;
    const summary = node("p", "hint"); summary.id = "collectionCount"; summary.setAttribute("role", "status");
    target.append(combinedLabel, preview, summary);
    Glossy.textCleanup.mount(target, { read: () => model.text, write: (value) => { model.prepare(value); update(); } });
    const finalActions = node("div", "demo-actions");
    const translate = button("translate", () => {
      if (draft.value.trim()) { message.textContent = t("unsaved"); draft.focus(); return; }
      if (model.canSubmit) submit(model.text);
    }, finalActions); translate.id = "collectionTranslate";
    target.append(finalActions, node("p", "hint", "privacy"));

    function update() {
      preview.value = model.text;
      summary.textContent = t(model.characters > LIMIT ? "tooLong" : "count", model.items.length, model.characters, LIMIT);
      summary.dataset.tone = model.characters > LIMIT ? "error" : "";
      translate.disabled = !model.canSubmit;
      undo.disabled = !model.canUndo; clear.disabled = !model.items.length;
    }
    function render() {
      list.replaceChildren();
      model.items.forEach((item, i, items) => {
        const row = node("li", "collection-item"); row.dataset.id = item.id;
        const heading = node("div", "collection-heading");
        heading.append(node("strong")); heading.firstChild.textContent = t("item", i + 1);
        const controls = node("div", "collection-controls");
        for (const [key, step, disabled] of [["up", -1, i === 0], ["down", 1, i === items.length - 1]]) {
          button(key, () => {
            model.move(item.id, step); render();
            list.querySelector(`[data-id="${item.id}"] textarea`)?.focus();
          }, controls).disabled = disabled;
        }
        button("remove", () => { model.remove(item.id); render(); undo.focus(); }, controls);
        heading.append(controls);
        const editor = node("textarea", "demo-input"); editor.value = item.text; editor.rows = 3;
        editor.setAttribute("aria-label", t("item", i + 1));
        editor.addEventListener("input", () => { model.edit(item.id, editor.value); update(); });
        editor.addEventListener("blur", () => model.endEdit());
        row.append(heading, editor); list.append(row);
      });
      update();
    }
    render();
    Glossy.captureSession.mount(target, { append: (text) => model.add(text), update: render });
    return { relabel: render };
  }
  Glossy.collection = { createModel, count, limit: LIMIT, mount };
})(window.Glossy = window.Glossy || {});
