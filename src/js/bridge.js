/**
 * Bridge between the UI and the Rust backend.
 *
 * Inside Tauri `invoke`/`listen` talk to the native commands. When the page is
 * opened in a normal browser (no `window.__TAURI__`) every call is answered by
 * an in-memory mock so the UI can be worked on without a full build.
 */
(function () {
  const internals = window.__TAURI__ && window.__TAURI__.core ? window.__TAURI__.core : null;
  const eventsApi = window.__TAURI__ && window.__TAURI__.event ? window.__TAURI__.event : null;
  const live = !!(internals && typeof internals.invoke === "function");

  /** event name -> Set<handler>, used to dispatch in preview mode only. */
  const previewListeners = new Map();

  /**
   * The line a relay would send with a translation, when the page asked for one.
   *
   * Both lines come from a deployed server that knows the build it is answering,
   * and a browser tab is not that. `?notice` in the address puts one on screen
   * anyway — `?notice=update` the update line, any other value an announcement —
   * so the two cards can be looked at without a deployment.
   */
  const previewNotice = (function () {
    const wanted = new URLSearchParams(window.location.search).get("notice");
    if (!wanted) return null;
    if (wanted === "update") return { code: "update_available", minVersion: "9.9.9" };
    return {
      code: "announce",
      message: "明天上午 10 点到 11 点服务器维护，翻译可能暂时不可用，敬请谅解。",
    };
  })();

  /** What `ocr_model_status` answers in the preview: the engine and the six
   * languages, two of them already downloaded. */
  const ENGINE_INSTALLED = {
    installed: true,
    downloading: false,
    bytes: 33396436,
    total: 33396436,
    error: null,
    size: 22512229 + 10884207 + 9770667,
    coreSize: 22512229,
    folder: "C:\\Users\\you\\AppData\\Roaming\\com.glossy.app\\ocr",
    packs: [
      { id: "ch", installed: true, size: 10884207, downloading: false },
      { id: "ja", installed: true, size: 9770667, downloading: false },
      { id: "cht", installed: false, size: 11185979, downloading: false },
      { id: "latin", installed: false, size: 8978659, downloading: false },
      { id: "cyrillic", installed: false, size: 8972823, downloading: false },
      { id: "ko", installed: false, size: 24082260, downloading: false },
    ],
    target: null,
  };

  const MOCK_SETTINGS = {
    enabled: true,
    triggerOnDrag: true,
    triggerOnDoubleClick: true,
    targetLang: "zh-CN",
    service: "cloud-baidu",
    palette: "default",
    accent: "",
    restoreClipboard: true,
    showOriginal: true,
    minSelectionLen: 2,
    ignoredApps: [],
    theme: "system",
    fontScale: 100,
    popupWidth: 356,
    popupOpacity: 100,
    autoCloseSecs: 0,
    closeAfterCopy: false,
    unitsEnabled: true,
    wordSentence: true,
    sentencePairs: true,
    historyLimit: 50,
    compactPopup: false,
    disabledMotion: [],
    speechRate: 0,
    voiceEn: "",
    voiceZh: "",
    fallbackEnabled: true,
    fallbackOrder: ["google", "cloud-youdao"],
    hotkey: "Ctrl+Alt+C",
    hotkeySettings: "Ctrl+Alt+G",
    hotkeyOcr: "Ctrl+Alt+Q",
    hotkeyOcrCopy: "Ctrl+Alt+W",
    confirmKey: "Enter",
    ocrAutoTranslate: false,
    ocrPacks: ["ch", "ja"],
    developerMode: false,
    subtitleSourceLang: "ja",
    subtitleTargetLang: "zh-CN",
    subtitlePack: "ja",
    subtitleFontSize: 26,
    uiLang: "system",
  };

  /** The subtitle reading the preview pretends is running, if any. */
  let previewSubtitle = { running: false };

  /** What `offline_model_status` answers in the preview: the pack before it has
   * been downloaded, which is what a fresh install sees. */
  let previewOffline = {
    installed: false,
    downloading: false,
    bytes: 0,
    total: 0,
    error: null,
    size: 0,
    full: 256_012_691,
    folder: "C:\\Users\\you\\AppData\\Roaming\\com.glossy.translator\\translate",
    target: null,
    pairs: [
      { id: "zh-en", source: "zh-CN", target: "en", installed: false, size: 119_123_183, downloading: false },
      { id: "en-zh", source: "en", target: "zh-CN", installed: false, size: 119_122_796, downloading: false },
    ],
  };

  let settings = { ...MOCK_SETTINGS };

  /** The engine each service reports as the one that answered. */
  const API_PROVIDERS = [["deepl","DeepL","https://api-free.deepl.com/v2"],["microsoft","微软 Translator","https://api.cognitive.microsofttranslator.com"],["caiyun","彩云小译","https://api.interpreter.caiyunai.com/v1/translator"],["deepseek","DeepSeek","https://api.deepseek.com"],["qwen","千问 / Qwen","https://dashscope.aliyuncs.com/compatible-mode/v1"],["zhipu","智谱 / Zhipu","https://open.bigmodel.cn/api/paas/v4"],["moonshot","Moonshot / Kimi","https://api.moonshot.cn/v1"],["siliconflow","硅基流动 / SiliconFlow","https://api.siliconflow.cn/v1"]];
  const SERVICE_ENGINES = {
    "api-deepl": "api-deepl",
    "api-microsoft": "api-microsoft",
    "api-caiyun": "api-caiyun",
    "api-deepseek": "api-deepseek",
    "api-qwen": "api-qwen",
    "api-zhipu": "api-zhipu",
    "api-moonshot": "api-moonshot",
    "api-siliconflow": "api-siliconflow",
    "cloud-baidu": "baidu",
    "cloud-youdao": "youdao",
    "cloud-tencent": "tencent",
    "cloud-llm": "llm",
    "cloud-deepseek": "deepseek",
    "cloud-microsoft": "microsoft",
    "cloud-caiyun": "caiyun",
    "cloud-qwen": "qwen",
    "cloud-volc": "volc",
    "cloud-niutrans": "niutrans",
    google: "google",
    "api-baidu": "api-baidu",
    "api-openai": "api-openai",
    offline: "offline",
  };

  /** The service the stored settings name, the way the backend reads it. */
  function storedService() {
    const wanted = String(settings.service || "");
    return SERVICE_ENGINES[wanted] ? wanted : "cloud-baidu";
  }

  /**
   * Whether the preview's imaginary voice is still reading. The real backend
   * reports this itself; here the button would go quiet a frame after it lit up,
   * so a reading is held for as long as a short sentence would take.
   */
  let previewSpeaking = false;

  /** The timer that ends the preview's imaginary reading. */
  let previewSpeechTimer = 0;

  /** The words the preview pretends were kept in the wordbook, newest first. */
  let previewVocabulary = [];

  /** The log the preview pretends Glossy has been writing. */
  let previewLog = {
    path: "C:\\Users\\you\\AppData\\Roaming\\com.glossy.translator\\glossy.log",
    size: 26112,
    cap: 262144,
  };
  let previewWordId = 0;

  function previewKeeps(sourceText, targetLang) {
    return previewVocabulary.some(
      (entry) =>
        entry.result.sourceText === sourceText &&
        (!targetLang || entry.result.targetLang === targetLang)
    );
  }

  function previewToggle(result) {
    const index = previewVocabulary.findIndex(
      (entry) =>
        entry.result.sourceText === result.sourceText &&
        entry.result.targetLang === result.targetLang
    );
    const kept = index === -1;
    if (kept) {
      previewWordId += 1;
      previewVocabulary.unshift({ id: previewWordId, at: Math.floor(Date.now() / 1000), result });
    } else {
      previewVocabulary.splice(index, 1);
    }
    previewEmit("glossy://vocabulary", {});
    return kept;
  }

  function previewEmit(event, payload) {
    const set = previewListeners.get(event);
    if (!set) return;
    set.forEach((handler) => handler({ event, payload }));
  }

  function stripTags(value) {
    return String(value || "").replace(/<\/?[^>]+>/g, "");
  }

  /** A conversion of each kind, the way the backend sends them. */
  const MOCK_CONVERSIONS = [
    {
      category: "length",
      original: "12 ft",
      converted: "3.66 m",
      rate: "1 ft = 0.3048 m",
      stale: false,
    },
    {
      category: "currency",
      original: "$200",
      converted: "¥1,430.00",
      rate: "1 USD = 7.15 CNY",
      rateSource: "exchangerate-api.com",
      rateDate: "2026-02-05",
      stale: false,
    },
  ];

  /**
   * Whether the preview's offline pack has the direction a call asks for.
   *
   * The real channel is chosen by hand and answers with an error when the pack
   * for that direction was never downloaded, so the preview has to know which
   * of its two rows are on its imaginary disk before it can answer at all.
   */
  function offlinePairReady(input) {
    const asked = (value) => String(value || "").trim().toLowerCase();
    const source = asked(input && input.sourceLang);
    const target = asked(input && input.targetLang);
    return previewOffline.pairs.some((pair) => {
      if (source && asked(pair.source) !== source) return false;
      if (target && asked(pair.target) !== target) return false;
      return pair.installed;
    });
  }

  function mockTranslate(text, overrides) {
    const source = String(text || "").trim();
    const forced = overrides || {};
    const isWord = source.length <= 32 && source.split(/\s+/).length <= 4;
    const base = {
      sourceText: source,
      sourceLang: forced.sourceLang || (/[\u4e00-\u9fff]/.test(source) ? "zh-CN" : "en"),
      targetLang: forced.targetLang || settings.targetLang,
      provider: SERVICE_ENGINES[storedService()] || "google",
    };
    if (base.provider === "offline") {
      return { ...base, kind: isWord ? "word" : "sentence", translation: isWord ? "跑步" : "敏捷的棕色狐狸跳过了那只懒狗。" };
    }
    if (isWord) {
      return {
        ...base,
        kind: "word",
        translation: "跑步",
        phonetic: "ˈrəniNG",
        meanings: [
          { partOfSpeech: "noun", definitions: ["赛跑", "跑步"] },
          { partOfSpeech: "adverb", definitions: ["连续地", "不断地"] },
          { partOfSpeech: "adjective", definitions: ["跑动的", "流动的"] },
        ],
        example: "marathon " + source,
        synonyms: ["jogging", "sprinting", "dashing"],
        forms: [
          { tag: "plural", text: "runnings" },
          { tag: "thirdPerson", text: "runs" },
          { tag: "presentParticiple", text: "running" },
          { tag: "past", text: "ran" },
          { tag: "pastParticiple", text: "run" },
        ],
        context: settings.wordSentence === false
          ? null
          : {
              text: `${source} keeps the whole street awake at night.`,
              translation: `这个${source}整夜吵得整条街都睡不着。`,
            },
        conversions: [],
      };
    }
    const sentence = {
      ...base,
      kind: "sentence",
      translation: "敏捷的棕色狐狸跳过了那只懒狗。这句话包含了英文里所有字母，常被用来测试字体和键盘。",
      phonetic: null,
      meanings: [],
      example: null,
      // What the backend annotates on a sentence that mixes units and money.
      conversions: settings.unitsEnabled === false ? [] : MOCK_CONVERSIONS,
    };
    if (settings.sentencePairs !== false) {
      sentence.pairs = [
        { source: "The quick brown fox jumps over the lazy dog.", translation: "敏捷的棕色狐狸跳过了那只懒狗。" },
        { source: "Then it keeps on running.", translation: "然后它继续跑着。" },
      ];
    }
    if (previewWantsFallback()) {
      // The case the card exists for: the service that was asked for did not
      // answer, so the card names the one that did and the one that did not.
      sentence.provider = "youdao";
      sentence.fallbackFrom = "baidu";
      // The relay walked past the engine the app asked for and says why, which
      // is what the card reads to name the reason.
      if (/(^|[?&])fallbackwhy(=|&|$)/.test(window.location.search || "")) {
        sentence.fallbackCode = "upstream_limit";
      }
    }
    return sentence;
  }

  /** Whether the preview was asked to show a card answered by a fallback. */
  function previewWantsFallback() {
    return /(^|[?&])fallback(=|&|$)/.test(window.location.search || "");
  }

  async function mockInvoke(command, args) {
    const input = args || {};
    switch (command) {
      case "pro_credit": throw "credit.license";
      case "pro_workspace": return null;
      case "pro_status":
      case "pro_capabilities": return false;
      case "compare_services": return null;
      case "ai_services": return null;
      case "document_available": return false;
      case "open_document_download":
      case "document_baidu": throw "config";
      case "ai_translate": throw new Error("ai.unavailable");
      case "compare_cancel": return null;
      case "compare_keep": return false;
      case "compare_translate": throw new Error("compare.unavailable");
      case "app_profiles_list": return [];
      case "app_profiles_save": return null;
      case "app_profiles_pick": return null;
      case "pro_glossary_preview": throw new Error("desktop");
      case "pro_install":
      case "pro_remove": throw new Error("desktop");
      case "local_api_status":
        return { enabled:false,listening:false,service:"offline",address:"127.0.0.1:60828" };
      case "local_api_configure":
      case "local_api_copy_token":
        throw new Error("This interface requires the desktop app.");
      case "ocr_preview":
        return {session:1,image:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=="};
      case "ocr_ready":
        return null;
      case "get_settings":
        return { ...settings };
      case "save_settings":
        settings = { ...settings, ...(input.settings || {}) };
        previewEmit("glossy://settings", { ...settings });
        return { ...settings };
      case "glossary_preview_import": {
        const backup = JSON.parse(input.json);
        if (backup.format !== "glossy-terminology" || backup.version !== 1) throw "glossary_invalid";
        return backup.glossary;
      }
      case "glossary_export":
        return "C:\\Users\\you\\Documents\\glossy-terminology.json";
      case "export_settings":
        return "C:\\Users\\you\\Documents\\glossy-settings.json";
      case "import_settings":
        settings = { ...settings, ...(JSON.parse(input.json || "{}") || {}) };
        previewEmit("glossy://settings", { ...settings });
        return { ...settings };
      case "log_status":
        return { ...previewLog };
      case "log_open_folder":
        return null;
      case "log_copy":
        return null;
      case "log_export":
        return "C:\\Users\\you\\Documents\\glossy-log-1790000000.txt";
      case "log_clear":
        previewLog = { ...previewLog, size: 0 };
        return null;
      case "open_project":
        window.open(input.pro ? "https://afdian.com/item/c739b0a8035411f288c152540083324c" : input.sponsor ? "https://afdian.com/a/Glossy" : "https://github.com/SpencerZXWu/Glossy", "_blank", "noopener,noreferrer");
        return null;
      case "open_releases_page":
        return null;
      case "notice_close":
      case "notice_open":
        // The card in the corner is a window of its own; behind a browser tab
        // both of these are the same dismissal of nothing.
        return null;
      case "history_list":
        return [];
      case "vocabulary_export":
      case "vocabulary_import":
        return null;
      case "capture_start":
      case "capture_pause":
      case "capture_stop":
        return null;
      case "capture_poll":
        return {active:false,paused:false,remaining:0,reason:"idle",texts:[]};
      case "open_provider_platform": return null;
      case "reading_open":
      case "reading_pin":
        return null;
      case "reading_result":
        return null;
      case "vocabulary_list":
        return previewVocabulary.map((entry) => ({ ...entry }));
      case "vocabulary_toggle":
        return previewToggle(input.result || {});
      case "vocabulary_keeps":
        return previewKeeps(input.sourceText, input.targetLang);
      case "vocabulary_remove":
        previewVocabulary = previewVocabulary.filter((entry) => entry.id !== input.id);
        previewEmit("glossy://vocabulary", {});
        return null;
      case "vocabulary_clear":
        previewVocabulary = [];
        previewEmit("glossy://vocabulary", {});
        return null;
      case "vocabulary_reopen":
        return null;
      case "history_clear":
      case "history_remove":
      case "history_reopen":
        return null;
      case "update_capability":
        // A build without an update signing key, which is what every release is
        // until the key pair exists — and the reason the releases page is on the
        // Updates section at all.
        return false;
      case "app_version":
        // Preview the same element artwork as the desktop build.
        return "5.5.1";
      case "check_for_update":
        // The browser preview has no release feed to ask.
        return null;
      case "surface_info":
        // Nothing is drawn behind a browser tab.
        return { backdrop: false, ready: true };
      case "install_update":
        return null;
      case "translate_text":
        await new Promise((resolve) => setTimeout(resolve, 350));
        if (!String(input.text || "").trim()) throw new Error("nothing selected");
        // The offline channel is the one entry the app cannot quietly replace
        // with another: it is not in the fallback order, so a pack that was
        // never downloaded has to say so rather than answer with somebody
        // else's translation. The wording matches the backend's.
        if (storedService() === "offline" && !offlinePairReady(input)) {
          throw new Error(
            "The offline translation pack is not downloaded yet. It is on the Resources page of the settings window.",
          );
        }
        const answer = mockTranslate(input.text, input);
        // A line for the user comes back with the translation the relay answered
        // it with; `?notice` stands in for the deployment that would send one.
        if (previewNotice) answer.notice = previewNotice;
        return answer;
      case "notice_text":
        // What the card in the corner is showing, or empty for the start hint.
        return previewNotice && previewNotice.code === "announce" ? previewNotice.message : "";
      case "notice_announce":
        previewEmit("glossy://notice", {});
        return null;
      case "word_details":
        return {
          phonetic: "ˈrəniNG",
          meanings: [{ partOfSpeech: "noun", definitions: ["赛跑", "跑步"] }],
          example: "marathon " + String(input.text || "").trim(),
          synonyms: ["jogging", "sprinting"],
          forms: [
            { tag: "past", text: "ran" },
            { tag: "pastParticiple", text: "run" },
          ],
          context: settings.wordSentence === false
            ? null
            : {
                text: `${String(input.text || "").trim()} keeps the whole street awake at night.`,
                translation: "它整夜吵得整条街都睡不着。",
              },
        };
      case "speech_voices": return [];
      case "preview_voice":
      case "say":
        // The browser preview has no voice; the button is kept lit long enough
        // to be looked at, then the reading ends by itself.
        previewSpeaking = true;
        clearTimeout(previewSpeechTimer);
        previewSpeechTimer = setTimeout(() => {
          previewSpeaking = false;
        }, 2400);
        return true;
      case "stop_speaking":
        previewSpeaking = false;
        clearTimeout(previewSpeechTimer);
        return true;
      case "speaking":
        return previewSpeaking;
      case "current_service":
        return storedService();
      case "service_languages":
        // Stand-in for the backend's table: enough of a difference between the
        // two engines to see the language lists change with them.
        return [
          {
            id: "cloud-baidu",
            languages: ["en", "zh-CN", "zh-TW", "ja", "ko", "fr", "de", "es", "pt", "it", "ru", "ar"],
          },
          {
            id: "cloud-youdao",
            languages: ["en", "zh-CN", "zh-TW", "ja", "ko", "fr", "de", "es", "pt", "it", "ru", "ar", "nl", "pl", "tr"],
          },
          {
            id: "cloud-caiyun",
            languages: ["en", "zh-CN", "zh-TW", "ja", "ko"],
          },
          {
            id: "offline",
            languages: ["en", "zh-CN"],
          },
        ];
      case "set_target_lang":
        settings = { ...settings, targetLang: String(input.code || settings.targetLang) };
        previewEmit("glossy://settings", { ...settings });
        return { ...settings };
      case "set_service":
        if (!SERVICE_ENGINES[input.id]) throw new Error("unknown service");
        settings = { ...settings, service: input.id };
        previewEmit("glossy://settings", { ...settings });
        return { ...settings };
      case "capture_status":
        // One entry per slot the backend reports, built from the settings the
        // preview holds: a row whose combination the page has just recorded
        // must read back as active, the way it does in the app. A slot left out
        // makes the page say "no global hotkey" under a box that shows one.
        return {
          hooked: true,
          error: null,
          hotkeys: [
            { slot: "translate", spec: String(settings.hotkey || ""), error: null },
            { slot: "settings", spec: String(settings.hotkeySettings || ""), error: null },
            { slot: "ocrCopy", spec: String(settings.hotkeyOcrCopy || ""), error: null },
            { slot: "ocr", spec: String(settings.hotkeyOcr || ""), error: null },
          ],
        };
      case "running_apps":
        return [
          { name: "explorer.exe", title: "File Explorer" },
          { name: "chrome.exe", title: "Preview · Glossy" },
          { name: "Code.exe", title: "app.js - Glossy - Visual Studio Code" },
        ];
      case "pick_app":
        previewEmit("glossy://picked-app", { name: "chrome.exe" });
        return null;
      case "copy_text":
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(input.text || "").catch(() => {});
        }
        return true;
      case "unit_details": return {units:[], currencies:[], rates:null};
      case "restart_app": return true;
      case "read_clipboard":
        // The preview reads the browser clipboard; the app reads the Windows one.
        if (!navigator.clipboard || !navigator.clipboard.readText) return "";
        return await navigator.clipboard.readText().catch(() => "");
      case "ocr_start":
      case "ocr_copy_start":
      case "ocr_region":
      case "ocr_cancel":
      case "document_cancel":
        // Nothing is drawn behind a browser tab, so there is no screen to
        // capture; the region picker itself is still usable in the preview.
        return null;
      case "ocr_model_status":
        // The preview reads no picture, so the engine is reported as installed
        // rather than offering a download that would go nowhere.
        return ENGINE_INSTALLED;
      case "ocr_model_download": {
        // The shared files are already on the machine here, so the download is
        // the language alone: it is announced with the size of its own files,
        // which is the number its row counts.
        const wanted =
          ENGINE_INSTALLED.packs.find((entry) => entry.id === input.pack) ||
          ENGINE_INSTALLED.packs[0];
        const packs = ENGINE_INSTALLED.packs.map((entry) => ({
          ...entry,
          downloading: entry.id === wanted.id,
        }));
        const report = (bytes) =>
          previewEmit("glossy://ocr-model", {
            ...ENGINE_INSTALLED,
            packs,
            downloading: true,
            bytes,
            total: wanted.size,
            target: wanted.id,
          });
        report(0);
        report(Math.round(wanted.size / 3));
        return ENGINE_INSTALLED;
      }
      case "ocr_model_remove":
        return { ...ENGINE_INSTALLED, installed: false, size: 0, packs: [] };
      case "offline_model_status":
        // The preview has no models on its disk, so the pack is offered rather
        // than reported ready: the buttons are what the browser can show.
        return previewOffline;
      case "offline_model_download": {
        // One direction, or both when the page names none.
        const wanted = input.pack
          ? previewOffline.pairs.filter((pair) => pair.id === input.pack)
          : previewOffline.pairs;
        const span = wanted.reduce((total, pair) => total + pair.size, 0);
        previewEmit("glossy://offline-model", {
          ...previewOffline,
          downloading: true,
          bytes: Math.round(span / 3),
          total: span,
          target: wanted.length ? wanted[0].id : null,
          pairs: previewOffline.pairs.map((pair) => ({
            ...pair,
            downloading: wanted.some((entry) => entry.id === pair.id),
          })),
        });
        const done = wanted.map((pair) => pair.id);
        previewOffline = {
          ...previewOffline,
          installed: previewOffline.pairs.every(
            (pair) => pair.installed || done.indexOf(pair.id) !== -1
          ),
          size: previewOffline.size + span,
          pairs: previewOffline.pairs.map((pair) => ({
            ...pair,
            installed: pair.installed || done.indexOf(pair.id) !== -1,
          })),
        };
        return previewOffline;
      }
      case "offline_model_remove": {
        const gone = input.pack
          ? previewOffline.pairs.filter((pair) => pair.id === input.pack)
          : previewOffline.pairs;
        const freed = gone.reduce((total, pair) => total + pair.size, 0);
        const left = gone.map((pair) => pair.id);
        previewOffline = {
          ...previewOffline,
          installed: false,
          size: Math.max(0, previewOffline.size - freed),
          pairs: previewOffline.pairs.map((pair) => ({
            ...pair,
            installed: pair.installed && left.indexOf(pair.id) === -1,
          })),
        };
        return previewOffline;
      }
      case "dev_remaining": return 5;
      case "dev_session": throw "dev.closed";
      case "dev_stats": throw "dev.locked";
      case "subtitle_start":
        // The two rectangles are drawn behind a browser tab, so the preview
        // reports the reading as running rather than asking for them.
        previewSubtitle = { running: true };
        return null;
      case "subtitle_stop":
        previewSubtitle = { running: false };
        return null;
      case "subtitle_status":
        return { ...previewSubtitle };
      case "subtitle_edit_start":
      case "subtitle_edit_cancel":
      case "subtitle_edit_apply":
        // Moving the boxes means dragging them over a screen, and a browser tab
        // has none; the editor's own page is still usable in the preview.
        return null;
      case "document_open": {
        if (!/\.(txt|text|md|markdown)$/i.test(input.name)) throw "document.unreadable";
        const text = new TextDecoder().decode(Uint8Array.from(atob(input.data), c => c.charCodeAt(0)));
        return { name: input.name, chars: [...text].length, segments: text.split(/\r?\n/).filter(line => line.trim()).length, sample: text.slice(0, 600) };
      }
      case "document_pick_directory":
        // The preview has no system dialog to open, so it answers with a
        // folder the browser can show.
        return "C:\\Users\\you\\Desktop";
      case "replace_selection":
        // There is nothing to write into behind a browser tab, so the preview
        // only reports that the request arrived.
        return true;
      case "document_start":
      case "document_save": throw "document.provider54";
      case "popup_present":
      case "popup_resize":
        // The real backend reports the usable height of the monitor the popup
        // landed on; in the preview the single browser window is that monitor.
        return Number(window.screen && window.screen.availHeight) || null;
      case "popup_sync_anchor":
      case "popup_close":
      case "popup_set_pinned":
      case "popup_set_replace":
      case "set_window_surface":
      case "show_popup":
      case "open_settings":
        return null;
      default:
        return null;
    }
  }

  async function invoke(command, args) {
    if (live) return internals.invoke(command, args);
    return mockInvoke(command, args);
  }

  /**
   * Reads the persisted settings, retrying while the backend is still starting.
   *
   * The windows defined in `tauri.conf.json` begin loading before the Rust
   * `setup` hook has registered the application state, so the very first call
   * can arrive too early and be rejected with "state not managed".
   */
  async function readSettings(attempts = 25) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await invoke("get_settings");
      } catch (error) {
        if (attempt >= attempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  }

  /**
   * Subscribes to a backend event. Returns a promise of the unlisten function.
   */
  function listen(event, handler) {
    if (live && eventsApi) return eventsApi.listen(event, handler);
    if (!previewListeners.has(event)) previewListeners.set(event, new Set());
    previewListeners.get(event).add(handler);
    return Promise.resolve(() => previewListeners.get(event).delete(handler));
  }

  /**
   * Draws a line into the subtitle page in the preview.
   *
   * Nothing is read behind a browser tab and the line is the whole of that
   * page, so the preview puts one of its own up to work on the look of it.
   */
  function previewSubtitleLine() {
    if (live || !document.getElementById("line")) return;
    window.addEventListener("load", () => {
      setTimeout(() => {
        previewEmit("glossy://subtitle", {
          text: "This is what a translated subtitle line looks like in the box you picked, shrunk to fit it.",
          error: null,
        });
      }, 300);
    });
  }

  /**
   * Draws two boxes into the box editor in the preview.
   *
   * The editor is opened over a screen that the boxes are moved on, and a
   * browser tab has none: it is given a pair of boxes of its own instead.
   */
  function previewSubtitleBoxes() {
    if (live || !document.getElementById("area")) return;
    window.addEventListener("load", () => {
      setTimeout(() => {
        previewEmit("glossy://subtitle-edit", {
          area: { x: 180, y: 420, width: 520, height: 84 },
          place: { x: 220, y: 300, width: 440, height: 64 },
        });
      }, 300);
    });
  }

  const manualCloud = id => id.startsWith("cloud-") && !["cloud-baidu", "cloud-youdao"].includes(id);
  let cloudChoices = [];
  async function refreshCloudChoices() {
    try {
      const list = live ? await invoke("cloud_choices") : Object.keys(SERVICE_ENGINES).filter(manualCloud).map(id => SERVICE_ENGINES[id]);
      if (Array.isArray(list)) cloudChoices = list;
    } catch { /* Leave the last successful list intact while offline. */ }
  }
  function availableServices(settings) {
    const ready = {
      "api-baidu": settings.apiBaidu?.appId?.trim() && settings.apiBaidu.apiKey?.trim(),
      "api-openai": settings.apiOpenai?.model?.trim() && settings.apiOpenai.apiKey?.trim(),
    };
    for(const [id] of API_PROVIDERS){const api=settings.apiProfiles?.["api-"+id];ready["api-"+id]=api?.apiKey?.trim()&&(["deepl","microsoft","caiyun"].includes(id)||api?.model?.trim());}
    return Object.keys(SERVICE_ENGINES).filter(id => !id.startsWith("api-") || settings.apiEnabled?.[id]!==false).filter(id => manualCloud(id)
      ? cloudChoices.includes(SERVICE_ENGINES[id]) || settings.service === id
      : !(id in ready) || ready[id]);
  }
  window.Glossy = { API_PROVIDERS, live, invoke, listen, readSettings, stripTags, manualCloud, refreshCloudChoices, availableServices, SERVICE_ENGINES };
  window.Glossy.preview = !live;
  previewSubtitleLine();
  previewSubtitleBoxes();
})();
