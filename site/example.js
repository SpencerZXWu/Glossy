// Replace native commands only. The popup layout, controls and result renderer
// come directly from the desktop app. No request is sent to a translation API.
(() => {
  // Let the parent draw the shadow beyond the edge of the iframe.
  document.documentElement.style.setProperty("--shadow", "0 0 0 1px var(--line)");
  const result = {
    sourceText: "serendipity", sourceLang: "en", targetLang: "zh-CN",
    provider: "baidu", kind: "word", translation: "意外的美好发现",
    phonetic: "ˌser.ənˈdɪp.ə.ti",
    meanings: [{ partOfSpeech: "noun", definitions: ["机缘巧合", "意外发现珍奇事物的能力"] }],
    example: "It was pure serendipity.",
  };
  const key = "glossy.example.serendipity";
  let kept = false;
  try { kept = localStorage.getItem(key) === "1"; } catch {}
  const send = (type, extra = {}) => parent.postMessage({ type, ...extra }, location.origin);
  const feedback = text => send("preview-message", { text });
  const listeners = new Map();
  function select() {
    listeners.get("glossy://selection")({ payload: { text: result.sourceText, immediate: true } });
  }

  window.Glossy = {
    live: true,
    SERVICE_ENGINES: { "cloud-baidu": "baidu" },
    listen(event, handler) { listeners.set(event, handler); },
    async readSettings() {
      return { uiLang: "zh", theme: "dark", accent: "#c3a1ff", targetLang: "zh-CN", service: "cloud-baidu" };
    },
    async invoke(command, args) {
      switch (command) {
        case "current_service": return "cloud-baidu";
        case "service_languages": return [{id: "cloud-baidu", languages: ["en", "zh-CN"]}];
        case "translate_text": return result;
        case "vocabulary_keeps": return kept;
        case "vocabulary_toggle":
          kept = !kept;
          try {
            if (kept) localStorage.setItem(key, "1");
            else localStorage.removeItem(key);
            feedback(kept ? "已收藏在此浏览器中" : "已取消收藏");
          } catch { feedback(kept ? "仅在当前页面收藏" : "已取消收藏"); }
          return kept;
        case "copy_text":
          try { await navigator.clipboard.writeText(args.text); }
          catch { feedback("请选中文字并手动复制"); }
          return;
        case "say": {
          if (!window.speechSynthesis) return feedback("浏览器不支持朗读");
          const voice = new SpeechSynthesisUtterance(args.text);
          voice.lang = args.language === "en" ? "en-US" : "zh-CN";
          voice.onerror = event => {
            if (!["canceled", "interrupted"].includes(event.error)) feedback("请检查浏览器的语音设置");
          };
          speechSynthesis.speak(voice);
          return;
        }
        case "speaking": return window.speechSynthesis?.speaking;
        case "stop_speaking": window.speechSynthesis?.cancel(); return;
        case "open_project": window.open("https://github.com/SpencerZXWu/Glossy", "_blank", "noopener"); return;
        case "replace_selection":
          send("preview-replace", { text: args.text });
          return true;
        case "popup_close": select(); return;
        case "popup_set_pinned": feedback(args.pinned ? "已固定示例卡片" : "已取消固定"); return;
        default: return null;
      }
    }
  };

  // Native settings, screenshots and network actions are only available in the app.
  document.addEventListener("click", event => {
    const target = event.target.closest("#settings, #shot, .service, #langSwap, .lang-select");
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.id === "shot" || target.id === "settings") {
      send(target.id === "shot" ? "preview-ocr" : "preview-guide");
    } else feedback("此处仅演示英译中，安装后可切换");
  }, true);
  window.addEventListener("message", event => {
    if (event.source === parent && event.origin === location.origin && event.data?.type === "preview-theme") {
      GlossyTheme.apply({ theme: event.data.dark ? "dark" : "light", accent: event.data.dark ? "#c3a1ff" : "#6538bc" });
    }
  });
  window.addEventListener("load", () => {
    new ResizeObserver(([entry]) => {
      send("preview-height", { height: Math.ceil(entry.contentRect.height) + 20 });
    }).observe(document.querySelector("#card"));
    for (const field of document.querySelectorAll("select")) {
      field.disabled = true;
      field.title = "示例仅展示英译中";
    }
    select();
    new MutationObserver(() => {
      const field = document.querySelector(".original[contenteditable]");
      if (field) {
        for (const attr of ["contenteditable", "role", "aria-label", "title"]) field.removeAttribute(attr);
      }
    }).observe(document.querySelector("#content"), {childList: true, subtree: true});
  });
})();
