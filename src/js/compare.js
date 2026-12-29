(function (Glossy) {
  function mount(root, settings) {
    const t = (zh, en) => Glossy.i18n.language() === "zh" ? zh : en;
    const make = (tag, parent, cls) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      parent.append(node);
      return node;
    };
    const button = (parent, click) => {
      const node = make("button", parent, "ghost");
      node.type = "button";
      node.onclick = click;
      return node;
    };
    const title = make("h2", root);
    const hint = make("p", root, "hint");
    const label = make("label", root, "field");
    label.htmlFor = "compareText";
    const input = make("textarea", root, "compare-input");
    input.id = label.htmlFor;
    input.rows = 4;
    const fields = make("div", root, "compare-fields");
    const language = id => {
      const field = make("div", fields, "field");
      const label = make("label", field);
      label.htmlFor = id;
      const select = make("select", field);
      select.id = id;
      return { label, select };
    };
    const source = language("compareSource");
    const swap = button(fields, () => {
      const from = source.select.value, to = target.select.value;
      source.select.value = to;
      target.select.value = from === "auto" ? (to === "en" ? "zh-CN" : "en") : from;
    });
    swap.id = "compareSwap";
    swap.append(document.querySelector("#documentSwap svg").cloneNode(true));
    const target = language("compareTarget");
    const legend = make("h3", root);
    const engines = make("div", root, "compare-engines");
    const actions = make("div", root, "demo-actions");
    const run = button(actions, submit);
    run.id = "compareRun";
    const status = make("p", root, "hint");
    status.setAttribute("role", "status");
    const results = make("div", root, "compare-results");

    let allowed = null, selected = new Set(), rows = [], batch = null;
    let sequence = 0;

    function labelFor(service) {
      return Glossy.i18n.t("service." + service);
    }
    function optionList() {
      const codes = (Glossy.languageCodes || []).map(item => typeof item === "string" ? item : item.code);
      return codes.map(code => new Option(Glossy.i18n.languageName(code), code));
    }
    function choices() {
      const existingSource = source.select.value;
      const existingTarget = target.select.value;
      source.select.replaceChildren(new Option(t("自动检测", "Auto detect"), "auto"), ...optionList());
      target.select.replaceChildren(...optionList());
      source.select.value = existingSource || "auto";
      target.select.value = existingTarget || settings()?.targetLang || "zh-CN";
      if (!target.select.value) target.select.value = "zh-CN";
    }
    function available() {
      if (settings()?.service === "offline") return (allowed || []).filter(id => id === "offline");
      const offered = Glossy.availableServices(settings() || {});
      return (allowed || []).filter(id => offered.includes(id));
    }
    function engineChoices() {
      const offered = available();
      selected = new Set([...selected].filter(service => offered.includes(service)));
      engines.replaceChildren();
      for (const id of offered) {
        const row = make("label", engines, "check");
        const check = make("input", row);
        check.type = "checkbox";
        check.checked = selected.has(id);
        check.onchange = () => {
          if (check.checked) selected.add(id);
          else selected.delete(id);
          drawControls();
        };
        make("span", row).textContent = labelFor(id);
      }
    }
    function drawControls() {
      const pending = rows.some(row => row.state === "running" || row.state === "cancelling");
      const count = [...input.value.trim()].length;
      const online = [...selected].filter(id => id !== "offline").length;
      run.disabled = !allowed || pending || count === 0 || count > 1800 || selected.size < 1 || selected.size > 3;
      run.textContent = t("开始翻译", "Translate");
      status.textContent = count > 1800
        ? t("每次最多翻译 1800 字。", "Enter up to 1,800 characters.")
        : t(`已选 ${selected.size} 家，最多 3 家。在线请求 ${online} 家，自备服务可能产生费用。`, `${selected.size} selected, up to 3. Online services selected: ${online}. Your provider accounts may be charged.`);
      for (const check of engines.querySelectorAll("input")) {
        check.disabled = pending || (selected.size >= 3 && !check.checked);
      }
    }
    function resultError(error) {
      const code = String(error).replace(/^Error: /, "");
      const messages = {
        "compare.serviceUnavailable": t("服务已关闭或配置发生变化。", "The service is disabled or its configuration changed."),
        "compare.language": t("这家服务不支持所选语言。", "This service does not support the selected languages."),
        "compare.timeout": t("请求超时，可单独重试。", "The request timed out. Retry this service."),
        "compare.empty": t("服务返回了空译文。", "The service returned an empty translation."),
        "compare.busy": t("当前并发已满，请稍后重试。", "All request slots are busy. Retry shortly."),
        "compare.unavailable": t("当前扩展不支持对比翻译。", "This pack does not support comparison."),
      };
      return messages[code] || Glossy.errorMessage(error);
    }
    function drawRows() {
      results.replaceChildren();
      for (const row of rows) {
        const card = make("article", results, "compare-card");
        make("h3", card).textContent = labelFor(row.service);
        const body = make("p", card, "compare-output");
        body.setAttribute("role", "status");
        body.textContent = row.result?.translation || {
          running: t("翻译中…", "Translating…"),
          cancelling: t("正在取消…", "Cancelling…"),
          cancelled: t("已取消", "Cancelled"),
          failed: row.error,
        }[row.state] || "";
        const tools = make("div", card, "demo-actions");
        const caption = make("p", card, "hint");
        if (row.state === "running" || row.state === "cancelling") {
          const stop = button(tools, () => cancel(row)); stop.textContent = t("取消", "Cancel");
          stop.disabled = row.state === "cancelling";
        } else if (row.result) {
          const copy = button(tools, async () => {
            try {
              if (!await Glossy.invoke("copy_text", { text: row.result.translation })) throw Error();
              caption.textContent = t("已复制", "Copied");
            } catch { caption.textContent = t("复制失败", "Could not copy"); }
          });
          copy.textContent = t("复制", "Copy");
          const keep = button(tools, async () => {
            keep.disabled = true;
            try {
              const stored = await Glossy.invoke("compare_keep", { result: row.result });
              caption.textContent = stored ? t("已加入生词本", "Saved to wordbook")
                : t("生词本中已有这段原文。", "This original is already in the wordbook.");
            } catch { caption.textContent = t("收藏失败", "Could not save"); }
            finally { keep.disabled = false; }
          });
          keep.textContent = t("收藏", "Save");
        } else {
          const retry = button(tools, () => send(row, true));
          retry.textContent = t("重试", "Retry");
          retry.disabled = !available().includes(row.service);
        }
      }
      drawControls();
    }
    async function send(row, retry) {
      if (row.state === "running" || row.state === "cancelling") return;
      const id = crypto.randomUUID();
      row.id = id;
      row.state = "running"; row.error = ""; row.result = null;
      drawRows();
      try {
        const result = await Glossy.invoke("compare_translate", { request: { ...batch, id, service: row.service, retry } });
        if (row.state === "cancelling") row.state = "cancelled";
        else { row.result = result; row.state = "done"; }
      } catch (error) {
        if (row.state === "cancelling" || String(error).includes("compare.cancelled")) row.state = "cancelled";
        else { row.state = "failed"; row.error = resultError(error); }
      } finally { drawRows(); }
    }
    async function cancel(row) {
      row.state = "cancelling";
      drawRows();
      try { await Glossy.invoke("compare_cancel", { id: row.id }); }
      catch {
        if (row.state === "cancelling") { row.state = "running"; drawRows(); }
      }
    }
    function submit() {
      if (run.disabled) return;
      batch = { text: input.value.trim(), sourceLang: source.select.value, targetLang: target.select.value };
      rows = [...selected].map(service => ({ service }));
      rows.forEach(row => send(row, false));
    }
    input.oninput = drawControls;
    function relabel() {
      title.textContent = t("多服务对比翻译", "Compare translations");
      hint.textContent = t("并排查看同一段原文的译文。可选内置服务、离线翻译和已启用的自备 API。对比时不使用备用服务或术语库。全局离线时仅可使用离线翻译。取消已发出的请求仍可能产生费用。", "Compare translations of the same text using built-in, offline or personal services. Global offline mode limits comparisons to offline translation. Fallback and terminology rules are disabled. A cancelled request may still be billed.");
      label.textContent = t("原文", "Source text");
      swap.title = Glossy.i18n.t("popup.swap");
      swap.setAttribute("aria-label", swap.title);
      source.label.textContent = t("源语言", "Source language");
      target.label.textContent = t("目标语言", "Target language");
      legend.textContent = t("选择翻译服务", "Choose services");
      choices(); engineChoices(); drawRows();
    }
    return {
      relabel,
      async refresh() {
        const ticket = ++sequence;
        let next = null;
        try {
          if (settings()?.service !== "offline") await Glossy.refreshCloudChoices();
          next = await Glossy.invoke("compare_services"); } catch { /* Pack unavailable. */ }
        if (ticket !== sequence) return allowed !== null;
        const first = allowed === null;
        allowed = next;
        next = available();
        if (first && next.length) {
          const preferred = settings()?.service;
          selected = new Set([next.includes(preferred) ? preferred : next[0]]);
        }
        relabel();
        return next !== null;
      },
    };
  }
  Glossy.compare = { mount };
})(window.Glossy);

