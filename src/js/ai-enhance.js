(function (Glossy) {
  function mount(root, settings) {
    const t = (zh, en) => Glossy.i18n.language() === "zh" ? zh : en;
    const make = (tag, parent, cls = "") => {
      const element = document.createElement(tag);
      element.className = cls;
      parent.append(element);
      return element;
    };
    const button = (parent, handler) => {
      const element = make("button", parent, "ghost");
      element.type = "button";
      element.onclick = handler;
      return element;
    };
    function field(parent, id, tag) {
      const container = make("div", parent, "field");
      const label = make("label", container);
      const input = make(tag, container);
      label.htmlFor = input.id = id;
      return { label, input };
    }
    const title = make("h2", root);
    const hint = make("p", root, "hint");
    const controls = make("div", root, "compare-fields");
    const service = field(controls, "aiService", "select");
    const target = field(controls, "aiTarget", "select");
    const style = field(controls, "aiStyle", "select");
    const text = field(root, "aiText", "textarea");
    text.input.rows = 5;
    const context = field(root, "aiContext", "textarea");
    context.input.rows = 2;
    const opt = make("label", root, "check");
    const explain = make("input", opt);
    explain.type = "checkbox";
    const explainLabel = make("span", opt);
    const actions = make("div", root, "demo-actions");
    const submit = button(actions, run);
    submit.id = "aiRun";
    const stop = button(actions, cancel);
    const configure = button(actions, () => document.querySelector('[data-page="language"]')?.click());
    const credits = button(actions, () => Glossy.credit.open());
    const status = make("p", root, "hint");
    status.setAttribute("role", "status");
    const result = make("article", root, "compare-card ai-result");
    const resultTitle = make("h3", result);
    const provider = make("p", result, "hint");
    const translation = make("p", result, "compare-output");
    const explanation = make("section", result);
    const explanationHead = make("h3", explanation);
    const explanationText = make("p", explanation, "compare-output");
    const copy = button(result, async () => {
      try {
        if (!await Glossy.invoke("copy_text", { text: answer.translation })) throw Error();
        message = "copied";
      } catch { message = "copyError"; }
      draw();
    });

    let services = [], job = null, answer = null, message = "", error = "";
    let revision = 0;
    function fill(select, entries, preference) {
      const selected = select.value || preference;
      select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
      if (entries.some(([value]) => value === selected)) select.value = selected;
    }
    function relabel() {
      title.textContent = t("大模型翻译", "LLM translation");
      hint.textContent = t("百度大模型使用个人云端额度，请在 Glossy Pro 页激活。其他服务使用你的个人账号。", "Activate personal Baidu LLM credits in Glossy Pro. Other providers use your account.");
      service.label.textContent = t("翻译服务", "Translation service");
      target.label.textContent = t("目标语言", "Target language");
      style.label.textContent = t("译文风格", "Translation style");
      text.label.textContent = t("原文", "Source text");
      fill(service.input, services.length ? services.map(id => [id, id === "cloud-baidu" ? t("百度大模型翻译", "Baidu LLM") : Glossy.i18n.t("service." + id)]) : [["", t("暂无可用服务", "No available services")]], settings()?.service);
      fill(target.input, (Glossy.languageCodes || []).map(item => {
        const code = typeof item === "string" ? item : item.code;
        return [code, Glossy.i18n.languageName(code)];
      }), settings()?.targetLang || "zh-CN");
      fill(style.input, [
        ["natural", t("自然表达", "Natural")],
        ["literal", t("直译", "Literal")],
        ["formal", t("正式", "Formal")],
        ["conversational", t("口语", "Conversational")],
      ], "natural");
      draw();
    }
    function draw() {
      const count = [...text.input.value.trim()].length;
      const contextCount = [...context.input.value].length;
      const offline = settings()?.service === "offline";
      const ongoing = job !== null;
      const baidu = service.input.value === "cloud-baidu";
      credits.hidden = !baidu;
      credits.textContent = t("个人额度", "Cloud credits");
      const limit = baidu ? 400 : 600;
      context.label.textContent = t("上下文（选填，最多 " + limit + " 字）", "Context (optional, up to " + limit + " characters)");
      submit.textContent = t("开始翻译", "Translate");
      submit.disabled = ongoing || offline || !service.input.value || count < 1 || count > 1800 || contextCount > limit;
      stop.hidden = !ongoing; stop.disabled = job?.cancelled === true;
      stop.textContent = t("取消", "Cancel");
      configure.hidden = offline || services.length > 0;
      configure.textContent = t("配置 AI 服务", "Configure AI service");
      for (const field of [service.input, target.input, style.input, text.input, context.input, explain]) field.disabled = ongoing || (field === service.input && !services.length);
      if (baidu) { explain.checked = false; explain.disabled = true; }
      explainLabel.textContent = baidu ? t("百度大模型仅返回译文", "Baidu LLM returns translation only") : t("解释长句与翻译选择", "Explain the sentence and translation choices");
      status.textContent = ({
        pending: t("正在请求 AI 服务…", "Waiting for the AI service…"),
        cancelling: t("正在取消…", "Cancelling…"),
        cancelled: t("已取消。已发送的请求仍可能产生费用。", "Cancelled. The provider may still charge for a request already sent."),
        copied: t("译文已复制。", "Translation copied."),
        copyError: t("复制失败。", "Could not copy."),
        done: t("翻译完成。", "Translation complete."),
        error,
      })[message] || (offline ? t("当前使用全局离线翻译。", "Global offline translation is active.")
        : !services.length ? t("请先启用一个兼容的自备 AI 服务。", "Enable a compatible personal AI service first.")
        : t(`原文 ${count}/1800 · 上下文 ${contextCount}/${limit}`, `Source ${count}/1800 · Context ${contextCount}/${limit}`));
      result.hidden = !answer;
      resultTitle.textContent = t("增强译文", "Enhanced translation");
      provider.textContent = answer ? Glossy.i18n.t("service." + answer.service) : "";
      translation.textContent = answer?.translation || "";
      explanation.hidden = !answer?.explanation;
      explanationHead.textContent = t("句子解析", "Explanation");
      explanationText.textContent = answer?.explanation || "";
      copy.textContent = t("复制译文", "Copy translation");
    }
    function clearMessage() {
      if (!job) message = "";
      draw();
    }
    text.input.oninput = context.input.oninput = clearMessage;
    for (const input of [service.input, target.input, style.input, explain]) input.onchange = clearMessage;
    async function run() {
      if (submit.disabled) return;
      const request = { id: crypto.randomUUID(), service: service.input.value, targetLang: target.input.value,
        text: text.input.value.trim(), context: context.input.value.trim(), style: style.input.value, explain: explain.checked };
      const active = { id: request.id, cancelled: false };
      job = active; message = "pending"; draw();
      try {
        const output = await Glossy.invoke("ai_translate", { request });
        if (!active.cancelled) answer = { ...output, service: request.service };
        message = active.cancelled ? "cancelled" : "done";
      } catch (cause) {
        const code = String(cause).replace(/^Error: /, "");
        if (active.cancelled || code === "compare.cancelled") message = "cancelled";
        else {
          message = "error";
          const providerCode = /^ai\.baidu\.([0-9]{4,8})$/.exec(code)?.[1];
          error = Glossy.credit.explanation(code) || ({
            "ai.ledger": t("暂时无法核对共享额度，请稍后重试。", "The shared budget check failed. Try again later."),
            "ai.baiduNetwork": t("云端连接百度超时或失败，请稍后重试。", "The server could not reach Baidu. Try again later."),
            "ai.relay": t("云端翻译暂时不可用，请稍后重试。", "Cloud translation is unavailable. Try again later."),
            "ai.provider": t("百度服务暂时不可用，请稍后重试。", "Baidu is currently unavailable. Try again later."),
            "ai.quota": t("服务暂时没有可用预算，个人余额保留。", "Service budget exhausted. Your credits are preserved."),
            "ai.disabled": t("百度大模型服务暂未开放。", "Baidu LLM is currently unavailable."),
            "ai.input": t("请检查原文字数、上下文和目标语言。", "Check the text length, context and target language."),
            "ai.unavailable": t("当前服务不可用。请检查扩展、全局离线状态和服务配置。", "Check the Pro pack, global offline mode and service configuration."),
            "ai.invalidResponse": t("模型返回的内容无法使用。请重试或换一个模型。", "The model returned an unusable response. Retry or choose another model."),
            "compare.busy": t("翻译请求较多，请稍后重试。", "All request slots are busy. Try again shortly."),
          })[code] || (providerCode ? t("百度未能完成翻译，错误码 ", "Baidu translation failed with code ") + providerCode : Glossy.errorMessage(cause));
        }
      } finally { job = null; draw(); }
    }
    async function cancel() {
      if (!job || job.cancelled) return;
      const active = job;
      active.cancelled = true; message = "cancelling"; draw();
      try { await Glossy.invoke("compare_cancel", { id: active.id }); }
      catch { if (job === active) { active.cancelled = false; message = "pending"; draw(); } }
    }
    return {
      relabel,
      async refresh() {
        const ticket = ++revision;
        let next;
        try { next = await Glossy.invoke("ai_services"); } catch { next = null; }
        if (ticket === revision) { services = next || []; relabel(); }
      },
    };
  }
  Glossy.aiEnhance = { mount };
})(window.Glossy);

