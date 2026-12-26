(function (Glossy) {
  const ALLOWED = ["offline", "api-openai", "api-deepseek", "api-qwen", "api-zhipu", "api-moonshot", "api-siliconflow"];
  function mount(root) {
    const t = key => Glossy.i18n.t("localApi." + key);
    const node = (tag, key) => {
      const el = document.createElement(tag);
      if (key) { el.dataset.i18n = "localApi." + key; el.textContent = t(key); }
      return el;
    };
    const head = node("div"); head.className = "panel-head"; head.append(node("h2", "title"));
    const label = node("label"), enabled = node("input"); label.className = "unit-toggle";
    enabled.type = "checkbox"; enabled.className = "switch"; label.append(enabled, node("span", "enable")); head.append(label);
    const controls = node("div"); controls.className = "editor-tools";
    const field = node("div"); field.className = "field demo-channel";
    const service = node("select"); service.id = "localApiService";
    const serviceLabel = node("label", "service"); serviceLabel.htmlFor = service.id; field.append(serviceLabel, service);
    const copy = node("button", "copy"), save = node("button", "save"); copy.type = save.type = "button";
    copy.className = save.className = "ghost"; controls.append(field, copy, save);
    const status = node("p"); status.className = "hint"; status.setAttribute("role", "status");
    const address = node("code"); address.textContent = "http://127.0.0.1:60828/translate";
    root.append(head, node("p", "hint"), address, controls, status);
    root.querySelector('[data-i18n="localApi.hint"]').className = "hint";
    let config = { enabled: false, service: "offline", listening: false }, settings = {}, dirty = false, busy = false;
    function drawServices() {
      const selected = dirty ? service.value : config.service;
      const offered = new Set(Glossy.availableServices(settings));
      service.replaceChildren();
      for (const id of ALLOWED) {
        if (id !== "offline" && !offered.has(id) && selected !== id) continue;
        const option = new Option(Glossy.i18n.t("service." + id), id);
        option.disabled = id !== "offline" && !offered.has(id); service.add(option);
      }
      service.value = selected || "offline";
    }
    function stateText() { status.textContent = t(config.listening ? "listening" : config.enabled ? "notListening" : "disabled"); }
    async function refresh() {
      config = await Glossy.invoke("local_api_status"); enabled.checked = config.enabled; dirty = false;
      drawServices(); stateText();
    }
    async function operate(action) {
      if (busy) return; busy = true; root.inert = true;
      try { await action(); } catch (error) { status.textContent = t(String(error).includes("60828") ? "portInUse" : "failed"); }
      finally { busy = false; root.inert = false; save.disabled = !dirty; }
    }
    save.disabled = true;
    enabled.addEventListener("change", () => { dirty = true; save.disabled = false; });
    service.addEventListener("change", () => { dirty = true; save.disabled = false; });
    save.addEventListener("click", () => operate(async () => {
      await Glossy.invoke("local_api_configure", { enabled: enabled.checked, service: service.value }); await refresh();
    }));
    copy.addEventListener("click", () => operate(async () => { await Glossy.invoke("local_api_copy_token"); status.textContent = t("copied"); }));
    drawServices(); operate(refresh);
    return {
      sync(next) { settings = next || {}; drawServices(); },
      relabel() { Glossy.i18n.apply(root); drawServices(); if (!dirty) stateText(); },
    };
  }
  Glossy.localApi = { mount };
})(window.Glossy);
