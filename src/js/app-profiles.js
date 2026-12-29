(function (Glossy) {
  function mount(root, settings) {
    const t = (cn, en) => Glossy.i18n.language() === "zh" ? cn : en;
    const make = (tag, parent) => {
      const node = document.createElement(tag);
      parent.append(node);
      return node;
    };
    const button = parent => {
      const node = make("button", parent);
      node.type = "button";
      node.className = "ghost";
      return node;
    };
    const title = make("h2", root);
    const hint = make("p", root); hint.className = "hint";
    const actions = make("div", root); actions.className = "demo-actions";
    const running = make("select", actions);
    const refresh = button(actions);
    const add = button(actions);
    const savedApps = make("div", root); savedApps.className = "field";
    const picker = make("select", savedApps);
    const editor = make("div", root); editor.className = "glossary-meta";
    const field = id => {
      const wrap = make("div", editor); wrap.className = "field";
      const label = make("label", wrap);
      const select = make("select", wrap);
      select.id = id; label.htmlFor = id;
      return { label, select };
    };
    const service = field("appProfileService"), source = field("appProfileSource");
    const target = field("appProfileTarget"), library = field("appProfileLibrary");
    const path = make("p", root); path.className = "hint"; path.style.overflowWrap = "anywhere";
    const toggle = make("label", root); toggle.className = "unit-toggle";
    const selection = make("input", toggle); selection.type = "checkbox"; selection.className = "switch";
    const selectionLabel = make("span", toggle);
    const footer = make("div", root); footer.className = "demo-actions";
    const save = button(footer), remove = button(footer), reset = button(footer);
    const status = make("p", root); status.className = "hint"; status.setAttribute("role", "status");
    let available = false, profiles = [], draft = null, busy = false, dirty = false, message = "";

    function choices(field, value, options) {
      field.select.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
      if (value && !options.some(([id]) => id === value)) {
        field.select.add(new Option(value + " · " + t("不可用", "Unavailable"), value));
      }
      field.select.value = value || "";
    }
    function draw() {
      root.hidden = !available;
      title.textContent = t("应用专属配置", "App profiles");
      hint.textContent = t("为指定 Windows 应用设置语言、引擎和词库。仅影响该应用的划词、翻译快捷键和截图。全局离线优先。", "Choose languages, engine and library per Windows app. Applies to selection, the translate shortcut and screenshots. Global offline takes priority.");
      add.textContent = t("浏览文件…", "Browse…");
      refresh.textContent = t("刷新", "Refresh");
      running.setAttribute("aria-label", Glossy.i18n.t("ignored.running"));
      if (running.options.length) running.options[0].textContent = Glossy.i18n.t(running.options.length > 1 ? "ignored.running" : "ignored.none");
      picker.setAttribute("aria-label", t("选择应用配置", "Select app profile"));
      picker.replaceChildren(new Option(t("选择应用", "Select app"), ""), ...profiles.map(p => new Option(p.path.split(/[\\/]/).pop(), p.path)));
      if (draft && !profiles.some(p => p.path === draft.path)) {
        picker.add(new Option(draft.path.split(/[\\/]/).pop(), draft.path));
      }
      picker.value = draft?.path || "";
      service.label.textContent = t("翻译服务", "Translation service");
      source.label.textContent = t("源语言", "Source language");
      target.label.textContent = t("目标语言", "Target language");
      library.label.textContent = t("术语库", "Terminology library");
      selectionLabel.textContent = t("允许划词和双击触发", "Allow drag and double-click translation");
      save.textContent = t("保存配置", "Save profile");
      remove.textContent = t("移除配置", "Remove profile");
      reset.textContent = t("撤销修改", "Discard changes");
      const inherited = ["", t("跟随全局", "Use global setting")];
      const lang = (Glossy.languageCodes || []).map(item => {
        const code = typeof item === "string" ? item : item.code;
        return [code, Glossy.i18n.languageName(code)];
      });
      const current = settings() || {};
      choices(service, draft?.service, [inherited, ...Glossy.availableServices(current).map(id => [id, Glossy.i18n.t("service." + id)])]);
      choices(source, draft?.sourceLang, [inherited, ["auto", t("自动检测", "Auto detect")], ...lang]);
      choices(target, draft?.targetLang, [inherited, ...lang]);
      choices(library, draft?.library, [inherited, ["@off", t("停用术语库", "Disable terminology")], ...(current.glossary?.libraries || []).map(lib => [lib.id, lib.name + (lib.enabled === false ? t("（已停用）", " (off)") : "")])]);
      selection.checked = draft?.selection ?? true;
      path.textContent = draft?.path || "";
      editor.hidden = toggle.hidden = path.hidden = footer.hidden = !draft;
      save.disabled = busy || !dirty;
      reset.disabled = busy || !dirty;
      remove.disabled = busy || !profiles.some(p => p.path === draft?.path);
      running.disabled = refresh.disabled = add.disabled = picker.disabled = busy || dirty;
      editor.inert = toggle.inert = busy;
      status.textContent = busy ? t("正在处理…", "Working…") : ({
        saved: t("已保存配置。", "Profile saved."),
        removed: t("已恢复使用全局设置。", "The app now uses global settings."),
        invalid: t("请检查配置。最多支持 50 个不同的应用。", "Check the profile. Up to 50 different apps are supported."),
        failed: t("无法读取或保存配置，请重试。", "Could not read or save the profile. Try again."),
        dirty: t("有未保存的修改。", "Unsaved changes."),
      })[message] || "";
    }
    async function operate(action) {
      if (busy) return;
      busy = true; message = ""; draw();
      try { await action(); }
      catch (error) { message = String(error).includes("profiles.invalid") ? "invalid" : "failed"; }
      finally { busy = false; draw(); }
    }
    async function loadRunning() {
      const apps = await Glossy.invoke("running_apps");
      running.replaceChildren(new Option("", ""));
      for (const app of apps || []) {
        if (!app.path) continue;
        const option = new Option([app.name, app.title?.slice(0, 48)].filter(Boolean).join(" · "), app.path);
        option.title = app.path;
        running.add(option);
      }
    }
    function choose(path) {
      if (!path) return;
      const current = profiles.find(p => p.path.toLowerCase() === path.toLowerCase());
      draft = current ? { ...current } : { path, service: null, sourceLang: null, targetLang: null, library: null, selection: true };
      dirty = !current; message = dirty ? "dirty" : "";
    }
    refresh.onclick = () => operate(loadRunning);
    running.onchange = () => {
      choose(running.value);
      running.value = "";
      draw();
    };
    add.onclick = () => operate(async () => choose(await Glossy.invoke("app_profiles_pick")));
    picker.onchange = () => {
      const profile = profiles.find(p => p.path === picker.value);
      draft = profile ? { ...profile } : null;
      message = ""; draw();
    };
    for (const [field, key] of [[service, "service"], [source, "sourceLang"], [target, "targetLang"], [library, "library"]]) {
      field.select.onchange = () => { draft[key] = field.select.value || null; changed(); };
    }
    selection.onchange = () => { draft.selection = selection.checked; changed(); };
    function changed() { dirty = true; message = "dirty"; draw(); }
    reset.onclick = () => {
      const saved = profiles.find(p => p.path === draft.path);
      draft = saved ? { ...saved } : null;
      dirty = false; message = ""; draw();
    };
    save.onclick = () => operate(async () => {
      const next = profiles.filter(p => p.path !== draft.path).concat(draft);
      await Glossy.invoke("app_profiles_save", { profiles: next });
      profiles = next; dirty = false; message = "saved";
    });
    remove.onclick = () => operate(async () => {
      const next = profiles.filter(p => p.path !== draft.path);
      await Glossy.invoke("app_profiles_save", { profiles: next });
      profiles = next; draft = null; dirty = false; message = "removed";
    });
    return {
      refresh() { if (available && !dirty) return operate(loadRunning); },
      setAvailable(value) {
        if (available === value) return;
        available = value;
        if (!value) { draw(); return; }
        operate(async () => { profiles = await Glossy.invoke("app_profiles_list"); await loadRunning(); });
      },
      relabel: draw,
    };
  }
  Glossy.appProfiles = { mount };
})(window.Glossy);
