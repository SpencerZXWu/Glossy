/**
 * Settings window: feature toggle, provider configuration and an in-app
 * playground that translates a text selection without the global hook.
 */
(function (Glossy) {
  const $ = (id) => document.getElementById(id);

  const motion = Glossy.createMotion(false);
  const effects = Array.from(document.querySelectorAll("[data-motion]"));
  const disabledMotion = () => effects.filter(box => !box.checked).map(box => box.dataset.motion);
  effects.forEach(box => box.addEventListener("change", () => {
    motion.apply(disabledMotion());
    scheduleSave();
  }));

  const els = {
    enabled: $("enabled"),
    triggerOnDrag: $("triggerOnDrag"),
    triggerOnDoubleClick: $("triggerOnDoubleClick"),
    ocrAutoTranslate: $("ocrAutoTranslate"),
    restoreClipboard: $("restoreClipboard"),
    showOriginal: $("showOriginal"),
    autostart: $("autostart"),
    minSelectionLen: $("minSelectionLen"),
    hotkey: $("hotkey"),
    hotkeyRecord: $("hotkeyRecord"),
    hotkeyClear: $("hotkeyClear"),
    hotkeyHint: $("hotkeyHint"),
    hotkeySettings: $("hotkeySettings"),
    hotkeySettingsRecord: $("hotkeySettingsRecord"),
    hotkeySettingsClear: $("hotkeySettingsClear"),
    hotkeySettingsHint: $("hotkeySettingsHint"),
    hotkeyOcrCopy: $("hotkeyOcrCopy"),
    hotkeyOcrCopyRecord: $("hotkeyOcrCopyRecord"),
    hotkeyOcrCopyClear: $("hotkeyOcrCopyClear"),
    hotkeyOcrCopyHint: $("hotkeyOcrCopyHint"),
    hotkeyOcr: $("hotkeyOcr"),
    hotkeyOcrRecord: $("hotkeyOcrRecord"),
    hotkeyOcrClear: $("hotkeyOcrClear"),
    hotkeyOcrHint: $("hotkeyOcrHint"),
    confirmKey: $("confirmKey"),
    confirmKeyRecord: $("confirmKeyRecord"),
    confirmKeyHint: $("confirmKeyHint"),
    ocrRun: $("ocrRun"),
    ocrEngineState: $("ocrEngineState"),
    ocrEngineProgress: $("ocrEngineProgress"),
    ocrEngineProgressBar: $("ocrEngineProgressBar"),
    ocrEngineDownload: $("ocrEngineDownload"),
    ocrEngineRemove: $("ocrEngineRemove"),
    ocrPackList: $("ocrPackList"),
    ocrPacksState: $("ocrPacksState"),
    offlineDownload: $("offlineDownload"),
    offlineRemove: $("offlineRemove"),
    offlineState: $("offlineState"),
    offlinePairList: $("offlinePairList"),
    offlineProgress: $("offlineProgress"),
    offlineProgressBar: $("offlineProgressBar"),
    subtitleSourceLang: $("subtitleSourceLang"),
    subtitleTargetLang: $("subtitleTargetLang"),
    subtitlePack: $("subtitlePack"),
    subtitleFontSize: $("subtitleFontSize"),
    subtitleRun: $("subtitleRun"),
    subtitleStop: $("subtitleStop"),
    subtitleAdjust: $("subtitleAdjust"),
    subtitleState: $("subtitleState"),
    devToggle: $("devToggle"),
    dataToken: $("dataToken"),
    dataRead: $("dataRead"),
    dataCopy: $("dataCopy"),
    dataState: $("dataState"),
    dataBody: $("dataBody"),
    dataWhen: $("dataWhen"),
    dataToday: $("dataToday"),
    dataWho: $("dataWho"),
    dataRate: $("dataRate"),
    dataInstallations: $("dataInstallations"),
    dataAddresses: $("dataAddresses"),
    dataReadings: $("dataReadings"),
    ignoredList: $("ignoredList"),
    ignoredRunning: $("ignoredRunning"),
    ignoredInput: $("ignoredInput"),
    ignoredAdd: $("ignoredAdd"),
    ignoredPick: $("ignoredPick"),
    ignoredHint: $("ignoredHint"),
    sourceLangsList: $("sourceLangsList"),
    sourceLangsAdd: $("sourceLangsAdd"),
    sourceLangsClear: $("sourceLangsClear"),
    sourceLangsHint: $("sourceLangsHint"),
    theme: $("theme"),
    fontScale: $("fontScale"),
    popupWidth: $("popupWidth"),
    popupOpacity: $("popupOpacity"),
    autoCloseSecs: $("autoCloseSecs"),
    closeAfterCopy: $("closeAfterCopy"),
    unitsEnabled: $("unitsEnabled"),
    wordSentence: $("wordSentence"),
    sentencePairs: $("sentencePairs"),
    compactPopup: $("compactPopup"),
    speechRate: $("speechRate"),
    fallbackEnabled: $("fallbackEnabled"),
    fallbackList: $("fallbackList"),
    targetLang: $("targetLang"),
    service: $("service"),
    apiBaiduAppId: $("apiBaiduAppId"),
    apiBaiduKey: $("apiBaiduKey"),
    apiChatEndpoint: $("apiChatEndpoint"),
    apiChatKey: $("apiChatKey"),
    apiChatModel: $("apiChatModel"),
    apiChatParams: $("apiChatParams"),
    confirm: $("confirm"),
    confirmTitle: $("confirmTitle"),
    confirmBody: $("confirmBody"),
    confirmOk: $("confirmOk"),
    confirmCancel: $("confirmCancel"),
    uiLang: $("uiLang"),
    paletteList: $("paletteList"),
    accentList: $("accentList"),
    accentHint: $("accentHint"),
    status: $("status"),
    statusText: $("statusText"),
    guide: $("guide"),
    guideClose: $("guideClose"),
    guidePlay: $("guidePlay"),
    guideBack: $("guideBack"),
    guideNext: $("guideNext"),
    guideStep: $("guideStep"),
    guideAgain: $("guideAgain"),
    guideReadKey: $("guideReadKey"),
    demoText: $("demoText"),
    demoHint: $("demoHint"),
    demoRun: $("demoRun"),
    demoClear: $("demoClear"),
    demoService: $("demoService"),
    demoUnits: $("demoUnits"),
    demoCard: $("demoCard"),
    demoHeadword: $("demoHeadword"),
    demoStar: $("demoStar"),
    demoShot: $("demoShot"),
    demoOpen: $("demoOpen"),
    demoLangbar: $("demoLangbar"),
    demoFrom: $("demoFrom"),
    demoTo: $("demoTo"),
    demoSwap: $("demoSwap"),
    demoPopup: $("demoPopup"),
    demoResult: $("demoResult"),
    selectionHint: $("selectionHint"),
    historyLimit: $("historyLimit"),
    historySearch: $("historySearch"),
    historyList: $("historyList"),
    historyClear: $("historyClear"),
    historyCount: $("historyCount"),
    vocabularySearch: $("vocabularySearch"),
    vocabularyList: $("vocabularyList"),
    vocabularyClear: $("vocabularyClear"),
    vocabularyCount: $("vocabularyCount"),
    vocabularyHide: $("vocabularyHide"),
    settingsExport: $("settingsExport"),
    settingsImport: $("settingsImport"),
    settingsFile: $("settingsFile"),
    logPath: $("logPath"),
    logSize: $("logSize"),
    logOpen: $("logOpen"),
    logExport: $("logExport"),
    logCopy: $("logCopy"),
    logClear: $("logClear"),
    documentFile: $("documentFile"),
    documentDrop: $("documentDrop"),
    documentPick: $("documentPick"),
    documentLangbar: $("documentLangbar"),
    documentFrom: $("documentFrom"),
    documentTo: $("documentTo"),
    documentSwap: $("documentSwap"),
    documentState: $("documentState"),
    checkUpdates: $("checkUpdates"),
    updateCheck: $("updateCheck"),
    updateInstall: $("updateInstall"),
    updateStatus: $("updateStatus"),
    updateUnavailable: $("updateUnavailable"),
    updatePage: $("updatePage"),
    appVersion: $("appVersion"),
    toast: $("toast"),
  };

  const LANGUAGES = Glossy.languageCodes;

  /** The sidebar entries, in the order the sidebar lists them. */
  const NAV_ITEMS = Array.from(document.querySelectorAll(".nav-item[data-page]"));
  const PAGES = Array.from(document.querySelectorAll("main .page"));
  /** Which page the window was left on, so it reopens where it was. */
  const PAGE_KEY = "glossy.page";

  /** The lists that are drawn again rather than updated in place. */
  const REDRAWN_LISTS = ["#ocrPackList", "#fallbackList", "#historyList", "#vocabularyList"];

  /** The attributes a control or a row can be found again by after a redraw. */
  const IDENTIFYING = ["pack", "act", "id", "direction", "service"];

  /**
   * A selector for the element that stands in for `element` after a redraw.
   *
   * These pages are built from lists that are thrown away and written again, so
   * what had the keyboard after a save is gone and has to be found by what it
   * says about itself. Only an id or one of the attributes above can name it
   * well enough to be worth trying; the list it sits in comes first, because two
   * lists number their own entries the same way.
   */
  function describe(element) {
    const tag = element && element.tagName ? element.tagName.toLowerCase() : "";
    if (!tag || !element.id && !IDENTIFYING.some((name) => element.dataset && element.dataset[name])) {
      return "";
    }
    const parts = [tag];
    if (element.id) parts.push(`#${element.id}`);
    for (const name of IDENTIFYING) {
      const value = element.dataset ? element.dataset[name] : null;
      if (value) parts.push(`[data-${name}="${value}"]`);
    }
    const classes = String(element.className || "").trim().split(/\s+/).filter(Boolean);
    if (classes.length) parts.push("." + classes.join("."));
    const list = element.closest ? element.closest(REDRAWN_LISTS.join(", ")) : null;
    return (list && list.id ? `#${list.id} ` : "") + parts.join("");
  }

  /**
   * Puts the keyboard back after the page around it was drawn again.
   *
   * The row stands in when the control itself is gone — the button that opened
   * an answer, say, is what the redraw was about — so the reader stays where
   * they were instead of at the top of the document.
   */
  function restoreFocus(selector, row) {
    let again = document.querySelector(selector) || (row ? document.querySelector(row) : null);
    // A control that what it did has disabled — the arrow that pushed a row to
    // the end of the list — cannot take the keyboard back, so the row it belongs
    // to finds it somewhere else to sit.
    if (again && again.disabled && row) {
      const line = document.querySelector(row);
      again = (line && line.querySelector("button:not([disabled])")) || line || again;
    }
    if (again && typeof again.focus === "function") again.focus();
  }

  /**
   * Runs a draw that writes its elements from scratch, keeping the keyboard.
   *
   * Every list on these pages is rebuilt rather than updated in place, so a
   * control that has the focus is thrown away with the rest of its list — by a
   * save, by a download's progress, or by the window taking the focus back. The
   * decision of where the focus goes then belongs here rather than in each
   * caller, and a draw inside another draw is harmless: the inner one has
   * already put the focus back, so the outer one finds nothing to do.
   */
  function redrawing(draw) {
    const had = document.activeElement;
    const focused = had && had !== document.body ? describe(had) : "";
    const row = focused && had.closest ? describe(had.closest("li")) : "";
    draw();
    // The engine that drops a focused element reports it as detached until the
    // next task, so "the focus is gone" is the honest test rather than "the
    // document has it on its body".
    const now = document.activeElement;
    const lost = !now || now === document.body || !document.contains(now);
    if (focused && lost) restoreFocus(focused, row);
  }

  /** What the shared half of the engine is called in the progress it reports. */
  const CORE_TARGET = "core";

  const POPUP_SIZES = [300, 356, 400, 460, 520];
  const FONT_SCALES = [90, 100, 115, 130, 150];
  const AUTO_CLOSE = [0, 3, 5, 10, 20, 30];
  const OPACITIES = [50, 60, 70, 80, 90, 95, 100];
  const SPEECH_RATES = [-4, 0, 4, 8];
  const HISTORY_LIMITS = [0, 20, 50, 100, 200, 500];

  /** Source value that lets the provider detect the language itself. */
  const AUTO = "auto";

  let settings = null;
  const appProfiles = Glossy.appProfiles.mount($("appProfilesPanel"), () => settings);
  const comparePanel = Glossy.compare.mount($("comparePanel"), () => settings);
  const aiEnhance = Glossy.aiEnhance.mount($("aiEnhancePanel"), () => settings);
  const proPanel = Glossy.pro.mount({ overview: $("proPanel"), editor: $("glossaryPanel"), management: $("proManagement"), group: $("proGroup"), workspace: $("proWorkspace"), glossary: () => settings?.glossary, navigate: showPage, profilesNav: $("proProfilesNav"), setProfiles: appProfiles.setAvailable });
  const localApiPanel = Glossy.localApi.mount($("localApiPanel"));
  let saveTimer = 0;
  /** True while a change was made but not written to the settings file yet. */
  let pending = false;
  /**
   * Whether the engine and the target language were picked on this screen.
   *
   * The card picks both as well - it switches its own engine and its own
   * language - so a copy written back from a window that was not on screen
   * while that happened would undo the choice. Only a pick that was actually
   * made here is written back; see `collect`.
   */
  let pickedService = false;
  let pickedTarget = false;
  let toastTimer = 0;
  /** Programs that never trigger a translation, as shown by the chip list. */
  let ignored = [];
  /** Source languages that still trigger a translation; empty means all. */
  let sourceLangs = [];
  /** Services asked, in order, after the chosen one failed. */
  let fallbackOrder = [];
  /** Number of running programs in the dropdown; -1 while it is being read. */
  let runningApps = -1;
  let lastStatus = null;
  /** Languages the on-machine recogniser reads with, and the last state seen. */
  let ocrPacks = ["ch"];
  let ocrStatus = null;
  /** The last state of the offline translation pack, drawn again when the
      interface language changes: its rows are translated text. */
  let offlineStatus = null;
  /** Whether the pages that are still being built are on show. */
  let developerMode = false;
  /** The last server report that was read, or nothing before the first one. */
  let devReport = null;

  /**
   * The combination that translates text the reader typed, as the settings hold
   * it.
   *
   * Held rather than read from the box each time: the box is emptied while a
   * recording is running, and `Translate text` below answers to whatever the
   * setting says at that moment.
   */
  let confirmKey = Glossy.keycombo.spec("");

  /**
   * One row per global accelerator. `name` is the slot the backend reports,
   * `key` the settings key holding the combination.
   */
  const HOTKEYS = [
    {
      name: "translate",
      key: "hotkey",
      active: "hotkey.active",
      input: els.hotkey,
      record: els.hotkeyRecord,
      clear: els.hotkeyClear,
      hint: els.hotkeyHint,
      saved: "",
      recording: false,
    },
    {
      name: "settings",
      key: "hotkeySettings",
      active: "hotkey.active.settings",
      input: els.hotkeySettings,
      record: els.hotkeySettingsRecord,
      clear: els.hotkeySettingsClear,
      hint: els.hotkeySettingsHint,
      saved: "",
      recording: false,
    },
    {
      name: "ocrCopy", key: "hotkeyOcrCopy", active: "hotkey.active.ocrCopy",
      input: els.hotkeyOcrCopy, record: els.hotkeyOcrCopyRecord, clear: els.hotkeyOcrCopyClear, hint: els.hotkeyOcrCopyHint, saved: "", recording: false,
    },
    {
      name: "ocr",
      key: "hotkeyOcr",
      active: "hotkey.active.ocr",
      input: els.hotkeyOcr,
      record: els.hotkeyOcrRecord,
      clear: els.hotkeyOcrClear,
      hint: els.hotkeyOcrHint,
      saved: "",
      recording: false,
    },
    {
      // Not a global accelerator: this one is the box the reader types in, and
      // it is the same combination in the floating card. It is recorded the same
      // way so it cannot be misspelled, but there is nothing to register it
      // with and nothing to clear it to — a combination without a modifier is
      // refused, because both boxes are multi-line. It sits in the Shortcuts
      // panel, which the sidebar reaches through **General**.
      name: "confirm",
      key: "confirmKey",
      local: true,
      input: els.confirmKey,
      record: els.confirmKeyRecord,
      hint: els.confirmKeyHint,
      saved: "",
      recording: false,
    },
  ];

  /** Text the translation card shows; reused when only the languages change. */
  let demoValue = "";
  let demoOffline = false;
  let demoResult = null;
  /** Pair of the card. `source: AUTO` asks the provider to detect the
      language and `target: null` follows the configured target. */
  let demoPair = { source: AUTO, target: null };
  let demoDetected = "";
  let demoTicket = 0;
  /** Sample text the card box is filled with until the user types something. */
  /** The words and sentences the user kept, newest first. */
  let vocabulary = [];
  let collectionPanel = null;
  let glossaryPanel = null;
  /** Kept entries whose translation the self-test has already given away. */
  const revealedWords = new Set();
  /** `"mica"` once the backend reports a backdrop behind the window. */
  let backdrop = "none";

  const COPY_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
  const REMOVE_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12"/></svg>';
  /** The star that keeps a translation, filled in by `.history-button` while it
      is on. */
  const STAR_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.4l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z"/></svg>';

  /**
   * The palettes the picker offers, in the order it shows them.
   *
   * The first entry is the WinUI palette the app has always used, and it is a
   * block in `tokens.css` like the others so that every card previews the same
   * way. `tests/tokens.test.js` reads this list and fails when it and the
   * stylesheet disagree, in either direction.
   */
  const PALETTES = ["default", "sepia", "nord", "solarized", "dracula", "amoled"];

  /** The accent colours the row offers, each naming a token in `tokens.css`. */
  const ACCENTS = ["blue", "teal", "green", "amber", "coral", "violet", "pink", "slate"];

  /**
   * Applies the chosen colour scheme. "system" is resolved against the OS
   * setting by js/theme.js, which is the only place that touches `data-theme`.
   */
  function applyTheme(theme) {
    const next = themeOr(theme);
    GlossyTheme.apply({
      theme: next,
      palette: paletteOr(settings && settings.palette),
      accent: accentOr(settings && settings.accent),
      backdrop,
    });
    // Windows draws the title bar itself, so it needs telling separately - and
    // a palette has a window colour of its own, which also decides whether the
    // window keeps the system backdrop at all.
    if (Glossy.live) {
      Glossy.invoke("set_window_theme", { label: "main", theme: next }).catch((error) => {
        console.warn("Glossy could not restyle its title bar:", error);
      });
      Glossy.invoke("set_window_surface", {
        label: "main",
        colour: surfaceColour(),
      }).catch((error) => {
        console.warn("Glossy could not colour its window frame:", error);
      });
    }
  }

  /** The palette the file names, or the WinUI one it fell back to. */
  function paletteOr(palette) {
    return PALETTES.indexOf(palette) === -1 ? "default" : palette;
  }

  /** The accent the file names, or nothing at all for "let the palette decide". */
  function accentOr(accent) {
    return /^#[0-9a-f]{6}$/i.test(String(accent || "")) ? String(accent).toLowerCase() : "";
  }

  /**
   * The window colour the page is painting, for the title bar and the frame.
   *
   * Read out of the document rather than kept in a second table here: the
   * palette is defined in `tokens.css`, and the default one is the one case
   * where Windows should keep drawing its own frame and its own backdrop.
   */
  function surfaceColour() {
    if (paletteOr(settings && settings.palette) === "default") return null;
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue("--g-surface-window")
      .trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value : null;
  }

  function themeOr(theme) {
    return theme === "light" || theme === "dark" ? theme : "system";
  }

  /** A colour the stylesheet states, read back out of the document. */
  function tokenColour(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  /**
   * Draws the palette cards.
   *
   * Each card carries the palette's own tokens on its two halves, so what it
   * shows is what choosing it does, and a palette cannot drift from its preview:
   * the light half states `data-theme="light"` and the dark one `"dark"` rather
   * than inheriting the window's, because both halves are worth seeing whichever
   * mode the window happens to be in.
   */
  function renderPalettes() {
    const list = els.paletteList;
    if (!list) return;
    const chosen = paletteOr(settings && settings.palette);
    list.textContent = "";

    for (const id of PALETTES) {
      const card = document.createElement("label");
      card.className = "palette-card";
      card.dataset.paletteId = id;
      card.dataset.selected = String(id === chosen);

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "palette";
      input.value = id;
      input.checked = id === chosen;
      input.addEventListener("change", () => {
        if (input.checked) choosePalette(id);
      });

      const preview = document.createElement("span");
      preview.className = "palette-card__preview";
      for (const mode of ["light", "dark"]) {
        const page = document.createElement("span");
        page.className = "swatch-page";
        page.dataset.palette = id;
        page.dataset.theme = mode;
        page.setAttribute("aria-hidden", "true");
        const line = document.createElement("span");
        line.className = "swatch-page__line";
        const soft = document.createElement("span");
        soft.className = "swatch-page__line swatch-page__line--soft";
        const dot = document.createElement("span");
        dot.className = "swatch-page__dot";
        page.append(line, soft, dot);
        preview.appendChild(page);
      }

      const name = document.createElement("span");
      name.className = "palette-card__name";
      name.textContent = Glossy.i18n.t(`palette.${id}`);

      const use = document.createElement("span");
      use.className = "palette-card__use";
      use.textContent = Glossy.i18n.t(`palette.${id}.use`);

      card.append(input, preview, name, use);
      list.appendChild(card);
    }
  }

  /**
   * Draws the accent row: hand the choice back to the palette, or name eight
   * colours, with the system's own picker after them for anything else.
   */
  function renderAccents() {
    const list = els.accentList;
    if (!list) return;
    const chosen = accentOr(settings && settings.accent);
    list.textContent = "";

    const options = [{ id: "follow", colour: "" }].concat(
      ACCENTS.map((id) => ({ id, colour: tokenColour(`--g-accent-${id}`) })),
    );

    for (const option of options) {
      const label = document.createElement("label");
      label.className = "accent-option";

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "accent";
      input.value = option.id;
      input.className = "visually-hidden";
      input.setAttribute("aria-label", Glossy.i18n.t(`accent.${option.id}`));
      input.checked =
        option.id === "follow" ? !chosen : Boolean(chosen) && chosen === option.colour;
      input.addEventListener("change", () => {
        if (input.checked) chooseAccent(option.colour);
      });

      const dot = document.createElement("span");
      dot.className = "accent-dot";
      dot.dataset.choice = option.id;
      if (option.id === "follow") dot.dataset.follow = "true";
      dot.dataset.selected = String(input.checked);
      dot.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.textContent = Glossy.i18n.t("accent." + option.id);
      label.append(input, dot, name);
      list.appendChild(label);
    }

    // The picker of the system is one more swatch: it belongs to the row, so it
    // carries the same selected ring when the colour in it is the one in force.
    const custom = $("accentCustom");
    const isCustom =
      Boolean(chosen) && ACCENTS.every((id) => tokenColour(`--g-accent-${id}`) !== chosen);
    if (custom) {
      if (isCustom) custom.value = chosen;
      $("accentCustomLabel").dataset.selected = String(isCustom);
    }

    if (els.accentHint) {
      // Three states, and the line says which: the palette decides, one of the
      // eight is in force (named), or a colour from the system's picker is.
      const preset = ACCENTS.find((id) => tokenColour(`--g-accent-${id}`) === chosen);
      els.accentHint.textContent = !chosen
        ? Glossy.i18n.t("accent.followHint")
        : Glossy.i18n
            .t("accent.chosenHint")
            .replace("{0}", preset ? Glossy.i18n.t(`accent.${preset}`) : chosen);
    }
  }

  /** Takes a palette; it repaints both windows, so it is saved like a setting. */
  function choosePalette(id) {
    const next = paletteOr(id);
    if (paletteOr(settings && settings.palette) === next) return;
    settings = { ...settings, palette: next };
    applyTheme(els.theme.value);
    renderPalettes();
    scheduleSave();
  }

  /** Takes an accent colour, or nothing at all for "let the palette decide". */
  function chooseAccent(colour) {
    const next = accentOr(colour);
    if (accentOr(settings && settings.accent) === next) return;
    settings = { ...settings, accent: next };
    applyTheme(els.theme.value);
    renderAccents();
    scheduleSave();
  }

  /**
   * Asks the backend whether a blurred backdrop sits behind the window and
   * remembers the answer for `applyTheme`.
   *
   * The window starts loading before the Rust `setup` hook has laid the effect
   * behind it, so the first answer only says "not decided yet"; the backend is
   * polled until it has an answer, which is normally within one attempt.
   */
  async function resolveBackdrop() {
    if (!Glossy.live) return;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      let info = null;
      try {
        info = await Glossy.invoke("surface_info");
      } catch (error) {
        info = null;
      }
      if (info && info.ready) {
        backdrop = info.backdrop ? "mica" : "none";
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  function numberOr(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  /** Keeps a value inside the options the markup actually offers. */
  function pick(values, value, fallback) {
    const number = Number(value);
    return values.indexOf(number) === -1 ? fallback : number;
  }

  function setStatus(tone, text, title) {
    els.status.dataset.tone = tone;
    els.statusText.textContent = text;
    els.status.title = title || text;
  }

  /**
   * Turns selection translation on or off, from either of the two controls that
   * show it: the switch in the title bar and the master switch on **General**.
   * Both are read from the same stored setting, so they cannot disagree.
   */
  function setEnabled(value) {
    els.triggerOnDrag.checked = value;
    els.triggerOnDoubleClick.checked = value;
    syncSelectionSwitch();
  }

  function syncSelectionSwitch() {
    const value = els.triggerOnDrag.checked || els.triggerOnDoubleClick.checked;
    els.enabled.checked = value;
    els.status.setAttribute("aria-checked", String(value));
    scheduleSave();
    // The switch is the state the dot is showing, so it is redrawn at once
    // rather than on the next poll of the capture status.
    refreshStatus();
  }

  let savedTimer;
  function showSaved() {
    const indicator = $("savedState");
    indicator.textContent = Glossy.i18n.t("toast.saved");
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { indicator.textContent = ""; }, 1500);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 1400);
  }

  /* --------------------------------------------------------------- guide */

  /** The scenes of the first-run guide, in the order the rail walks them. */
  const GUIDE_SCENES = Array.from(document.querySelectorAll("#guide .scene"));
  const GUIDE_STEPS = Array.from(document.querySelectorAll("#guide .guide-step"));
  let guideIndex = 0;
  let guidePlaying = true;
  let guideSeen = false;
  let guideReturn = null;

  /** The controls of the open guide, in the order Tab walks them. */
  function guideStops() {
    return [...GUIDE_STEPS, els.guidePlay, els.guideBack, els.guideNext, els.guideClose].filter(
      (control) => !control.disabled,
    );
  }

  /**
   * Draws the step that is open: one scene, one rail row, one pair of buttons.
   *
   * The scenes are taken out of the flow and put back rather than hidden with
   * CSS, because a scene that is put back starts its own sequence at the
   * beginning: walking back to the first step shows the mark appearing again
   * rather than the middle of an animation nobody saw the start of.
   */
  function renderGuide() {
    GUIDE_SCENES.forEach((scene, index) => {
      scene.hidden = index !== guideIndex;
    });
    GUIDE_STEPS.forEach((step, index) => {
      if (index === guideIndex) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    });
    const last = GUIDE_SCENES.length - 1;
    els.guideStep.textContent = Glossy.i18n.t("guide.step", guideIndex + 1, GUIDE_SCENES.length);
    els.guideBack.disabled = guideIndex === 0;
    els.guideNext.textContent = Glossy.i18n.t(
      guideIndex === last ? "guide.start" : "guide.next",
    );
    const playKey = guidePlaying ? "guide.pause" : "guide.play";
    els.guidePlay.title = Glossy.i18n.t(playKey);
    els.guidePlay.setAttribute("aria-label", Glossy.i18n.t(playKey));
    els.guidePlay.setAttribute("aria-pressed", String(!guidePlaying));
    els.guide.dataset.playing = String(guidePlaying);
  }

  /** Opens one step, moving the keyboard to the rail row when it was a key. */
  function showGuideStep(index, focus) {
    guideIndex = Math.min(GUIDE_SCENES.length - 1, Math.max(0, index));
    renderGuide();
    if (focus) GUIDE_STEPS[guideIndex].focus();
  }

  /** Opens the guide on its first step, holding the keyboard while it is up. */
  function openGuide() {
    if (!els.guide.hidden) return;
    guideReturn = document.activeElement;
    els.guide.hidden = false;
    guideIndex = 0;
    guidePlaying = true;
    renderGuide();
    els.guideNext.focus();
    document.addEventListener("keydown", onGuideKey, true);
    // Seen is written down when the guide opens rather than when it is closed:
    // a window closed a second later has still shown it, and the way back is
    // the button on the General page.
    if (!guideSeen) {
      guideSeen = true;
      save(false);
    }
  }

  function closeGuide() {
    if (els.guide.hidden) return;
    els.guide.hidden = true;
    document.removeEventListener("keydown", onGuideKey, true);
    flushSave();
    if (guideReturn && document.contains(guideReturn)) guideReturn.focus();
  }

  /** Arrow keys walk the steps, Escape closes, Tab stays inside the guide. */
  function onGuideKey(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeGuide();
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      event.stopPropagation();
      showGuideStep(guideIndex + (event.key === "ArrowRight" ? 1 : -1), true);
      return;
    }
    if (event.key !== "Tab") return;
    const stops = guideStops();
    const here = stops.indexOf(document.activeElement);
    const step = event.shiftKey ? -1 : 1;
    event.preventDefault();
    stops[(here + step + stops.length) % stops.length].focus();
  }

  /**
   * Asks before something is thrown away, and answers whether it may be.
   *
   * The dialog is the window's own rather than the system's, so it is drawn in
   * the language and the colour scheme the rest of the window is using.
   */
  function confirmAction(title, body, accept) {
    return new Promise((resolve) => {
      els.confirmTitle.textContent = title;
      els.confirmBody.textContent = body;
      els.confirmOk.textContent = accept;
      els.confirmCancel.textContent = Glossy.i18n.t("common.cancel");
      els.confirm.hidden = false;
      // The dialog is modal: whatever held the keyboard before it is what gets
      // it back, because the button that opened the dialog may be gone by the
      // time it is answered.
      const returnTo = document.activeElement;
      els.confirmOk.focus();

      const settle = (answer) => {
        els.confirm.hidden = true;
        els.confirmOk.removeEventListener("click", yes);
        els.confirmCancel.removeEventListener("click", no);
        document.removeEventListener("keydown", onKey, true);
        if (returnTo && document.contains(returnTo)) returnTo.focus();
        resolve(answer);
      };
      const yes = () => settle(true);
      const no = () => settle(false);
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          settle(false);
          return;
        }
        if (event.key !== "Tab") return;
        // Tab and Shift+Tab walk the two buttons and nothing behind them: a
        // dialog that says it is modal has to hold the keyboard while it is up.
        const stops = [els.confirmCancel, els.confirmOk];
        const here = stops.indexOf(document.activeElement);
        const step = event.shiftKey ? -1 : 1;
        event.preventDefault();
        stops[(here + step + stops.length) % stops.length].focus();
      };
      els.confirmOk.addEventListener("click", yes);
      els.confirmCancel.addEventListener("click", no);
      document.addEventListener("keydown", onKey, true);
    });
  }

  /**
   * Rebuilds the target list from the languages the chosen engine translates,
   * and answers with the code it settled on: what was wanted while the engine
   * takes it, and the first language it does take otherwise. A code the shared
   * list never had is kept, because it did not come from this menu.
   */
  function fillLanguages(current) {
    const codes = Glossy.languagesFor(els.service.value);
    if (current && codes.indexOf(current) === -1 && LANGUAGES.indexOf(current) === -1) {
      codes.unshift(current);
    }
    els.targetLang.innerHTML = "";
    codes.forEach((code) => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = Glossy.languageName(code);
      els.targetLang.appendChild(option);
    });
    return current && codes.indexOf(current) !== -1 ? current : codes[0];
  }

  function syncService() {
    const service = els.service.value;
    els.demoService.value = service;
    $("fallbackPanel").hidden = service === "offline";
    $("offlineHint").hidden = service !== "offline";
    $("caiyunHint").hidden = service !== "cloud-caiyun";
    // The service chosen above is always asked first, so it cannot also sit in
    // the list below: a copy of it there would show the same engine twice and
    // leave another one out of the list entirely. Changing the first entry
    // therefore changes the list, and the change is saved like any other.
    const fixed = fallbackFor(service);
    if (fixed.join() !== fallbackOrder.join()) {
      fallbackOrder = fixed;
      scheduleSave();
    }
    renderFallbackOrder();
  }

  /**
   * Chooses the engine that translates, from either of the two lists that offer
   * it: the Language page and the page the text is translated on.
   *
   * Both lists are one list — the second is copied from the first — so the only
   * thing left to keep in step is what follows from the choice: the languages
   * the engine takes, the fallback order, and the card that
   * is on screen. The save is awaited because the backend is what the rest of
   * that follows from.
   */
  async function chooseService(service) {
    pickedService = true;
    els.service.value = service;
    syncService();
    // What the two language lists offer follows the engine, and so does the
    // answer of the card.
    els.targetLang.value = fillLanguages(els.targetLang.value);
    dropUnservedPair();
    refreshDocumentLanguages();
    clearTimeout(saveTimer);
    saveTimer = 0;
    pending = false;
    await save();
    refreshDemo();
  }

  /**
   * Offers, or stops offering, the two entries of the reader's own.
   *
   * What they need is typed on the General page, and an entry is only in the
   * dropdown once it is filled in, so the list is rebuilt as the field is typed
   * into. The rebuild only happens when the set of engines really changed: a
   * keystroke into a key that does not make an entry appear has nothing to
   * redraw, and the debounced save is what carries the key to the file.
   */
  async function setCredentials() {
    const before = offeredServices().join();
    readCredentials();
    const after = offeredServices().join();
    if (before !== after) {
      const chosen = els.service.value;
      fillServiceOptions();
      // The chosen engine may have just lost its credentials, and it cannot stay
      // the choice: the same path a change of the dropdown takes is what settles
      // the languages, the fallback list and the card.
      if (els.service.value !== chosen) {
        clearDemo();
        await chooseService(els.service.value);
        return;
      }
      syncService();
    }
    scheduleSave();
  }

  /**
   * Fills the two dropdowns of engines, both from one list.
   *
   * The Language page offers it and the Translate page shows the same entries, so
   * one list is what builds both rather than two hand-kept ones: lists that have
   * to agree eventually do not. An entry that needs credentials of the reader's
   * own is only in the list while those are filled in, which is the other reason
   * the entries are built here instead of being written in the markup.
   */
  function fillServiceOptions() {
    const offered = offeredServices();
    const chosen = offered.indexOf(els.service.value) === -1 ? offered[0] : els.service.value;
    for (const select of [els.service, els.demoService]) {
      select.innerHTML = "";
      for (const id of offered) select.appendChild(new Option(serviceLabel(id), id));
      select.value = chosen;
    }
  }

  /** The dropdown value that matches what the settings file holds. */
  function serviceOf(stored) {
    const wanted = String(stored.service || "");
    return offeredServices().indexOf(wanted) === -1 ? "cloud-baidu" : wanted;
  }

  /** Whether the page that shows the text recognition engine is on screen. */
  function ocrEngineVisible() {
    const page = document.getElementById("page-resources");
    return Boolean(page) && !page.hidden;
  }

  /**
   * Shows what the offline translation pack is doing, and offers the two things
   * the user can do about it: download it, or take it off the disk again.
   *
   * The pack is one row like the recognition engine is, so the whole of it is
   * announced as one download: the runtime, the piece tables, and a model for
   * each direction.
   */
  async function refreshOfflinePack() {
    if (!ocrEngineVisible()) return;
    els.offlineState.removeAttribute("data-tone");
    try {
      renderOfflinePack(await Glossy.invoke("offline_model_status", {}));
    } catch (error) {
      if (!ocrEngineVisible()) return;
      els.offlineState.setAttribute("data-tone", "bad");
      els.offlineState.textContent = Glossy.errorMessage(error);
    }
  }

  /** One button of a direction row: the way to download it, or to delete it. */
  function pairButton(act, id) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost pack-action";
    button.dataset.act = act;
    button.dataset.pair = id;
    button.textContent = Glossy.i18n.t(
      act === "download" ? "resources.packs.download" : "resources.packs.remove"
    );
    return button;
  }

  /** Draws the pack and each direction it holds. */
  function renderOfflinePack(status) {
    if (!status) return;
    offlineStatus = status;
    const inst = Glossy.i18n.t.bind(Glossy.i18n);
    els.offlineDownload.hidden = status.installed || status.downloading;
    els.offlineRemove.hidden = !status.size;
    els.offlineProgress.hidden = !status.downloading;
    els.offlineProgressBar.style.width = status.downloading
      ? percent(status.bytes, status.total)
      : "0%";
    els.offlineState.removeAttribute("data-tone");

    if (status.downloading) {
      els.offlineState.textContent = inst(
        "resources.offline.downloading",
        megabytes(status.bytes),
        megabytes(status.total)
      );
    } else if (status.error) {
      els.offlineState.setAttribute("data-tone", "bad");
      els.offlineState.textContent = Glossy.errorMessage(status.error);
    } else if (status.installed) {
      els.offlineState.setAttribute("data-tone", "ok");
      els.offlineState.textContent = inst(
        "resources.offline.ready",
        wholeMegabytes(status.size)
      );
    } else if (status.size) {
      els.offlineState.textContent = inst(
        "resources.offline.partial",
        wholeMegabytes(status.size),
        wholeMegabytes(status.full)
      );
    } else {
      els.offlineState.textContent = inst(
        "resources.offline.missing",
        wholeMegabytes(status.full)
      );
    }

    els.offlinePairList.innerHTML = "";
    (status.pairs || []).forEach((pair) => {
      const item = document.createElement("li");
      item.className = "pack";
      item.dataset.pair = pair.id;
      const busy = !!pair.downloading && status.downloading;
      if (busy) item.dataset.state = "downloading";
      else if (pair.installed) item.dataset.state = "installed";

      const name = document.createElement("span");
      name.className = "pack-name";
      name.textContent = inst(`offline.pair.${pair.id}`);

      const state = document.createElement("span");
      state.className = "pack-state";
      state.textContent = busy
        ? inst(
            "resources.offline.downloading",
            megabytes(status.bytes),
            megabytes(status.total)
          )
        : pair.installed
          ? inst("resources.packs.installed", wholeMegabytes(pair.size))
          : inst("resources.packs.missing", wholeMegabytes(pair.size));

      const actions = document.createElement("span");
      actions.className = "pack-actions";
      if (busy) {
        const bar = document.createElement("span");
        bar.className = "progress pack-progress";
        bar.setAttribute("aria-hidden", "true");
        const fill = document.createElement("span");
        fill.className = "progress-bar";
        fill.style.width = percent(status.bytes, status.total);
        bar.appendChild(fill);
        actions.appendChild(bar);
      } else if (pair.installed) {
        actions.appendChild(pairButton("remove", pair.id));
      } else {
        actions.appendChild(pairButton("download", pair.id));
      }

      item.append(name, state, actions);
      els.offlinePairList.appendChild(item);
    });
  }

  /** Downloads the pack — one direction, or both when none is named. */
  async function downloadOfflinePack(pack) {
    if (!pack) {
      els.offlineDownload.hidden = true;
      els.offlineState.removeAttribute("data-tone");
      els.offlineState.textContent = Glossy.i18n.t("resources.offline.starting");
      els.offlineProgress.hidden = false;
    }
    try {
      renderOfflinePack(await Glossy.invoke("offline_model_download", pack ? { pack } : {}));
    } catch (error) {
      els.offlineProgress.hidden = true;
      els.offlineState.setAttribute("data-tone", "bad");
      els.offlineState.textContent = Glossy.errorMessage(error);
      els.offlineDownload.hidden = false;
    }
  }

  /** Takes one direction off the disk, or the whole pack, after asking. */
  async function removeOfflinePack(pack) {
    const agreed = await confirmAction(
      Glossy.i18n.t("resources.offline.remove"),
      Glossy.i18n.t(pack ? "resources.offline.removePairConfirm" : "resources.offline.removeConfirm"),
      Glossy.i18n.t("resources.offline.remove")
    );
    if (!agreed) return;
    try {
      renderOfflinePack(await Glossy.invoke("offline_model_remove", pack ? { pack } : {}));
    } catch (error) {
      els.offlineState.setAttribute("data-tone", "bad");
      els.offlineState.textContent = Glossy.errorMessage(error);
    }
  }

  /**
   * Shows what the text recognition engine is doing, and offers the two things
   * the user can do about it: download it, or take it off the disk again.
   *
   * The state is asked for when the page comes up and again whenever the window
   * is brought back to the front, because a download started from the first-use
   * prompt in the popup would otherwise leave a stale line behind. While a
   * download runs, the progress is drawn from the events the backend emits.
   */
  async function refreshOcrEngine() {
    if (!ocrEngineVisible()) return;
    els.ocrEngineState.removeAttribute("data-tone");
    try {
      renderOcrEngine(await Glossy.invoke("ocr_model_status", {}));
    } catch (error) {
      if (!ocrEngineVisible()) return;
      els.ocrEngineState.setAttribute("data-tone", "bad");
      els.ocrEngineState.textContent = Glossy.errorMessage(error);
    }
  }

  /** One decimal of a megabyte, for a size that is moving. */
  function megabytes(bytes) {
    return (Number(bytes || 0) / (1024 * 1024)).toFixed(1);
  }

  /** Whole megabytes, for a size that is not. */
  function wholeMegabytes(bytes) {
    return String(Math.round(Number(bytes || 0) / (1024 * 1024)));
  }

  /** What a pack is called in the interface, or its stored name if unnamed. */
  function packName(id) {
    const key = `pack.${id}`;
    const name = Glossy.i18n.t(key);
    return name === key ? id : name;
  }

  /** How far a download has come, as the width of a bar. */
  function percent(done, total) {
    const span = Number(total || 0);
    if (!(span > 0)) return "0%";
    return Math.min(100, (Number(done || 0) / span) * 100) + "%";
  }

  /** Draws one state of the engine and of every language it could read. */
  function renderOcrEngine(status) {
    redrawing(() => drawOcrEngine(status));
  }

  function drawOcrEngine(status) {
    if (!status) return;
    ocrStatus = status;
    const inst = Glossy.i18n.t.bind(Glossy.i18n);
    // The engine row is about the runtime and the detector alone, which is what
    // `core` names; a language's download says what it is on that language's own
    // row. Neither ever shows a number that mixes the two.
    const shared = status.downloading && status.target === CORE_TARGET;
    els.ocrEngineDownload.hidden = status.installed || status.downloading;
    els.ocrEngineRemove.hidden = !status.installed;
    els.ocrEngineState.removeAttribute("data-tone");
    els.ocrEngineProgress.hidden = !shared;
    els.ocrEngineProgressBar.style.width = shared ? percent(status.bytes, status.total) : "0%";

    if (shared) {
      els.ocrEngineState.textContent = inst(
        "ocr.engine.downloading",
        megabytes(status.bytes),
        megabytes(status.total)
      );
    } else if (status.error && status.target === CORE_TARGET) {
      els.ocrEngineState.setAttribute("data-tone", "bad");
      els.ocrEngineState.textContent = Glossy.errorMessage(status.error);
    } else if (status.installed) {
      els.ocrEngineState.setAttribute("data-tone", "ok");
      els.ocrEngineState.textContent = inst("ocr.engine.ready", wholeMegabytes(status.coreSize));
    } else {
      els.ocrEngineState.textContent = inst("ocr.engine.missing");
    }
    renderPacks(status);
  }

  /** Draws the language packs, and which ones the next screenshot is read with. */
  function renderPacks(status) {
    const inst = Glossy.i18n.t.bind(Glossy.i18n);
    const packs = status.packs || [];
    // The languages the settings checked, which is the list the backend reads
    // with; the ones this build does not offer are not drawn at all.
    const checked = ocrPacks.filter((id) => packs.some((pack) => pack.id === id));
    els.ocrPackList.innerHTML = "";

    packs.forEach((pack) => {
      const item = document.createElement("li");
      item.className = "pack";
      item.dataset.pack = pack.id;
      const downloading = pack.downloading && status.downloading;
      const failed = !status.downloading && !!status.error && status.target === pack.id;
      if (downloading) item.dataset.state = "downloading";
      else if (pack.installed) item.dataset.state = "installed";

      const isChecked = checked.indexOf(pack.id) !== -1;
      const pick = document.createElement("input");
      pick.type = "checkbox";
      pick.className = "pack-pick";
      pick.id = `ocrPack-${pack.id}`;
      pick.value = pack.id;
      pick.checked = isChecked;
      // A language that is not on the disk cannot be read with, so it cannot be
      // picked either: the button beside it is the way to it. The last one that
      // is left cannot be turned off either, because a screenshot has to be read
      // with something.
      const last = isChecked && checked.length === 1;
      pick.disabled = !pack.installed || last;
      pick.title = last ? inst("resources.packs.lastOne") : inst("resources.packs.pick");
      pick.addEventListener("change", () => {
        togglePack(pack.id, pick.checked);
      });

      const name = document.createElement("label");
      name.className = "pack-name";
      name.htmlFor = pick.id;
      name.textContent = packName(pack.id);

      // What the row says about itself: how big it is, how far its own download
      // has come, or why that download failed.
      const state = document.createElement("span");
      state.className = "pack-state";
      if (downloading) {
        state.textContent = inst(
          "resources.packs.progress",
          megabytes(status.bytes),
          megabytes(status.total)
        );
      } else if (failed) {
        state.setAttribute("data-tone", "bad");
        state.textContent = Glossy.errorMessage(status.error);
      } else {
        state.textContent = pack.installed
          ? inst("resources.packs.installed", wholeMegabytes(pack.size))
          : inst("resources.packs.missing", wholeMegabytes(pack.size));
      }

      const actions = document.createElement("span");
      actions.className = "pack-actions";
      // A row that is downloading offers nothing but its own progress, and the
      // rows that are still missing wait for it: one download at a time is what
      // the backend does, and a button that could only be refused is worse than
      // no button.
      if (downloading) {
        const bar = document.createElement("span");
        bar.className = "progress pack-progress";
        bar.setAttribute("aria-hidden", "true");
        const fill = document.createElement("span");
        fill.className = "progress-bar";
        fill.style.width = percent(status.bytes, status.total);
        bar.appendChild(fill);
        actions.appendChild(bar);
      } else if (pack.installed) {
        actions.appendChild(packButton("remove", pack.id));
        // The languages the next screenshot is read with say so on their own
        // row, which is what tells a checked language that is not installed
        // apart from one that is read with.
        if (isChecked) {
          const use = document.createElement("span");
          use.className = "pack-busy";
          use.setAttribute("data-tone", "ok");
          use.textContent = inst("resources.packs.use");
          actions.appendChild(use);
        }
      } else if (!status.downloading) {
        actions.appendChild(packButton("download", pack.id));
      }

      item.append(pick, name, state, actions);
      els.ocrPackList.appendChild(item);
    });

    const installed = packs.filter((pack) => pack.installed).length;
    els.ocrPacksState.textContent = packs.length
      ? inst(
          "resources.packs.total",
          String(installed),
          String(packs.length),
          wholeMegabytes((status.size || 0) - (status.coreSize || 0))
        )
      : "";
  }

  /** One button of a pack row: the way to download it, or to delete it. */
  function packButton(act, id) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost pack-action";
    button.dataset.act = act;
    button.dataset.pack = id;
    button.textContent = Glossy.i18n.t(
      act === "download" ? "resources.packs.download" : "resources.packs.remove"
    );
    return button;
  }

  /** Downloads the engine, keeping the buttons honest while it runs. */
  async function downloadOcrEngine() {
    els.ocrEngineDownload.hidden = true;
    els.ocrEngineState.removeAttribute("data-tone");
    els.ocrEngineState.textContent = Glossy.i18n.t("ocr.engine.starting");
    els.ocrEngineProgress.hidden = false;
    try {
      renderOcrEngine(await Glossy.invoke("ocr_model_download", {}));
    } catch (error) {
      els.ocrEngineProgress.hidden = true;
      els.ocrEngineState.setAttribute("data-tone", "bad");
      els.ocrEngineState.textContent = Glossy.errorMessage(error);
      els.ocrEngineDownload.hidden = false;
    }
  }

  /** Downloads one language pack, along with the shared files if they are gone. */
  async function downloadPack(id) {
    try {
      renderOcrEngine(await Glossy.invoke("ocr_model_download", { pack: id }));
    } catch (error) {
      showPackError(id, Glossy.errorMessage(error));
    }
  }

  /**
   * Puts a failure on the row of the language it belongs to.
   *
   * Nothing about the shared files went wrong, so the reason does not belong
   * under them: the row is drawn again and the message is written on it.
   */
  function showPackError(id, message) {
    renderOcrEngine(ocrStatus);
    const row = els.ocrPackList.querySelector(`.pack[data-pack="${id}"]`);
    const state = row ? row.querySelector(".pack-state") : null;
    if (!state) return;
    state.setAttribute("data-tone", "bad");
    state.textContent = message;
  }

  /**
   * Takes the engine off the disk, after asking.
   *
   * Everything goes: the runtime, the detector and every language. One language
   * on its own is deleted from its own row.
   */
  async function removeOcrEngine() {
    const agreed = await confirmAction(
      Glossy.i18n.t("ocr.engine.remove"),
      Glossy.i18n.t("ocr.engine.removeConfirm"),
      Glossy.i18n.t("ocr.engine.remove")
    );
    if (!agreed) return;
    try {
      renderOcrEngine(await Glossy.invoke("ocr_model_remove", {}));
    } catch (error) {
      els.ocrEngineState.setAttribute("data-tone", "bad");
      els.ocrEngineState.textContent = Glossy.errorMessage(error);
    }
  }

  /** Deletes one language pack, after asking. */
  async function removePack(id) {
    const agreed = await confirmAction(
      packName(id),
      Glossy.i18n.t("resources.packs.removeConfirm"),
      Glossy.i18n.t("resources.packs.remove")
    );
    if (!agreed) return;
    try {
      const status = await Glossy.invoke("ocr_model_remove", { pack: id });
      // A language that was read with just left: the checked list keeps the
      // ones that are still on the disk — the rest could not be read with
      // anyway — and when nothing is left the language the app has always read
      // with takes over, so a screenshot is never left with no language at all.
      if (ocrPacks.indexOf(id) !== -1) {
        const installed = (status.packs || [])
          .filter((pack) => pack.installed)
          .map((pack) => pack.id);
        const rest = ocrPacks.filter((other) => installed.indexOf(other) !== -1);
        ocrPacks = rest.length ? rest : [installed.length ? installed[0] : "ch"];
        scheduleSave();
      }
      renderOcrEngine(status);
    } catch (error) {
      showPackError(id, Glossy.errorMessage(error));
    }
  }

  /**
   * The languages that are read with, as the settings hold them: blanks and
   * repeats dropped, and a list that is left with nothing set to the language
   * the app has always read with.
   *
   * The backend puts whatever it reads through the same shape, so a hand-written
   * settings file and a list that was drawn before a language was downloaded
   * both end up at the same place.
   */
  function normalizePacks(list) {
    const seen = Object.create(null);
    const kept = [];
    (Array.isArray(list) ? list : [list]).forEach((value) => {
      const id = String(value || "")
        .trim()
        .toLowerCase();
      if (!id || seen[id]) return;
      seen[id] = true;
      kept.push(id);
    });
    return kept.length ? kept : ["ch"];
  }

  /** Checks or unchecks a language the next screenshot is read with. */
  function togglePack(id, on) {
    const others = ocrPacks.filter((other) => other !== id);
    ocrPacks = on ? others.concat(id) : others;
    if (!ocrPacks.length) ocrPacks = [id];
    scheduleSave();
    // The row drawn again is what moves the button that cannot be turned off,
    // and what fills the checked set in again: the list is the settings, so it
    // is drawn from what was just changed rather than from the last state the
    // backend reported.
    if (ocrStatus) renderOcrEngine(ocrStatus);
    if (ocrStatus) fillSubtitlePacks(ocrStatus, els.subtitlePack.value);
  }

  /* ---- The subtitles, and the pages that hide behind developer mode ------ */

  /** How long a reading that was asked for is given to report itself running.
      The overlay of the picker closes itself after half a minute, so a run that
      was never started is over by then too. */
  const SUBTITLE_ASK = 33000;

  /** Whether a reading is running as far as this window knows, and since when
      one was asked for — the two rectangles are picked before it starts. */
  let subtitleRunning = false;
  let subtitleAskedAt = 0;
  /** The timer that follows the reading while its page is the one on show. */
  let subtitleWatch = 0;

  /** The pages that are only in the sidebar while developer mode is on. */
  const DEV_PAGES = ["subtitle", "data"];

  function applyDeveloperMode() {
    DEV_PAGES.forEach((name) => {
      const item = NAV_ITEMS.find((entry) => entry.dataset.page === name);
      if (item) item.hidden = !developerMode;
    });
    els.devToggle.textContent = Glossy.i18n.t(developerMode ? "dev.exit" : $("devPrompt").hidden ? "dev.enter" : "dev.cancel");
    if (developerMode) $("devPrompt").hidden = true;
    $("devGroup").hidden = !developerMode;
    $("devTools").hidden = !developerMode;
    $("devLog").hidden = !developerMode;
    if (!developerMode) {
      const open = DEV_PAGES.map((name) => document.getElementById("page-" + name)).find(
        (page) => page && !page.hidden,
      );
      if (open) showPage("translate");
      clearDevReport();
    }
  }

  let reportGeneration = 0;
  function clearDevReport() {
    reportGeneration++;
    els.dataToken.value = "";
    devReport = null;
    els.dataBody.hidden = true;
    els.dataCopy.hidden = true;
    setDataState("");
  }

  /** Writes the subtitle settings into the page. */
  function fillSubtitleFields(next) {
    fillLanguageSelect(els.subtitleSourceLang, next.subtitleSourceLang, true);
    // The source bar says "detect it" without the name the demo found: nothing
    // has been read here yet.
    els.subtitleSourceLang.options[0].textContent = Glossy.i18n.t("popup.autoDetected");
    fillLanguageSelect(els.subtitleTargetLang, next.subtitleTargetLang, false);
    fillSubtitlePacks(ocrStatus, next.subtitlePack);
    const size = Math.min(40, Math.max(13, Number(next.subtitleFontSize || 26)));
    els.subtitleFontSize.value = String(size);
    drawSubtitleState();
  }

  /**
   * Offers the languages the region can be read with.
   *
   * Only the ones on the disk are offered: a reading runs every second, so a
   * language that would have to be downloaded first cannot be picked here — the
   * Resources page is the way to it. The one the settings name is kept even
   * when it is not there, because that is what a run would fall back from.
   */
  function fillSubtitlePacks(status, current) {
    const packs = (status && status.packs) || [];
    const installed = packs.filter((pack) => pack.installed).map((pack) => pack.id);
    const codes = installed.length ? installed.slice() : packs.map((pack) => pack.id);
    if (current && codes.indexOf(current) === -1) codes.unshift(current);

    els.subtitlePack.innerHTML = "";
    codes.forEach((id) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = packName(id);
      els.subtitlePack.appendChild(option);
    });
    if (current && codes.indexOf(current) !== -1) els.subtitlePack.value = current;
  }

  /** Draws what the reading is doing on the page it was started from. */
  function drawSubtitleState() {
    const asked = subtitleAskedAt > 0 && Date.now() - subtitleAskedAt < SUBTITLE_ASK;
    if (subtitleRunning) subtitleAskedAt = 0;
    // One button at a time: a reading that is running, or being set up, is
    // stopped from here rather than started over again.
    els.subtitleRun.hidden = subtitleRunning || asked;
    els.subtitleStop.hidden = !subtitleRunning && !asked;
    els.subtitleState.removeAttribute("data-tone");
    if (subtitleRunning) els.subtitleState.setAttribute("data-tone", "ok");
    els.subtitleState.textContent = Glossy.i18n.t(
      subtitleRunning
        ? "subtitle.state.running"
        : asked
          ? "subtitle.state.starting"
          : "subtitle.state.stopped"
    );
  }

  /** Asks the backend whether a reading is running, and shows the answer. */
  async function refreshSubtitle() {
    try {
      const status = await Glossy.invoke("subtitle_status");
      subtitleRunning = !!(status && status.running);
    } catch (error) {
      // A status that could not be read is not a reading that stopped; the next
      // tick asks again.
      return;
    }
    drawSubtitleState();
  }

  /**
   * Follows the reading while its own page is the one on show.
   *
   * The reading is started by two picks and stopped from here, so the page has
   * no single answer to go on: it asks until the page is left, which is also
   * what tells a stopped reading from one that is still being set up.
   */
  function watchSubtitle(on) {
    if (on && !subtitleWatch) {
      refreshSubtitle();
      subtitleWatch = setInterval(refreshSubtitle, 1000);
    } else if (!on && subtitleWatch) {
      clearInterval(subtitleWatch);
      subtitleWatch = 0;
    }
  }

  /** Drops blanks and duplicates, ignoring a trailing `.exe`. */
  function normalizeIgnored(list) {
    const seen = Object.create(null);
    const result = [];
    (Array.isArray(list) ? list : [list]).forEach((entry) => {
      String(entry || "")
        .split(/[,;\s]+/)
        .forEach((part) => {
          const name = part.trim();
          if (!name) return;
          const key = name.replace(/\.exe$/i, "").toLowerCase();
          if (seen[key]) return;
          seen[key] = true;
          result.push(name);
        });
    });
    return result;
  }

  function addIgnored(name) {
    const next = normalizeIgnored([name]);
    if (!next.length) return false;
    const key = next[0].replace(/\.exe$/i, "").toLowerCase();
    const known = ignored.some((entry) => entry.replace(/\.exe$/i, "").toLowerCase() === key);
    if (known) return false;
    ignored = ignored.concat(next[0]);
    return true;
  }

  function renderIgnored() {
    els.ignoredList.innerHTML = "";
    ignored.forEach((name) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.setAttribute("role", "listitem");
      chip.appendChild(document.createTextNode(name));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "chip-remove";
      remove.textContent = "×";
      remove.title = Glossy.i18n.t("ignored.remove");
      remove.setAttribute("aria-label", Glossy.i18n.t("ignored.remove"));
      remove.addEventListener("click", () => {
        ignored = ignored.filter((entry) => entry !== name);
        renderIgnored();
        scheduleSave();
      });
      chip.appendChild(remove);
      els.ignoredList.appendChild(chip);
    });
    els.ignoredHint.textContent = ignored.length
      ? Glossy.i18n.plural("ignored.count", ignored.length)
      : Glossy.i18n.t("ignored.empty");
  }

  /** Fills the dropdown with the languages that can still be added. */
  function fillSourceLangPicker() {
    els.sourceLangsAdd.innerHTML = "";
    els.sourceLangsAdd.appendChild(new Option(Glossy.i18n.t("source.add"), ""));
    LANGUAGES.filter((code) => !isSourceLang(code)).forEach((code) => {
      els.sourceLangsAdd.appendChild(new Option(Glossy.languageName(code), code));
    });
  }

  /** Drops blanks and duplicates from the source-language list. */
  function normalizeSourceLangs(list) {
    const seen = Object.create(null);
    const result = [];
    (Array.isArray(list) ? list : [list]).forEach((entry) => {
      String(entry || "")
        .split(/[,;\s]+/)
        .forEach((part) => {
          const code = part.trim();
          if (!code) return;
          const key = code.toLowerCase();
          if (seen[key]) return;
          seen[key] = true;
          result.push(code);
        });
    });
    return result;
  }

  function isSourceLang(code) {
    return sourceLangs.some((entry) => entry.toLowerCase() === code.toLowerCase());
  }

  function addSourceLang(code) {
    const next = normalizeSourceLangs([code]);
    if (!next.length || isSourceLang(next[0])) return false;
    sourceLangs = sourceLangs.concat(next[0]);
    return true;
  }

  function renderSourceLangs() {
    els.sourceLangsList.innerHTML = "";
    sourceLangs.forEach((code) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.setAttribute("role", "listitem");
      chip.appendChild(document.createTextNode(Glossy.languageName(code)));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "chip-remove";
      remove.textContent = "×";
      remove.title = Glossy.i18n.t("source.remove");
      remove.setAttribute("aria-label", Glossy.i18n.t("source.remove"));
      remove.addEventListener("click", () => {
        sourceLangs = sourceLangs.filter((entry) => entry !== code);
        renderSourceLangs();
        scheduleSave();
      });
      chip.appendChild(remove);
      els.sourceLangsList.appendChild(chip);
    });
    els.sourceLangsClear.disabled = !sourceLangs.length;
    els.sourceLangsHint.textContent = sourceLangs.length
      ? Glossy.i18n.plural("source.count", sourceLangs.length)
      : Glossy.i18n.t("source.empty");
    fillSourceLangPicker();
  }

  /** The services of the dropdown, in the order it offers them. */
  // Both windows offer the same providers, based on configured credentials.
  let offered = [];
  function readApiEnabled() { return Object.fromEntries([...document.querySelectorAll("[data-api-enabled]")].map(input=>[input.dataset.apiEnabled,input.checked])); }
  function readProfiles() {
    return Object.fromEntries(Glossy.API_PROVIDERS.map(([id,,endpoint]) => {
      const row=document.querySelector('[data-profile="api-'+id+'"]');
      return ['api-'+id,{...(settings?.apiProfiles?.['api-'+id]||{}),...Object.fromEntries([...row.querySelectorAll('input[data-field]')].map(input=>[input.dataset.field,input.value.trim()||(input.dataset.field==="endpoint"?endpoint:"")]))}];
    }));
  }
  function readCredentials() {
    offered = Glossy.availableServices({
      service: pickedService ? els.service.value : settings?.service,
      apiProfiles: readProfiles(),
      apiEnabled: readApiEnabled(),
      apiBaidu: { appId: els.apiBaiduAppId.value, apiKey: els.apiBaiduKey.value },
      apiOpenai: { apiKey: els.apiChatKey.value, model: els.apiChatModel.value },
    });
  }
  function offeredServices() {
    return offered;
  }

  /**
   * The services the list under the chosen one may hold.
   *
   * Offline can be an online service's fallback. Selecting Offline as the
   * primary service still prevents outgoing fallback requests.
   */
  function fallbackServices() {
    return offeredServices();
  }

  /** Keeps every service once, and drops anything this build does not offer. */
  function normalizeFallbackOrder(list) {
    const offered = fallbackServices();
    const seen = Object.create(null);
    return (Array.isArray(list) ? list : []).filter((service) => {
      if (offered.indexOf(service) === -1 || seen[service]) return false;
      seen[service] = true;
      return true;
    });
  }

  /**
   * The list under the chosen service: every other engine, once, in the order
   * the user put them in.
   *
   * The chosen service is asked first and cannot be moved, so a copy of it in the
   * list below would be a second attempt on the same backend and would push one
   * engine out of the list altogether — which is exactly what happened when the
   * first entry was changed. An engine the list does not have yet lands at the
   * end, where a newly added one belongs.
   */
  function fallbackFor(service) {
    const known = normalizeFallbackOrder(fallbackOrder);
    const others = fallbackServices().filter((id) => id !== service);
    return known
      .filter((id) => others.indexOf(id) !== -1)
      .concat(others.filter((id) => known.indexOf(id) === -1));
  }

  /** Short name of one service, the way the order list spells it. */
  function serviceLabel(service) {
    return Glossy.i18n.t(`service.${service}`);
  }

  /**
   * Draws the fallback order: the service chosen above always comes first and
   * cannot be moved, then the ones asked after it, each with the two buttons
   * that move it up or down.
   */
  function renderFallbackOrder() {
    const signature=JSON.stringify([els.service.value,fallbackOrder,els.fallbackEnabled.checked,Glossy.i18n.language()]);
    if(els.fallbackList.dataset.signature===signature)return;
    els.fallbackList.dataset.signature=signature;
    redrawing(drawFallbackOrder);
  }

  function drawFallbackOrder() {
    els.fallbackList.innerHTML = "";
    els.fallbackList.dataset.disabled = String(!els.fallbackEnabled.checked);

    const chosen = document.createElement("li");
    chosen.className = "order-row chosen";
    chosen.setAttribute("role", "listitem");
    chosen.appendChild(serviceName(serviceLabel(els.service.value), "order-name"));
    chosen.appendChild(serviceName(Glossy.i18n.t("fallback.first"), "order-fixed"));
    els.fallbackList.appendChild(chosen);

    fallbackOrder.forEach((service, index) => {
      const row = document.createElement("li");
      row.className = "order-row";
      row.setAttribute("role", "listitem");
      // Which service the row is, so the arrow that moved it can be found again
      // — along with the row it belongs to when that arrow is the one the move
      // has just disabled.
      row.dataset.service = service;
      row.appendChild(serviceName(serviceLabel(service), "order-name"));
      row.appendChild(orderMove("up", index, service, index === 0));
      row.appendChild(orderMove("down", index, service, index === fallbackOrder.length - 1));
      els.fallbackList.appendChild(row);
    });
  }

  /** The text holder of one row of the order list. */
  function serviceName(text, className) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
  }

  /** One of the two arrows that move an entry of the order list. */
  function orderMove(direction, index, service, disabled) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "order-move";
    button.dataset.direction = direction;
    // Which row the arrow belongs to, so the keyboard can find it again after
    // the list is drawn again — and the arrows of one row are two.
    button.dataset.service = service;
    const label = Glossy.i18n.t(direction === "up" ? "fallback.up" : "fallback.down");
    button.title = label;
    button.setAttribute("aria-label", label);
    button.textContent = direction === "up" ? "↑" : "↓";
    button.disabled = disabled || !els.fallbackEnabled.checked;
    button.addEventListener("click", () => moveFallback(index, direction === "up" ? -1 : 1));
    return button;
  }

  /** Moves one entry of the order list and saves the new order. */
  function moveFallback(index, step) {
    const target = index + step;
    if (target < 0 || target >= fallbackOrder.length) return;
    const positions=new Map([...els.fallbackList.querySelectorAll("li[data-service]")].map(row=>[row.dataset.service,row.getBoundingClientRect().top]));
    const next = fallbackOrder.slice();
    const moved = next.splice(index, 1)[0];
    next.splice(target, 0, moved);
    fallbackOrder = next;
    renderFallbackOrder();
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches && !disabledMotion().includes("interaction")){
      for(const row of els.fallbackList.querySelectorAll("li[data-service]")){const before=positions.get(row.dataset.service),delta=before-row.getBoundingClientRect().top;if(delta)row.animate([{transform:"translateY("+delta+"px)"},{transform:"translateY(0)"}],{duration:360,easing:"cubic-bezier(.2,.8,.2,1)"});}
    }
    const row=els.fallbackList.querySelector('[data-service="'+moved+'"]');
    row?.classList.add("order-moved");
    setTimeout(()=>row?.classList.remove("order-moved"),700);
    scheduleSave();
  }

  const { loadHistory, renderHistory, historyButton, clearHistory, historyNeighbor } =
    Glossy.createHistoryPanel({ els, redrawing, keptIn, toggleKept, showToast, onHistoryChanged: syncDemoHistory, STAR_ICON, COPY_ICON, REMOVE_ICON });

  /** Reads the wordbook the backend keeps and shows it. */
  async function loadVocabulary() {
    try {
      vocabulary = (await Glossy.invoke("vocabulary_list")) || [];
    } catch (error) {
      vocabulary = [];
    }
    renderVocabulary();
    syncDemoStar();
  }

  /** The key one kept card answers to: a text in one target language. */
  function keptKey(result) {
    return `${String((result && result.sourceText) || "")}\u0000${String(
      (result && result.targetLang) || "",
    )}`;
  }

  /** The wordbook answer under the same key, when it holds one. */
  function keptIn(result) {
    const key = keptKey(result);
    return vocabulary.find((entry) => keptKey(entry.result) === key) || null;
  }

  /** The kept cards that match what the search box holds. */
  function matchingVocabulary() {
    const needle = els.vocabularySearch.value.trim().toLowerCase();
    if (!needle) return vocabulary;
    return vocabulary.filter((entry) => {
      const result = entry.result || {};
      return (
        String(result.sourceText || "").toLowerCase().includes(needle) ||
        String(result.translation || "").toLowerCase().includes(needle)
      );
    });
  }

  /** Keeps a card, or takes it back out of the wordbook. */
  async function toggleKept(result) {
    let kept = false;
    try {
      kept = (await Glossy.invoke("vocabulary_toggle", { result })) === true;
    } catch (error) {
      showToast(Glossy.errorMessage(error));
      return;
    }
    showToast(Glossy.i18n.t(kept ? "vocabulary.kept" : "vocabulary.dropped"));
    await loadVocabulary();
  }

  /** Draws the wordbook, keeping the keyboard on the entry it was on. */
  function renderVocabulary() {
    redrawing(drawVocabulary);
  }

  function drawVocabulary() {
    const entries = matchingVocabulary();
    const hiding = els.vocabularyHide.checked;
    els.vocabularyList.innerHTML = "";

    entries.forEach((entry) => {
      const result = entry.result || {};
      const item = document.createElement("li");
      item.className = "history-item";
      item.tabIndex = 0;
      item.setAttribute("role", "listitem");
      item.title = Glossy.i18n.t("vocabulary.open");
      item.dataset.id = String(entry.id);

      const body = document.createElement("div");
      body.className = "history-body";
      const source = document.createElement("div");
      source.className = "history-source";
      source.textContent = result.sourceText || "";
      const translation = document.createElement("div");
      translation.className = "history-translation";
      // A word that is being tested on shows nothing until the answer is asked
      // for; the click that asks does not open the card as well.
      if (hiding && !revealedWords.has(entry.id)) {
        translation.classList.add("masked");
        const reveal = document.createElement("button");
        reveal.type = "button";
        reveal.className = "vocabulary-reveal";
        reveal.textContent = Glossy.i18n.t("vocabulary.reveal");
        // Named, so the keyboard can find the row it belongs to after the redraw
        // the reveal itself causes — the button is what disappears.
        reveal.dataset.act = "reveal";
        reveal.dataset.id = String(entry.id);
        reveal.addEventListener("click", (event) => {
          event.stopPropagation();
          revealedWords.add(entry.id);
          renderVocabulary();
        });
        translation.appendChild(reveal);
      } else {
        translation.textContent = result.translation || "";
      }
      const meta = document.createElement("div");
      meta.className = "history-meta";
      meta.textContent = [
        Glossy.i18n.languageName(result.targetLang),
        Glossy.i18n.providerName(result.provider),
        new Date(Number(entry.at) * 1000).toLocaleString(),
      ].join(" \u00b7 ");
      body.append(source, translation, meta);

      const actions = document.createElement("div");
      actions.className = "history-actions";
      actions.append(
        historyButton("vocabulary.copy", COPY_ICON, async () => {
          const copied = await Glossy.invoke("copy_text", { text: String(result.translation || "") }).catch(
            () => false,
          );
          showToast(Glossy.i18n.t(copied ? "toast.copied" : "dev.copyFailure"));
        }),
        historyButton("vocabulary.drop", REMOVE_ICON, async () => {
          try {
            await Glossy.invoke("vocabulary_remove", { id: entry.id });
          } catch (error) {
            showToast(Glossy.errorMessage(error));
            return;
          }
          await loadVocabulary();
        }),
      );
      // Both buttons belong to this entry, which is how the keyboard finds the
      // one it was on after the list is drawn again.
      for (const button of actions.children) button.dataset.id = String(entry.id);

      const open = () => Glossy.invoke("vocabulary_reopen", { id: entry.id }).catch(() => null);
      item.addEventListener("click", open);
      item.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });

      item.append(body, actions);
      els.vocabularyList.appendChild(item);
    });

    els.vocabularyList.hidden = entries.length === 0;
    els.vocabularyCount.textContent = vocabulary.length
      ? Glossy.i18n.t(
          entries.length === vocabulary.length ? "vocabulary.count" : "vocabulary.matching",
          entries.length,
          vocabulary.length,
        )
      : Glossy.i18n.t("vocabulary.empty");
  }

  async function clearVocabulary() {
    try {
      await Glossy.invoke("vocabulary_clear");
    } catch (error) {
      showToast(Glossy.errorMessage(error));
      return;
    }
    // Nothing is left to give away.
    revealedWords.clear();
    await loadVocabulary();
    showToast(Glossy.i18n.t("vocabulary.cleared"));
  }

  /** Writes the settings to Documents and reports where they landed. */
  async function transferVocabulary(action) {
    const buttons = [$("vocabularyExport"), $("vocabularyImport"), els.vocabularyClear];
    buttons.forEach((button) => { button.disabled = true; });
    const status = $("vocabularyTransferStatus");
    status.textContent = Glossy.i18n.t("vocabulary.transferWait");
    try {
      const result = action === "export"
        ? await Glossy.invoke("vocabulary_export")
        : await Glossy.invoke("vocabulary_import");
      if (result == null) { status.textContent = ""; return; }
      if (action === "import") {
        await loadVocabulary();
        status.textContent = Glossy.i18n.t("vocabulary.imported", result.added, result.duplicates, result.capacitySkipped);
      } else {
        status.textContent = Glossy.i18n.t("vocabulary.exported", result);
      }
      showToast(status.textContent);
    } catch (error) {
      const raw = String(error?.message || error);
      const key = raw.startsWith("wordbook_") ? "vocabulary." + raw.replace(/_([a-z])/g, (_, c) => c.toUpperCase()) : null;
      status.textContent = key ? Glossy.i18n.t(key) : Glossy.errorMessage(error);
      showToast(status.textContent);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  async function exportSettings() {
    try {
      const path = await Glossy.invoke("export_settings");
      showToast(Glossy.i18n.t("backup.exported", path));
    } catch (error) {
      showToast(Glossy.i18n.t("backup.exportFailed") + Glossy.errorMessage(error));
    }
  }

  /** Replaces the settings with those of a file the user picked. */
  async function importSettings(file) {
    try {
      const json = await file.text();
      apply(await Glossy.invoke("import_settings", { json }));
      await refreshStatus();
      await loadHistory();
      showToast(Glossy.i18n.t("backup.imported"));
    } catch (error) {
      showToast(Glossy.i18n.t("backup.importFailed") + Glossy.errorMessage(error));
    }
  }

  /** The log's path and size, as it was last read. */
  let logStatus = null;

  /** A size in kilobytes, which is the only size this scale needs. */
  function kilobytes(bytes) {
    const value = Number(bytes || 0) / 1024;
    return value >= 10 ? String(Math.round(value)) : value.toFixed(1);
  }

  /** Reads where the log is and how much it holds. */
  async function refreshLog() {
    try {
      logStatus = await Glossy.invoke("log_status");
    } catch (error) {
      // The page still says where the log would be, which is what a user who is
      // about to hand it over needs to know; only the size is missing.
      logStatus = null;
    }
    renderLog();
  }

  /** Writes the log's path and size into the page. */
  function renderLog() {
    if (!els.logPath) return;
    els.logPath.textContent =
      logStatus && logStatus.path ? logStatus.path : Glossy.i18n.t("log.noPath");
    els.logSize.textContent = logStatus
      ? Glossy.i18n.t("log.usage", kilobytes(logStatus.size), kilobytes(logStatus.cap))
      : "";
    els.logClear.disabled = !logStatus;
  }

  /** Whether this build can update at all; false without a signing key. */
  let canUpdate = true;

  /** The release waiting to be installed, if any. */
  let pendingUpdate = null;

  /** Shows the line under the update buttons, empty when there is nothing to say. */
  function setUpdateStatus(key, ...args) {
    els.updateStatus.textContent = key ? Glossy.i18n.t(key, ...args) : "";
  }

  /** The version this copy is, printed under the Updates heading. */
  let buildVersion = "";

  function renderAppVersion() {
    els.appVersion.textContent = buildVersion ? Glossy.i18n.t("app.version", Glossy.versionTitle(buildVersion)) : "";
  }

  async function loadAppVersion() {
    try {
      buildVersion = String(await Glossy.invoke("app_version"));
    } catch {
      buildVersion = "";
    }
    renderAppVersion();
    Glossy.elementArt.setVersion(buildVersion);
  }

  function rememberUpdate(info) {
    pendingUpdate = info || null;
    els.updateInstall.hidden = !pendingUpdate;
    els.updateCheck.hidden = !!pendingUpdate;
    if (pendingUpdate) setUpdateStatus("update.available", pendingUpdate.version);
    return pendingUpdate;
  }

  /** Asks the release feed; only a click on the button reports "up to date". */
  async function checkForUpdate(announce) {
    if (!canUpdate) return;
    els.updateCheck.disabled = true;
    try {
      const info = rememberUpdate(await Glossy.invoke("check_for_update"));
      if (info) showToast(Glossy.i18n.t("update.found", info.version));
      else if (announce) showToast(Glossy.i18n.t("update.upToDate"));
    } catch (error) {
      if (announce) showToast(Glossy.i18n.t("update.failed") + Glossy.errorMessage(error));
    } finally {
      els.updateCheck.disabled = false;
    }
  }

  async function installUpdate() {
    els.updateInstall.disabled = true;
    setUpdateStatus("update.downloading");
    try {
      // The new version only runs after a restart, so this call does not return
      // before Glossy has closed.
      await Glossy.invoke("install_update");
    } catch (error) {
      els.updateInstall.disabled = false;
      setUpdateStatus("update.available", pendingUpdate ? pendingUpdate.version : "");
      showToast(Glossy.i18n.t("update.failed") + Glossy.errorMessage(error));
    }
  }

  /** Hides the whole section on a build that cannot update itself. */
  async function loadUpdateCapability() {
    try {
      canUpdate = !!(await Glossy.invoke("update_capability"));
    } catch {
      canUpdate = false;
    }
    els.updateUnavailable.hidden = canUpdate;
    els.updateCheck.hidden = !canUpdate;
    els.checkUpdates.closest(".options").hidden = !canUpdate;
  }

  /** Fills the dropdown with the programs that currently own a visible window. */
  async function loadRunningApps() {
    const loading = new Option(Glossy.i18n.t("ignored.loading"), "");
    els.ignoredRunning.innerHTML = "";
    els.ignoredRunning.appendChild(loading);
    let apps = [];
    try {
      apps = (await Glossy.invoke("running_apps")) || [];
    } catch (error) {
      apps = [];
    }
    runningApps = apps.length;
    els.ignoredRunning.innerHTML = "";
    els.ignoredRunning.appendChild(
      new Option(
        apps.length ? Glossy.i18n.t("ignored.running") : Glossy.i18n.t("ignored.none"),
        "",
      ),
    );
    // Profiles distinguish full paths, but the exclusion list matches filenames.
    const seenNames = new Set();
    apps.forEach((app) => {
      const key = app.name.toLowerCase();
      if (seenNames.has(key)) return;
      seenNames.add(key);
      const title = String(app.title || "").trim();
      const label = title ? app.name + " · " + (title.length > 48 ? title.slice(0, 48) + "…" : title) : app.name;
      els.ignoredRunning.appendChild(new Option(label, app.name));
    });
  }

  /** Re-labels the dropdown header after a language change; -1 means "loading". */
  function relabelRunningApps() {
    const head = els.ignoredRunning.options[0];
    if (!head || head.value !== "") return;
    const key = runningApps < 0 ? "ignored.loading" : runningApps ? "ignored.running" : "ignored.none";
    head.textContent = Glossy.i18n.t(key);
  }

  /**
   * Writes the shortcuts into the tooltips of the buttons that have one.
   *
   * The three combinations are recorded by the user, so they are read from the
   * settings on every pass rather than written into the markup: a tooltip has to
   * name the key that works now, and a field the user cleared means no key at all.
   */
  function syncShortcutHints() {
    const stored = settings || {};
    const shot = Glossy.i18n.withShortcut(Glossy.i18n.t("ocr.run"), stored.hotkeyOcr);
    els.ocrRun.title = shot;
    els.ocrRun.setAttribute("aria-label", shot);
    // The guide names the screenshot key that is recorded now, and a key that
    // was cleared takes the line away with it — the rest of the step says what
    // to press instead.
    const readKey = String(stored.hotkeyOcr || "").trim();
    $("ocrShortcut").textContent = readKey;
    $("ocrShortcut").hidden = !readKey;
    els.guideReadKey.textContent = readKey || "Ctrl+Alt+Q";
    els.guideReadKey.parentElement.hidden = !readKey;
  }

  /**
   * Puts the combination that confirms into the line above the Translate box.
   *
   * That line is a dictionary entry with a placeholder rather than a sentence
   * with a key baked into it, so changing the shortcut changes what it says.
   */
  function syncDemoHint() {
    $("guideConfirmKey").textContent = confirmKey;
    els.demoHint.textContent = Glossy.i18n.t(confirmKey === "Enter" ? "demo.hint" : "demo.customHint", confirmKey);
  }

  /** Re-applies the interface language to everything the script writes itself. */
  function applyLanguage() {
    comparePanel.relabel();
    aiEnhance.relabel();
    appProfiles.relabel();
    proPanel.relabel();
    localApiPanel.relabel();
    collectionPanel?.relabel();
    glossaryPanel?.relabel();
    if (paramsDraft) validateChatParams();
    Glossy.i18n.apply(document);
    syncShortcutHints();
    // The channel list is built from the dictionary, so it is filled after the
    // table it reads its entries from has the new language.
    fillServiceOptions();
    renderGuide();
    renderIgnored();
    renderSourceLangs();
    relabelRunningApps();
    syncService();
    renderAppVersion();
    showHotkeys(lastStatus);
    syncAllHotkeyLabels();
    syncDemoHint();
    syncDemoLanguage();
    syncDemoStar();
    renderHistory();
    // The names of the language packs are translated text, so the list is drawn
    // again rather than relabelled in place.
    if (ocrStatus) renderOcrEngine(ocrStatus);
    if (offlineStatus) renderOfflinePack(offlineStatus);
    if (logStatus && developerMode) renderLog();
    els.devToggle.textContent = Glossy.i18n.t(developerMode ? "dev.exit" : $("devPrompt").hidden ? "dev.enter" : "dev.cancel");
    if (settings) {
      // A pick that is not saved yet keeps its place; one the engine does not
      // translate settles on the first language it does.
      els.targetLang.value = fillLanguages(els.targetLang.value || settings.targetLang);
      // A pick that is not saved yet keeps its place here too.
      fillSubtitleFields({
        subtitleSourceLang: els.subtitleSourceLang.value || settings.subtitleSourceLang,
        subtitleTargetLang: els.subtitleTargetLang.value || settings.subtitleTargetLang,
        subtitlePack: els.subtitlePack.value || settings.subtitlePack,
      });
    }
  }

  /** Re-labels the translation card, and rebuilds the language bar with it. */
  function syncDemoLanguage() {
    els.demoFrom.setAttribute("aria-label", Glossy.i18n.t("popup.sourceLang"));
    els.demoTo.setAttribute("aria-label", Glossy.i18n.t("popup.targetLang"));
    els.demoSwap.setAttribute("aria-label", Glossy.i18n.t("popup.swap"));
    if (!els.demoLangbar.hidden) showLanguages(demoResult);
  }

  /** Writes the stored settings into the window, keeping the keyboard. */
  function apply(next) {
    redrawing(() => drawSettings(next));
  }

  const voiceFields = [["en","En"],["zh","Zh"]];
  let voices = [];
  function drawVoices(next) {
    for (const [lang,suffix] of voiceFields) {
      const select = $("voice"+suffix);
      const value = next["voice"+suffix] || "";
      const names = voices.filter(([tag])=>tag===lang).map(([,name])=>name);
      const options = [new Option(Glossy.i18n.t("voice.auto"),""),
        ...names.map(name=>new Option(name,name))];
      if (value && !names.includes(value)) options.push(new Option(value+" · "+Glossy.i18n.t("voice.missing"),value));
      select.replaceChildren(...options);
      select.value=value;
    }
  }
  for (const [language,suffix] of voiceFields) {
    $("listen"+suffix).onclick=async()=>{
      const name=$("voice"+suffix).value;
      if(!voices.some(([tag])=>tag===language)) showToast(Glossy.i18n.t("voice.fallback"));
      try { await Glossy.invoke("preview_voice",{language,name,rate:Number(els.speechRate.value)}); }
      catch { showToast(Glossy.i18n.t("render.speakFailed")); }
    };
  }
  Glossy.invoke("speech_voices").then(rows=>{
    if(!Array.isArray(rows)) return;
    voices=rows;
    if(settings) drawVoices({voiceEn:$("voiceEn").value,voiceZh:$("voiceZh").value});
  }).catch(()=>{});

  function drawSettings(next) {
    settings = next;
    drawDocAction();
    localApiPanel.sync(next);
    glossaryPanel?.sync(next.glossary);
    proPanel.relabel();
    // What is on screen now is what is stored, so nothing here is waiting to be
    // written back any more.
    pickedService = false;
    pickedTarget = false;
    // The reader's own credentials come first: whether an entry of theirs is
    // filled in decides whether it is in the dropdown at all, and everything
    // that follows from the list of engines reads that.
    for(const [id,,endpoint] of Glossy.API_PROVIDERS){
      const api=next.apiProfiles?.['api-'+id]||{};
      document.querySelectorAll('[data-profile="api-'+id+'"] input[data-field]').forEach(input=>{
        if(document.activeElement!==input)input.value=api[input.dataset.field]||(input.dataset.field==='endpoint'?endpoint:'');
      });
    }
    const ready = Glossy.availableServices({...next, apiEnabled:{}});
    document.querySelectorAll("[data-api-enabled]").forEach(input=>{input.checked=next.apiEnabled?.[input.dataset.apiEnabled] ?? ready.includes(input.dataset.apiEnabled);});
    const api = next.apiBaidu || {};
    const chat = next.apiOpenai || {};
    els.apiBaiduAppId.value = api.appId || "";
    els.apiBaiduKey.value = api.apiKey || "";
    els.apiChatEndpoint.value = chat.endpoint || "";
    els.apiChatKey.value = chat.apiKey || "";
    els.apiChatModel.value = chat.model || "";
    if (document.activeElement !== els.apiChatParams && !paramsDraft) {
      els.apiChatParams.value = chat.extraParams || "";
    }
    readCredentials();
    fillServiceOptions();
    els.enabled.checked = !!next.enabled;
    els.triggerOnDrag.checked = !!next.triggerOnDrag;
    els.triggerOnDoubleClick.checked = !!next.triggerOnDoubleClick;
    els.ocrAutoTranslate.checked = !!next.ocrAutoTranslate;
    els.restoreClipboard.checked = !!next.restoreClipboard;
    els.showOriginal.checked = !!next.showOriginal;
    els.autostart.checked = !!next.autostart;
    els.minSelectionLen.value = String(numberOr(next.minSelectionLen, 2));
    ignored = normalizeIgnored(next.ignoredApps);
    sourceLangs = normalizeSourceLangs(next.sourceLangs);
    for (const row of HOTKEYS) {
      row.input.value = next[row.key] || "";
      row.saved = row.input.value;
    }
    // The confirmation key is a setting of its own, and one the window is
    // currently listening for: what came out of the file is what the box below
    // compares a keypress against.
    confirmKey = Glossy.keycombo.spec(next.confirmKey);
    els.theme.value = themeOr(next.theme);
    els.fontScale.value = String(pick(FONT_SCALES, next.fontScale, 100));
    els.popupWidth.value = String(pick(POPUP_SIZES, next.popupWidth, 356));
    els.popupOpacity.value = String(pick(OPACITIES, next.popupOpacity, 100));
    els.autoCloseSecs.value = String(pick(AUTO_CLOSE, next.autoCloseSecs, 0));
    els.closeAfterCopy.checked = !!next.closeAfterCopy;
    els.unitsEnabled.checked = next.unitsEnabled !== false;
    els.demoUnits.checked = els.unitsEnabled.checked;
    els.wordSentence.checked = !!next.wordSentence;
    els.sentencePairs.checked = !!next.sentencePairs;
    els.compactPopup.checked = !!next.compactPopup;
    motion.apply(next.disabledMotion);
    for (const box of effects) box.checked = !next.disabledMotion?.includes(box.dataset.motion);
    drawVoices(next);
    els.speechRate.value = String(pick(SPEECH_RATES, next.speechRate, 0));
    els.fallbackEnabled.checked = next.fallbackEnabled !== false;
    fallbackOrder = normalizeFallbackOrder(next.fallbackOrder);
    els.historyLimit.value = String(pick(HISTORY_LIMITS, next.historyLimit, 50));
    els.checkUpdates.checked = !!next.checkUpdates;
    ocrPacks = normalizePacks(next.ocrPacks);
    developerMode = !!next.developerMode;
    applyDeveloperMode();
    fillSubtitleFields(next);
    if (els.subtitleFontSize) {
      els.subtitleFontSize.value = String(Math.min(40, Math.max(13, Number(next.subtitleFontSize || 26))));
    }
    applyTheme(els.theme.value);
    renderPalettes();
    renderAccents();
    // The engine comes first: the two language lists are the languages it
    // takes, so what they offer depends on it.
    els.service.value = serviceOf(next);
    els.targetLang.value = fillLanguages(next.targetLang);
    els.uiLang.value = next.uiLang === "zh" || next.uiLang === "en" ? next.uiLang : "system";
    guideSeen = !!next.guideSeen;
    Glossy.i18n.set(els.uiLang.value);
    applyLanguage();
  }

  /** The recorded combinations, keyed the way the settings store them. */
  function hotkeyValues() {
    const values = {};
    for (const row of HOTKEYS) values[row.key] = row.saved;
    return values;
  }

  function collect() {
    const stored = settings || {};
    // The engine and the language it translates into are the card's to change
    // too, and this window may have missed that while it was hidden: what it
    // shows is only written back when the pick was made here.
    const service = pickedService ? els.service.value : serviceOf(stored);
    return {
      ...settings,
      ...hotkeyValues(),
      developerMode,
      enabled: els.enabled.checked,
      triggerOnDrag: els.triggerOnDrag.checked,
      triggerOnDoubleClick: els.triggerOnDoubleClick.checked,
      ocrAutoTranslate: els.ocrAutoTranslate.checked,
      restoreClipboard: els.restoreClipboard.checked,
      showOriginal: els.showOriginal.checked,
      autostart: els.autostart.checked,
      minSelectionLen: numberOr(els.minSelectionLen.value, 2),
      ignoredApps: ignored,
      sourceLangs: sourceLangs,
      theme: els.theme.value,
      palette: paletteOr(settings && settings.palette),
      accent: accentOr(settings && settings.accent),
      fontScale: numberOr(els.fontScale.value, 100),
      popupWidth: numberOr(els.popupWidth.value, 356),
      popupOpacity: numberOr(els.popupOpacity.value, 100),
      autoCloseSecs: numberOr(els.autoCloseSecs.value, 0),
      closeAfterCopy: els.closeAfterCopy.checked,
      // One field for one choice: which service translates. The file used to
      // spread it over four, and a file that still does is folded into this by
      // the backend's migration before it is read.
      service,
      unitsEnabled: els.unitsEnabled.checked,
      wordSentence: els.wordSentence.checked,
      sentencePairs: els.sentencePairs.checked,
      compactPopup: els.compactPopup.checked,
      disabledMotion: disabledMotion(),
      voiceEn: $("voiceEn").value, voiceZh: $("voiceZh").value,
      speechRate: numberOr(els.speechRate.value, 0),
      fallbackEnabled: els.fallbackEnabled.checked,
      fallbackOrder: fallbackOrder.slice(),
      historyLimit: numberOr(els.historyLimit.value, 50),
      checkUpdates: els.checkUpdates.checked,
      ocrPacks: ocrPacks.slice(),
      subtitleSourceLang: els.subtitleSourceLang.value || "auto",
      subtitleTargetLang: els.subtitleTargetLang.value || stored.subtitleTargetLang || "",
      subtitlePack: els.subtitlePack.value || stored.subtitlePack || "",
      subtitleFontSize: Math.min(40, Math.max(13, numberOr(els.subtitleFontSize.value, stored.subtitleFontSize || 26))),
      targetLang: pickedTarget ? els.targetLang.value : String(stored.targetLang || ""),
      uiLang: els.uiLang.value,
      // The credentials of the two entries of the reader's own, as the fields on
      // the service page hold them. The backend protects what it writes.
      apiProfiles: readProfiles(),
      apiEnabled: readApiEnabled(),
      apiBaidu: {
        appId: els.apiBaiduAppId.value.trim(),
        apiKey: els.apiBaiduKey.value.trim(),
      },
      apiOpenai: {
        endpoint: els.apiChatEndpoint.value.trim(),
        apiKey: els.apiChatKey.value.trim(),
        model: els.apiChatModel.value.trim(),
        extraParams: paramsDraft ? stored.apiOpenai?.extraParams || "" : els.apiChatParams.value.trim(),
      },
      guideSeen,
    };
  }

  /**
   * Writes the settings down. `announce` is off for a write the user did not
   * make — the guide recording that it was shown — where a toast would only be
   * a message about something they never asked for.
   */
  async function save(announce = true) {
    try {
      apply(await Glossy.invoke("save_settings", { settings: collect() }));
      if (announce) showSaved();
      await refreshStatus();
      // A change of the cap, or of nothing at all: the list stays right by
      // asking the backend what it remembers.
      await loadHistory();
    } catch (error) {
      showToast(Glossy.i18n.t("toast.saveFailed") + Glossy.errorMessage(error));
    }
  }

  function scheduleSave() {
    pending = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 180);
  }

  /**
   * Writes a change the debounce is still holding.
   *
   * The settings window is closed (and the window is hidden rather than
   * destroyed) as soon as the user is done, which happens well inside the 180ms
   * the debounce waits, so the last edit would be dropped without this.
   */
  function flushSave() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!pending) return;
    pending = false;
    save();
  }

  async function refreshStatus() {
    let status = null;
    try {
      status = await Glossy.invoke("capture_status");
    } catch (error) {
      setStatus("bad", Glossy.i18n.t("status.unavailable"), Glossy.errorMessage(error));
      return;
    }
    lastStatus = status;
    showHotkeys(status);
    // The switch says whether selection translation is on and the dot says
    // whether the hook behind it is running: a switch that is on with a hook
    // that is not is exactly the state worth seeing from the title bar.
    els.status.setAttribute("aria-checked", String(els.enabled.checked));
    const switchHint = Glossy.i18n.t("status.switch.title");
    if (!els.enabled.checked) {
      setStatus("off", Glossy.i18n.t("status.paused"), `${Glossy.i18n.t("status.paused.title")} · ${switchHint}`);
    } else if (status && status.hooked) {
      setStatus(
        "ok",
        Glossy.i18n.t("status.listening"),
        `${Glossy.i18n.t("status.listening.title")} · ${switchHint}`,
      );
    } else {
      setStatus(
        "bad",
        Glossy.i18n.t("status.hook"),
        `${(status && status.error) || Glossy.i18n.t("status.hook.title")} · ${switchHint}`,
      );
    }
  }

  const { showHotkeys, syncAllHotkeyLabels, startHotkey, cancelHotkey, recordHotkey, stopHotkey, setHotkeyHint } =
    Glossy.createShortcutPanel(HOTKEYS, () => lastStatus, showToast, scheduleSave, key => {
      confirmKey = key;
      syncDemoHint();
    });

  async function runDemo(value, forceRefresh = false) {
    const text = String(value || "").trim();
    if (!text) return;

    if (text !== highlighted().trim()) els.selectionHint.textContent = "";
    demoValue = text;
    demoOffline = els.service.value === "offline";
    demoResult = null;
    syncDemoStar();
    els.demoOpen.disabled = true;
    const mine = ++demoTicket;
    els.demoCard.hidden = false;
    els.demoHeadword.textContent = text;
    els.demoLangbar.hidden = true;
    Glossy.render.loading(els.demoResult);
    try {
      const result = await Glossy.invoke("translate_text", {
        text,
        offlineOnly: demoOffline,
        forceRefresh,
        sourceLang: demoPair.source === AUTO ? null : demoPair.source,
        targetLang: demoPair.target,
      });
      if (mine !== demoTicket) return;
      demoResult = result;
      demoOffline = result.provider === "offline";
      demoDetected = result.sourceLang || "";
      els.demoOpen.disabled = false;
      if (result.sourceText) els.demoHeadword.textContent = String(result.sourceText);
      showLanguages(result);
      refineDemo(result, mine);
    } catch (error) {
      if (mine !== demoTicket) return;
      Glossy.render.error(els.demoResult, Glossy.errorMessage(error), () => runDemo(text));
    }
  }

  /** Grows the demo card into the full word entry once the lookups have
      answered, the same way the floating popup does. */
  async function refineDemo(result, mine) {
    if (result.provider === "offline" || result.kind !== "word" || (result.phonetic && (result.meanings || []).length && result.example)) {
      drawDemo();
      return;
    }

    drawDemo(true);

    let details = null;
    try {
      details = await Glossy.invoke("word_details", {
        text: result.sourceText || demoValue,
        sourceLang: demoPair.source === AUTO ? null : demoPair.source,
        targetLang: result.targetLang || null,
      });
    } catch (error) {
      details = null;
    }
    if (mine !== demoTicket || !demoResult) return;

    demoResult = {
      ...demoResult,
      phonetic: demoResult.phonetic || (details && details.phonetic) || null,
      meanings: (demoResult.meanings || []).length
        ? demoResult.meanings
        : (details && details.meanings) || [],
      example: demoResult.example || (details && details.example) || null,
      synonyms: (demoResult.synonyms || []).length
        ? demoResult.synonyms
        : (details && details.synonyms) || [],
      forms: (demoResult.forms || []).length ? demoResult.forms : (details && details.forms) || [],
      context: demoResult.context || (details && details.context) || null,
    };
    // Do not replace a focused original while a correction is being typed.
    if (document.activeElement?.isContentEditable && els.demoResult.contains(document.activeElement)) {
      document.activeElement.addEventListener("blur", () => {
        if (mine === demoTicket && demoResult) drawDemo();
      }, { once: true });
    } else drawDemo();
  }

  function syncDemoStar() {
    const kept = !!demoResult && !!keptIn(demoResult);
    els.demoStar.hidden = !demoResult;
    els.demoStar.setAttribute("aria-pressed", String(kept));
    els.demoStar.title = Glossy.i18n.t(kept ? "popup.unstar" : "popup.star");
    els.demoStar.setAttribute("aria-label", els.demoStar.title);
  }

  function syncDemoHistory() {
    for (const arrow of els.demoResult.querySelectorAll(".history-step[data-step]")) {
      arrow.disabled = !historyNeighbor(demoResult, Number(arrow.dataset.step));
    }
  }

  function stepDemoHistory(direction) {
    const entry = historyNeighbor(demoResult, direction);
    if (!entry) return;
    demoTicket++;
    demoResult = entry.result;
    demoOffline = demoResult.provider === "offline";
    demoValue = demoResult.sourceText;
    demoDetected = demoResult.sourceLang || "";
    demoPair = { source: AUTO, target: demoResult.targetLang || null };
    els.demoHeadword.textContent = demoValue;
    showLanguages(demoResult);
    drawDemo();
  }

  function openServicePicker() {
    els.demoService.focus();
    try {
      els.demoService.showPicker?.();
    } catch {
      // The focused select remains usable on older WebView versions.
    }
  }

  function drawDemo(pending = false) {
    syncDemoStar();
    const ticket = demoTicket;
    Glossy.render.result(els.demoResult, demoResult, {
      showOriginal: els.showOriginal.checked,
      compact: els.compactPopup.checked,
      pending,
      confirmKey,
      onRetranslate: (text) => {
        if (ticket !== demoTicket) return;
        if (els.demoText.value.trim() === demoValue) els.demoText.value = text;
        runDemo(text);
      },
      onHistory: Number(els.historyLimit.value) > 0 ? stepDemoHistory : null,
      onChooseService: openServicePicker,
      onRefresh: () => runDemo(demoValue, true),
      onRead: () => Glossy.invoke("reading_open", { result: demoResult }).catch((error) => showToast(Glossy.errorMessage(error))),
      onUpdate: () => els.updatePage.click(),
    });
    syncDemoHistory();
  }

  els.demoStar.innerHTML = STAR_ICON;
  els.demoStar.addEventListener("click", async () => {
    if (!demoResult || els.demoStar.disabled) return;
    els.demoStar.disabled = true;
    try {
      await toggleKept(demoResult);
    } finally {
      els.demoStar.disabled = false;
    }
  });
  els.demoShot.addEventListener("click", () => els.ocrRun.click());
  els.demoOpen.addEventListener("click", () => openDemoPopup(demoValue, demoResult));

  function openDemoPopup(text, result) {
    if (!text) return;
    Glossy.invoke("show_popup", { text, result }).catch((error) => showToast(Glossy.errorMessage(error)));
  }

  /** Label of the entry that hands the source language over to the provider. */
  function autoLabel() {
    const name = Glossy.languageName(demoDetected);
    const label = Glossy.i18n.t("popup.autoDetected");
    return name ? `${label} · ${name}` : label;
  }

  /**
   * Rebuilds one language dropdown from the languages the chosen engine
   * translates, and settles on the wanted value while it is one of them: on
   * "detect it" (the source bar) or on the first language the engine takes (the
   * target bar) otherwise.
   *
   * A code the shared list never had (a language the provider detected) is kept
   * as an extra entry, because it did not come from the menu.
   */
  function fillLanguageSelect(select, selected, withAuto, service = els.service.value) {
    const codes = Glossy.languagesFor(service);
    if (
      selected &&
      selected !== AUTO &&
      codes.indexOf(selected) === -1 &&
      LANGUAGES.indexOf(selected) === -1
    ) {
      codes.unshift(selected);
    }

    select.innerHTML = "";
    if (withAuto) {
      const option = document.createElement("option");
      option.value = AUTO;
      option.textContent = autoLabel();
      select.appendChild(option);
    }
    codes.forEach((code) => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = Glossy.languageName(code);
      select.appendChild(option);
    });
    const wanted = selected && codes.indexOf(selected) !== -1;
    select.value = wanted ? selected : withAuto ? AUTO : codes[0];
  }

  /** Reflects the pair of the current result in the language bar. */
  function showLanguages(result) {
    const target = demoPair.target || (result && result.targetLang) || "";
    if (!target) {
      els.demoLangbar.hidden = true;
      return;
    }
    fillLanguageSelect(els.demoFrom, demoPair.source, true);
    fillLanguageSelect(els.demoTo, target, false);
    els.demoLangbar.hidden = false;
  }

  /** Back to "detect the source and use the configured target". */
  function resetDemoLanguages() {
    demoPair = { source: AUTO, target: null };
    demoDetected = "";
  }

  /** Drops the demo languages the chosen engine does not translate, the same
      way the popup's bar does when the engine is switched under it. */
  function dropUnservedPair() {
    const unserved = (code) =>
      !!code && code !== AUTO && !Glossy.servesLanguage(els.service.value, code);
    if (unserved(demoPair.source)) demoPair.source = AUTO;
    if (unserved(demoPair.target)) demoPair.target = null;
  }

  /**
   * Remembers the language the card is translated into, so the next selection
   * starts from it rather than from the target the settings hold.
   */
  function rememberTarget(code) {
    if (!code || code === AUTO) return;
    Glossy.invoke("set_target_lang", { code }).catch((error) => {
      console.warn("glossy: could not remember the target language", error);
    });
  }

  /** Reverse-translates the card: the translation becomes the new selection. */
  function swapDemo() {
    if (!demoResult || !demoResult.translation) return;
    const value = String(demoResult.translation).trim();
    if (!value) return;

    const source = demoPair.source === AUTO ? demoResult.sourceLang : demoPair.source;
    const target = demoPair.target || demoResult.targetLang;
    demoPair = { source: target || AUTO, target: source || null };
    demoDetected = "";
    runDemo(value);
  }

  /** Only the input selection belongs to a text translation. */
  function highlighted() {
    const start = els.demoText.selectionStart;
    const end = els.demoText.selectionEnd;
    if (typeof start === "number" && typeof end === "number" && end > start) {
      return els.demoText.value.slice(start, end);
    }
    return "";
  }

  function translateHighlighted() {
    const picked = highlighted().trim();
    if (!picked) {
      els.selectionHint.textContent = "";
      return;
    }
    els.selectionHint.textContent = picked.length > 42 ? picked.slice(0, 42) + "…" : picked;
    // A brand new selection starts from the configured languages again, exactly
    // like the popup does for every captured selection.
    resetDemoLanguages();
    runDemo(picked);
  }

  /** Draws the card again, so a units or a language change lands on the spot. */
  function refreshDemo() {
    // Keep the input, but never resubmit a previous offline selection when
    // switching providers. Only a new user action may submit it online.
    if (demoOffline && els.service.value !== "offline") {
      const input = els.demoText.value;
      clearDemo();
      els.demoText.value = input;
      return;
    }
    if (demoValue) runDemo(demoValue);
  }

  /**
   * The translate area carries its own units switch. Both switches write the one
   * setting, so each mirrors the other. The backend attaches the conversions
   * from the settings it holds, so the write is awaited before the card is
   * redrawn — the conversions of the old switch would otherwise come back.
   */
  async function setUnits(enabled) {
    els.unitsEnabled.checked = enabled;
    els.demoUnits.checked = enabled;
    clearTimeout(saveTimer);
    saveTimer = 0;
    pending = false;
    await save();
    refreshDemo();
  }

  /** Empties the box and takes the card away. */
  function clearDemo() {
    // A translation still in flight must not draw into the emptied card.
    demoTicket += 1;
    demoValue = "";
    demoOffline = false;
    demoResult = null;
    demoDetected = "";
    resetDemoLanguages();
    els.demoText.value = "";
    els.demoText.parentElement.querySelector(".text-cleanup")?.dispatchEvent(new Event("cleanup-reset"));
    els.demoCard.hidden = true;
    els.demoHeadword.textContent = "";
    els.demoResult.innerHTML = "";
    els.demoLangbar.hidden = true;
    els.selectionHint.textContent = "";
  }

  els.triggerOnDrag.addEventListener("change", syncSelectionSwitch);
  els.triggerOnDoubleClick.addEventListener("change", syncSelectionSwitch);
  els.enabled.addEventListener("change", () => setEnabled(els.enabled.checked));
  els.status.addEventListener("click", () => setEnabled(!els.enabled.checked));
  els.guideClose.addEventListener("click", closeGuide);
  els.guideAgain.addEventListener("click", openGuide);
  els.guidePlay.addEventListener("click", () => {
    guidePlaying = !guidePlaying;
    renderGuide();
  });
  els.guideBack.addEventListener("click", () => showGuideStep(guideIndex - 1, false));
  els.guideNext.addEventListener("click", () => {
    if (guideIndex === GUIDE_SCENES.length - 1) closeGuide();
    else showGuideStep(guideIndex + 1, false);
  });
  GUIDE_STEPS.forEach((step, index) => {
    step.addEventListener("click", () => showGuideStep(index, false));
  });
  // A window behind the notification area spends most of its life hidden, and
  // nothing on screen is worth a loop nobody can see. What the reader stopped
  // is remembered: coming back to the front starts it again only if it was
  // playing when the window went away.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) els.guide.dataset.playing = "false";
    else renderGuide();
  });
  els.uiLang.addEventListener("change", () => {
    Glossy.i18n.set(els.uiLang.value);
    applyLanguage();
    scheduleSave();
  });
  els.service.addEventListener("change", () => chooseService(els.service.value));
  els.ignoredRunning.addEventListener("change", () => {
    const picked = els.ignoredRunning.value;
    els.ignoredRunning.value = "";
    if (!picked) return;
    addIgnored(picked);
    renderIgnored();
    scheduleSave();
  });
  els.ignoredAdd.addEventListener("click", () => {
    const value = els.ignoredInput.value.trim();
    if (!value) return;
    addIgnored(value);
    els.ignoredInput.value = "";
    renderIgnored();
    scheduleSave();
  });
  els.ignoredInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    els.ignoredAdd.click();
  });
  els.sourceLangsAdd.addEventListener("change", () => {
    const code = els.sourceLangsAdd.value;
    els.sourceLangsAdd.value = "";
    if (!addSourceLang(code)) return;
    renderSourceLangs();
    scheduleSave();
  });
  els.sourceLangsClear.addEventListener("click", () => {
    if (!sourceLangs.length) return;
    sourceLangs = [];
    renderSourceLangs();
    scheduleSave();
  });
  els.ignoredPick.addEventListener("click", async () => {
    try {
      await Glossy.invoke("pick_app");
      showToast(Glossy.i18n.t("ignored.picking"));
    } catch (error) {
      showToast(Glossy.errorMessage(error));
    }
  });
  Glossy.listen("glossy://picked-app", (event) => {
    const payload = (event && event.payload) || {};
    const name = payload.name || "";
    if (!name) {
      showToast(Glossy.i18n.t("ignored.notFound"));
      return;
    }
    addIgnored(name);
    renderIgnored();
    scheduleSave();
    showToast(Glossy.i18n.t("ignored.picked", name));
  });
  els.theme.addEventListener("change", () => {
    applyTheme(els.theme.value);
    scheduleSave();
  });
  // The two entries of the reader's own: what they need is typed here, and an
  // entry joins the list of engines the moment it is complete.
  [
    els.apiBaiduAppId,
    els.apiBaiduKey,
    els.apiChatEndpoint,
    els.apiChatKey,
    els.apiChatModel,
  ].forEach((field) => field.addEventListener("input", () => setCredentials()));
  document.querySelectorAll("[data-api-enabled]").forEach(input=>input.addEventListener("change",()=>setCredentials()));
  document.querySelectorAll('[data-profile] input').forEach(input=>input.addEventListener("input",()=>setCredentials()));
  document.querySelectorAll('.provider-console').forEach(button=>button.addEventListener("click",()=>Glossy.invoke("open_provider_platform",{provider:button.dataset.provider}).catch(error=>showToast(Glossy.errorMessage(error)))));
  // Keep incomplete JSON on screen without changing live requests.
  let paramsDraft = false;
  function validateChatParams() {
    const raw = els.apiChatParams.value.trim();
    const t = Glossy.i18n.t;
    let message = "";
    try {
      const params = JSON.parse(raw || "{}");
      if (!params || typeof params !== "object" || Array.isArray(params)) {
        message = t("api.paramsInvalid");
      } else {
        const reserved = ["model", "messages", "stream", "api_key", "apiKey", "authorization"]
          .find(key => Object.hasOwn(params, key));
        if (reserved) message = t("api.paramsReserved").replace("{0}", reserved);
        else if (params.temperature != null && !Number.isFinite(params.temperature)) {
          message = t("api.paramsTemperature");
        }
      }
    } catch {
      message = t("api.paramsInvalid");
    }
    paramsDraft = Boolean(message);
    els.apiChatParams.setAttribute("aria-invalid", String(paramsDraft));
    $("apiParamsError").textContent = message;
    $("apiParamsError").hidden = !paramsDraft;
  }
  els.apiChatParams.addEventListener("input", () => {
    validateChatParams();
    if (!paramsDraft) scheduleSave();
  });
  const accentCustom = $("accentCustom");
  if (accentCustom) {
    // The system's picker fires `input` while it is being dragged, so a colour
    // is previewed live and only the last one is written, by the same debounced
    // save every other setting uses.
    accentCustom.addEventListener("input", () => chooseAccent(accentCustom.value));
  }
  // The engine and the target language can be picked from the card as well, so
  // a change made here is recorded as this screen's own choice.
  els.targetLang.addEventListener("change", () => {
    pickedTarget = true;
  });
  [
    els.targetLang,
    els.restoreClipboard,
    els.showOriginal,
    els.autostart,
    els.minSelectionLen,
    els.fontScale,
    els.popupWidth,
    els.popupOpacity,
    els.autoCloseSecs,
    els.closeAfterCopy,
    els.unitsEnabled,
    els.wordSentence,
    els.sentencePairs,
    els.compactPopup,
    els.speechRate, $("voiceEn"), $("voiceZh"),
    els.fallbackEnabled,
    els.historyLimit,
    els.checkUpdates,
    els.ocrAutoTranslate,
    els.subtitleSourceLang,
    els.subtitleTargetLang,
    els.subtitlePack,
  ].forEach((element) => {
    element.addEventListener("change", scheduleSave);
  });
  // Registered after the loop, so the mirror of the area's switch runs with it.
  els.unitsEnabled.addEventListener("change", () => setUnits(els.unitsEnabled.checked));
  els.fallbackEnabled.addEventListener("change", renderFallbackOrder);
  els.compactPopup.addEventListener("change", () => {
    if (demoResult) drawDemo();
  });
  els.showOriginal.addEventListener("change", () => {
    if (demoResult) drawDemo();
  });

  els.historySearch.addEventListener("input", renderHistory);
  els.historyClear.addEventListener("click", clearHistory);

  els.vocabularySearch.addEventListener("input", renderVocabulary);
  els.vocabularyClear.addEventListener("click", clearVocabulary);
  $("vocabularyExport").addEventListener("click", () => transferVocabulary("export"));
  $("vocabularyImport").addEventListener("click", () => transferVocabulary("import"));
  els.vocabularyHide.addEventListener("change", () => {
    // Turning the test on hides everything again, including what an earlier run
    // had already given away.
    if (els.vocabularyHide.checked) revealedWords.clear();
    renderVocabulary();
  });

  // The hotkey fields record instead of taking typed text: a combination has to
  // be spelled the way the backend reads it back, and a recorder cannot typo one.
  for (const row of HOTKEYS) {
    row.input.addEventListener("focus", () => startHotkey(row));
    row.input.addEventListener("keydown", (event) => {
      if (row.recording) recordHotkey(row, event);
      else if (event.key === "Enter" || event.key === " ") startHotkey(row);
    });
    row.input.addEventListener("blur", (event) => {
      // Clicking the two buttons beside the field is not leaving it.
      if (event.relatedTarget === row.record || event.relatedTarget === row.clear) return;
      if (row.recording) cancelHotkey(row);
    });
    row.record.addEventListener("click", () => {
      if (row.recording) cancelHotkey(row);
      else startHotkey(row);
    });
    // A combination the window handles itself has nothing to be cleared to: the
    // field is always holding one, so it has no clear button.
    if (!row.clear) continue;
    row.clear.addEventListener("click", () => {
      row.saved = "";
      stopHotkey(row);
      setHotkeyHint(row, "", Glossy.i18n.t("hotkey.none"));
      scheduleSave();
    });
  }
  // Clicking away from the window takes the keyboard with it, and a recording
  // that cannot see the keys any more would sit there waiting forever.
  window.addEventListener("blur", () => {
    for (const row of HOTKEYS) if (row.recording) cancelHotkey(row);
  });

  els.updateCheck.addEventListener("click", () => checkForUpdate(true));
  els.updateInstall.addEventListener("click", installUpdate);

  // The address is opened by the backend, which knows the one page it may open:
  // left to itself the click would navigate this window away from the settings.
  els.updatePage.addEventListener("click", async (event) => {
    event.preventDefault();
    try {
      await Glossy.invoke("open_releases_page");
    } catch (error) {
      showToast(Glossy.i18n.t("update.pageFailed") + Glossy.errorMessage(error));
    }
  });

  // The screenshot is taken by the backend, which also owns the overlay the
  // region is drawn on; this window only starts it.
  $("ocrCopyRun").addEventListener("click", async () => {
    try { await Glossy.invoke("ocr_copy_start"); } catch (error) { showToast(Glossy.errorMessage(error)); }
  });
  els.ocrRun.addEventListener("click", async () => {
    try {
      await Glossy.invoke("ocr_start");
    } catch (error) {
      showToast(Glossy.errorMessage(error));
    }
  });

  // The subtitle reading asks for its two rectangles itself, so this only asks
  // for the first one: whether there is a reading to stop is asked for, because
  // the reading lives in the process and outlives this page.
  els.subtitleRun.addEventListener("click", async () => {
    try {
      await Glossy.invoke("subtitle_start");
      subtitleAskedAt = Date.now();
      subtitleRunning = false;
      drawSubtitleState();
    } catch (error) {
      showToast(Glossy.errorMessage(error));
    }
  });

  // The boxes are moved on the screen rather than here, so this only asks for
  // them: with nothing picked yet the same command asks for the two rectangles,
  // which is what the reading itself asks for.
  els.subtitleAdjust.addEventListener("click", async () => {
    try {
      await Glossy.invoke("subtitle_edit_start");
    } catch (error) {
      showToast(Glossy.errorMessage(error));
    }
  });

  els.subtitleStop.addEventListener("click", async () => {
    // A pick that is still being made is cancelled as well: stopping has to
    // work from the moment the first rectangle is asked for.
    try {
      await Glossy.invoke("ocr_cancel");
      await Glossy.invoke("subtitle_stop");
    } catch (error) {
      showToast(Glossy.errorMessage(error));
    }
    subtitleAskedAt = 0;
    subtitleRunning = false;
    drawSubtitleState();
  });

  async function attempts() {
    const left = await Glossy.invoke("dev_remaining").catch(() => null);
    $("devGate").hidden = !left;
    $("devWarning").textContent = Glossy.i18n.t("dev.warning", left);
    return left;
  }
  attempts();
  async function changeSession(token) {
    if (els.devToggle.disabled) return;
    els.devToggle.disabled = $("devVerify").disabled = els.dataToken.disabled = true;
    els.dataToken.value = "";
    $("devError").textContent = Glossy.i18n.t("dev.wait");
    try {
      developerMode = await Glossy.invoke("dev_session", { token });
      $("devPrompt").hidden = true;
      applyDeveloperMode();
    } catch (error) {
      const left = await attempts();
      const message = Glossy.i18n.t(left === null ? "dev.storage" : left === 0 ? "dev.exhausted" :
        ["dev.refused","dev.closed","dev.storage","dev.noToken"].includes(String(error)) ? String(error) : "dev.unreadable");
      $("devError").textContent = message;
      if (!left || token === null) showToast(message);
    } finally {
      els.devToggle.disabled = $("devVerify").disabled = els.dataToken.disabled = false;
    }
  }
  els.devToggle.addEventListener("click", () => {
    if (developerMode) return changeSession(null);
    $("devPrompt").hidden = !$("devPrompt").hidden;
    $("devError").textContent = els.dataToken.value = "";
    els.devToggle.textContent = Glossy.i18n.t($("devPrompt").hidden ? "dev.enter" : "dev.cancel");
    if (!$("devPrompt").hidden) {
      attempts();
      els.dataToken.focus();
    }
  });
  $("devVerify").addEventListener("click", () => changeSession(els.dataToken.value.trim()));
  els.dataToken.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing && !event.repeat) $("devVerify").click();
  });
  $("openDiagnostics").addEventListener("click", () => {
    if (!developerMode) return;
    showPage("backup");
    $("page-backup").lastElementChild.scrollIntoView({ block: "start" });
  });
  $("copyDiagnostics").addEventListener("click", async () => {
    if (!developerMode) return;
    // Exclude text, logs, tokens, credentials and device IDs.
    const summary = {
      version: buildVersion,
      selection: els.enabled.checked,
      hooked: lastStatus?.hooked ?? null,
      language: els.uiLang.value,
      service: els.service.value,
      popupWidth: els.popupWidth.value,
      fontScale: els.fontScale.value,
      displayScale: window.devicePixelRatio,
    };
    try {
      const copied = await Glossy.invoke("copy_text", { text: JSON.stringify(summary, null, 2) });
      showToast(Glossy.i18n.t(copied ? "render.copied" : "dev.copyFailure"));
    } catch {
      showToast(Glossy.i18n.t("dev.copyFailure"));
    }
  });
  $("projectLink").addEventListener("click", () => openProject(false));
  for (const button of document.querySelectorAll(".sponsor-link")) {
    motion.sponsor(button, () => openProject(true));
  }
  $("openResources").addEventListener("click", () => showPage("resources"));
  async function openProject(sponsor) {
    try {
      await Glossy.invoke("open_project", { sponsor });
    } catch {
      showToast(Glossy.i18n.t("brand.failed"));
    }
  }

  /* ---- What the deployment says about its own counters ------------------- */

  /** Answers this page knows how to say, rather than one sentence for all. */
  const DATA_PROBLEMS = ["dev.locked", "dev.noToken", "dev.refused", "dev.closed", "dev.unreadable"];

  /** A number as the interface writes totals: grouped, with no decimals. */
  function count(value) {
    return Number(value || 0).toLocaleString();
  }

  /** The moment a report was written, in this machine's own time. */
  function readAt(iso) {
    const at = new Date(String(iso || ""));
    return Number.isNaN(at.getTime()) ? String(iso || "") : at.toLocaleString();
  }

  /** Says what the page is doing, or why it could not do it. */
  function setDataState(key, tone) {
    els.dataState.textContent = key ? Glossy.i18n.t(key) : "";
    els.dataState.removeAttribute("data-tone");
    if (tone) els.dataState.setAttribute("data-tone", tone);
  }

  /**
   * One line per row of a busiest list.
   *
   * The last row of a long list carries no id and a count instead: the server
   * rolls its tail into one line rather than dropping it, so that the lines add
   * up to the total printed above them. What that line is called is said here.
   */
  function fillBusiest(box, titleKey, rows) {
    box.innerHTML = "";
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) return;
    const title = document.createElement("p");
    title.className = "hint";
    title.textContent = Glossy.i18n.t(titleKey);
    box.appendChild(title);
    list.forEach((row) => {
      const line = document.createElement("p");
      line.className = "hint path";
      const name = row.id || Glossy.i18n.t("data.rolled", count(row.rolled));
      line.textContent = Glossy.i18n.t("data.row", name, count(row.chars), count(row.requests));
      box.appendChild(line);
    });
  }

  /** Writes one report into the page. */
  function renderDevReport(report) {
    const day = String((report && report.day) || "");
    const today = (report && report.today) || {};
    const readings = (report && report.readings) || {};
    const rate = today.rate || {};

    els.dataWhen.textContent = Glossy.i18n.t(
      "data.generatedAt",
      day,
      readAt(report.generatedAt),
    );
    els.dataToday.textContent = Glossy.i18n.t("data.todayNoLimit", count(today.chars), count(today.requests));
    els.dataWho.textContent = Glossy.i18n.t(
      "data.who",
      count(today.installations),
      count(today.addresses),
    );
    els.dataRate.textContent = Glossy.i18n.t("data.rate", count(rate.requests));
    fillBusiest(els.dataInstallations, "data.busiestInstallations", today.busiestInstallations);
    fillBusiest(els.dataAddresses, "data.busiestAddresses", today.busiestAddresses);
    els.dataReadings.textContent = Glossy.i18n.t("data.readingsNoLimit", count(readings.total), count(readings.installations));

    els.dataBody.hidden = false;
    els.dataCopy.hidden = false;
  }

  /** The Rust session supplies the verified credential. */
  async function readDevReport() {
    if (!developerMode || els.dataRead.disabled) return;
    const generation = reportGeneration;
    els.dataRead.disabled = true;
    setDataState("data.reading");
    try {
      const report = await Glossy.invoke("dev_stats");
      if (!developerMode || generation !== reportGeneration) return;
      devReport = report;
      setDataState("");
      renderDevReport(report);
    } catch (error) {
      if (generation !== reportGeneration) return;
      if (["dev.refused","dev.closed","dev.locked"].includes(String(error))) {
        developerMode = false;
        applyDeveloperMode();
        return;
      }
      devReport = null;
      els.dataBody.hidden = true;
      els.dataCopy.hidden = true;
      const key = String(Glossy.errorMessage(error) || "");
      setDataState(DATA_PROBLEMS.indexOf(key) === -1 ? "data.failed" : key, "bad");
    } finally {
      els.dataRead.disabled = false;
    }
  }

  els.dataRead.addEventListener("click", () => readDevReport());

  els.dataCopy.addEventListener("click", async () => {
    if (!devReport) return;
    try {
      const copied = await Glossy.invoke("copy_text", { text: JSON.stringify(devReport, null, 2) });
      showToast(Glossy.i18n.t(copied ? "data.copied" : "dev.copyFailure"));
    } catch (error) {
      showToast(Glossy.errorMessage(error));
    }
  });

  // The recognition engine the screenshot translation runs on: the page can
  // download it or take it off the disk, and it follows a download started
  // anywhere else — the first-use prompt in the popup, for instance.
  els.ocrEngineDownload.addEventListener("click", downloadOcrEngine);
  els.ocrEngineRemove.addEventListener("click", removeOcrEngine);
  els.ocrPackList.addEventListener("click", (event) => {
    const button = event.target.closest ? event.target.closest(".pack-action") : null;
    if (!button) return;
    if (button.dataset.act === "download") downloadPack(button.dataset.pack);
    else removePack(button.dataset.pack);
  });
  Glossy.listen("glossy://ocr-model", (event) => {
    if (!ocrEngineVisible()) return;
    renderOcrEngine(event && event.payload);
  });

  // The offline translation pack: the same two buttons, on the same page.
  els.offlineDownload.addEventListener("click", () => downloadOfflinePack(""));
  els.offlineRemove.addEventListener("click", () => removeOfflinePack(""));
  els.offlinePairList.addEventListener("click", (event) => {
    const button = event.target.closest ? event.target.closest(".pack-action") : null;
    if (!button) return;
    if (button.dataset.act === "download") downloadOfflinePack(button.dataset.pair);
    else removeOfflinePack(button.dataset.pair);
  });
  Glossy.listen("glossy://offline-model", (event) => {
    if (!ocrEngineVisible()) return;
    renderOfflinePack(event && event.payload);
  });

  // Only the explicit quote action sends the file to Baidu.
  const DOCUMENT_KEY = "glossy.document";
  function setupDocumentPage() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(DOCUMENT_KEY)); } catch {}
    refreshDocumentLanguages(saved?.from, saved?.to);
    drawDocAction();
  }
  function refreshDocumentLanguages(from, to) {
    fillLanguageSelect(els.documentFrom, from || els.documentFrom.value || AUTO, true, "cloud-baidu");
    fillLanguageSelect(els.documentTo, to || els.documentTo.value || els.targetLang.value, false, "cloud-baidu");
    els.documentSwap.setAttribute("aria-label", Glossy.i18n.t("popup.swap"));
  }
  function rememberDocument() {
    resetDocAction();
    try {
      localStorage.setItem(DOCUMENT_KEY, JSON.stringify({ from: els.documentFrom.value, to: els.documentTo.value }));
    } catch {}
  }
  els.documentFrom.onchange = els.documentTo.onchange = rememberDocument;
  els.documentSwap.onclick = () => {
    const from = els.documentFrom.value, to = els.documentTo.value;
    refreshDocumentLanguages(to, from === AUTO ? (to === "en" ? "zh-CN" : "en") : from);
    rememberDocument();
  };
  let currentFile = null;
  const docText = (zh, en) => Glossy.i18n.language() === "zh" ? zh : en;
  let docJob = {};
  function resetDocAction() {
    docJob = {};
    drawDocAction();
  }
  function drawDocAction() {
    const t = docText, button = $("documentRun");
    $("docCredit").textContent=t("个人额度","Cloud credits");
    $("docCredit").hidden=!!currentFile;
    const blocked = settings?.service === "offline" ? t("请切换到在线服务后再翻译文档。", "Switch to an online service to translate documents.")
      : currentFile && (!currentFile.size || currentFile.size > 3145728) ? t("请选择非空文件，大小不超过 3 MiB。", "Choose a non-empty file up to 3 MiB.")
      : els.documentFrom.value === els.documentTo.value ? t("请选择不同的语言。", "Select different languages.") : "";
    $("docProgress").textContent = blocked || docJob.note || "";
    for (const control of [els.documentFrom, els.documentTo, els.documentSwap, els.documentPick, $("docClear")]) control.disabled = !!docJob.busy;
    button.disabled = !!blocked || !currentFile || !!docJob.busy || !!docJob.stop;
    button.textContent = docJob.ready ? t("下载译文", "Download translation")
      : docJob.task || docJob.poll ? t("查询进度", "Check status")
      : docJob.stop ? t("提交状态未知", "Submission unconfirmed")
      : docJob.quote ? t("确认翻译", "Confirm translation")
      : Glossy.i18n.t("document.pending");
  }
  $("docCredit").onclick = () => Glossy.credit.open();
  $("documentRun").onclick = async () => {
    const job = docJob, t = docText;
    if ($("documentRun").disabled || job.busy || !currentFile) return;
    const from = els.documentFrom.value, to = els.documentTo.value;
    const call = (action, id = "", content = "") => Glossy.invoke("document_baidu", {
      action, from, to, id, content, name: currentFile.name,
    });
    job.busy = true;
    drawDocAction();
    try {
      if (job.ready) {
        try {
          await Glossy.invoke("open_document_download");
          job.note = t("已请求打开浏览器。如未开始下载，请再次点击。", "Check your browser. Click again if the download did not start.");
        } catch {
          job.note = t("无法打开浏览器，请检查默认浏览器设置后重试。", "Check your default browser settings and try again.");
        }
        return;
      }
      if (job.quote) {
        job.note = t("正在提交翻译…", "Submitting translation…");
        job.stop = true; // Unknown submission outcome must never trigger automatic resubmission.
        drawDocAction();
        job.task = (await call("translate", job.quote)).id;
        job.stop = false;
        job.quote = null;
      } else if (!job.task && !job.poll) {
        job.note = t("正在上传文件…", "Uploading…");
        drawDocAction();
        const bytes = await localData(currentFile);
        if (job !== docJob) return;
        job.poll = (await call("upload", "", bytes)).id;
      }
      for (let attempt = 0; attempt < 30; attempt++) {
        if (job !== docJob) return;
        job.note = job.task ? t("正在翻译，离开或移除文件不会取消百度任务。", "Translating. Removing the file will not cancel the Baidu job.") : t("正在统计字数…", "Counting characters…");
        drawDocAction();
        await new Promise(resolve => setTimeout(resolve, 2000));
        if (job !== docJob) return;
        const result = job.task ? await call("result", job.task) : await call("quote", job.poll);
        if (result.pending) continue;
        if (job.task) {
          job.ready = result.ready;
          job.note = t("译文已生成，请及时下载。", "Translation ready. Download it soon.");
        } else {
          if (result.amount !== 0 || !Number.isSafeInteger(result.chars) || result.chars <= 0) throw "ai.quota";
          job.quote = job.poll;
          job.poll = null;
          job.note = t("本次将扣减文档额度 ", "Document credits required: ") + result.chars.toLocaleString() + t(" 字。", " characters.");
        }
        return;
      }
      job.note = t("任务仍在处理中，稍后可继续查询。", "Still processing. Check again later.");
    } catch (error) {
      const code = String(error);
      documentError(job, code);
    } finally {
      job.busy = false;
      if (job === docJob) drawDocAction();
    }
  };
  function documentError(job, code) {
    const t = docText;
    const provider = /^ai\.baidu\.(\d{4,8})$/.exec(code)?.[1];
    if (code==="ai.docFailed") {
      job.task=null;
      job.note=t("文档翻译失败，个人额度已退回。","Translation failed. Document credits returned.");
      return;
    }
    const credit = Glossy.credit.explanation(code);
    if (credit || provider || code === "ai.quota" || code === "ai.disabled") job.stop = false;
    if (["20100","20101","70205"].includes(provider)) job.quote = job.poll = job.task = null;
    const reason = {
      10001: t("文件信息不完整，请重新选择文件。","Reselect the file. Some details are missing."),
      10004: t("请求过于频繁，请稍后再试。","Too many requests. Try again later."),
      20100: t("字数统计已过期，请重新上传。","Character count expired. Upload again."),
      20101: t("任务已过期。","This task has expired."),
      20102: t("文件格式不受支持。","Unsupported file format."),
      20105: t("请先解除文档密码保护。","Remove document password protection first."),
      70207: t("没有找到文字，请尝试截图翻译。","No text found. Try screenshot translation."),
    };
    job.note = credit || (provider ? (reason[provider] || t("文档处理失败。","Document processing failed.")) + " (Baidu " + provider + ")"
      : code === "ai.quota" ? t("文档额度不足或无法核实，未提交翻译。", "Unable to verify available credits. Translation not submitted.")
      : code === "ai.disabled" ? t("文档翻译暂未开放。", "Document translation is not enabled.")
      : job.stop ? t("暂时无法确认是否提交成功。请先查看个人额度记录，避免重复提交。", "Submission unconfirmed. Check your credit history before trying again.")
      : t("暂时无法处理文档，请稍后再试。","Unable to process the document. Try again later."));
  }
  function resetDocument() {
    currentFile = null;
    resetDocAction();
    $("docSelection").hidden = true;
    $("docName").textContent = els.documentState.textContent = "";
    delete els.documentDrop.dataset.selected;
  }
  function localData(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = reader.onabort = () => reject(new Error("document.unreadable"));
      reader.readAsDataURL(file);
    });
  }
  function openDocument(file) {
    if (!file || docJob.busy) return;
    resetDocument();
    $("docSelection").hidden = false;
    const ext = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
    $("docName").textContent = file.name + " · " + Math.ceil(file.size / 1024) + " KiB";
    if (!ext || !els.documentFile.accept.split(",").includes(ext)) {
      els.documentState.textContent = Glossy.i18n.t("document.format54");
      return;
    }
    currentFile = file;
    els.documentDrop.dataset.selected = "true";
    drawDocAction();
  }
  $("docClear").onclick = resetDocument;
  els.documentPick.onclick = () => els.documentFile.click();
  els.documentFile.onchange = () => {
    const file = els.documentFile.files[0];
    if (file) openDocument(file);
    els.documentFile.value = "";
  };
  for (const type of ["dragover", "drop"]) window.addEventListener(type, event => event.preventDefault());
  els.documentDrop.ondragover = () => { els.documentDrop.dataset.dragging = "true"; };
  els.documentDrop.ondragleave = () => { delete els.documentDrop.dataset.dragging; };
  els.documentDrop.ondrop = event => {
    delete els.documentDrop.dataset.dragging;
    openDocument(event.dataTransfer?.files[0]);
  };

  els.settingsExport.addEventListener("click", () => exportSettings());
  els.settingsImport.addEventListener("click", () => els.settingsFile.click());
  els.settingsFile.addEventListener("change", () => {
    const file = els.settingsFile.files && els.settingsFile.files[0];
    // Clearing the input lets the same file be picked twice in a row.
    els.settingsFile.value = "";
    if (file) importSettings(file);
  });

  els.logOpen.addEventListener("click", async () => {
    try {
      await Glossy.invoke("log_open_folder");
    } catch (error) {
      showToast(Glossy.i18n.t("log.openFailed") + Glossy.errorMessage(error));
    }
  });

  els.logClear.addEventListener("click", async () => {
    try {
      await Glossy.invoke("log_clear");
      showToast(Glossy.i18n.t("log.cleared"));
      await refreshLog();
    } catch (error) {
      showToast(Glossy.i18n.t("log.clearFailed") + Glossy.errorMessage(error));
    }
  });

  els.logExport.addEventListener("click", async () => {
    try {
      const path = await Glossy.invoke("log_export");
      showToast(Glossy.i18n.t("log.exported", path));
    } catch (error) {
      showToast(Glossy.i18n.t("log.exportFailed") + Glossy.errorMessage(error));
    }
  });

  els.logCopy.addEventListener("click", async () => {
    try {
      await Glossy.invoke("log_copy");
      showToast(Glossy.i18n.t("log.copied"));
    } catch (error) {
      showToast(Glossy.i18n.t("log.copyFailed") + Glossy.errorMessage(error));
    }
  });

  els.demoText.addEventListener("selectionchange", () => {
    if (!highlighted().trim()) els.selectionHint.textContent = "";
  });
  els.demoText.addEventListener("input", () => {
    els.selectionHint.textContent = "";
  });
  els.demoText.addEventListener("mouseup", () => setTimeout(translateHighlighted, 0));
  els.demoText.addEventListener("keyup", (event) => {
    // A selection made with the keyboard (Shift+arrows, Ctrl+A) translates too.
    if (event.shiftKey || event.key === "a" || event.key === "A") translateHighlighted();
  });
  els.demoRun.addEventListener("click", () => {
    const picked = highlighted().trim();
    runDemo(picked || els.demoText.value);
  });
  els.demoService.addEventListener("change", () => chooseService(els.demoService.value));
  els.demoClear.addEventListener("click", clearDemo);
  const cleanupPanel = Glossy.textCleanup.mount(els.demoText.parentElement, {
    read: () => els.demoText.value,
    write: (value) => {
      els.demoText.value = value;
      els.demoText.setSelectionRange(0, 0);
      els.demoText.dispatchEvent(new Event("input", { bubbles: true }));
    },
  });
  els.demoText.after(cleanupPanel);
  glossaryPanel = Glossy.glossary.mount($("glossaryPanel"), {
    save: async (glossary) => {
      clearTimeout(saveTimer); saveTimer = 0; pending = false;
      const next = await Glossy.invoke("save_settings", { settings: { ...collect(), glossary } });
      apply(next); showSaved(); return next.glossary;
    },
  });
  collectionPanel = Glossy.collection.mount($("collectionPanel"), {
    submit: (text) => {
      clearDemo();
      els.demoText.value = text;
      showPage("translate");
      runDemo(text);
    },
  });
  els.demoText.addEventListener("keydown", (event) => {
    // Which key confirms is the reader's own setting, and the card they paste
    // into answers to the same one (**Shortcuts → the text you typed**).
    if (!Glossy.keycombo.holds(event, confirmKey)) return;
    event.preventDefault();
    runDemo(els.demoText.value);
  });
  els.demoText.addEventListener("paste", () => {
    // The new text lands after the event, so the run waits a beat for it.
    setTimeout(() => {
      const value = els.demoText.value.trim();
      if (!value) return;
      resetDemoLanguages();
      runDemo(value);
    }, 0);
  });
  els.demoUnits.addEventListener("change", () => setUnits(els.demoUnits.checked));
  els.demoFrom.addEventListener("change", () => {
    demoPair.source = els.demoFrom.value;
    demoDetected = "";
    runDemo(demoValue);
  });
  els.demoTo.addEventListener("change", () => {
    demoPair.target = els.demoTo.value;
    rememberTarget(demoPair.target);
    runDemo(demoValue);
  });
  els.demoSwap.addEventListener("click", swapDemo);
  els.demoPopup.addEventListener("click", () => {
    const value = highlighted().trim() || els.demoText.value.trim();
    openDemoPopup(value, value === demoValue ? demoResult : null);
  });

  // A pending change is written before the window goes away, whichever way it
  // goes away: hidden by the close button, minimized, or unloaded.
  // A translation made anywhere else — the popup, the hotkey — lands in the
  // history while this window may be open, so the list reloads on the signal
  // instead of waiting for the next start.
  Glossy.listen("glossy://history", () => {
    loadHistory();
  });
  // A word kept from the card (or from the history) arrives here; the stars of
  // the history list are drawn from the same book, so that list follows.
  Glossy.listen("glossy://vocabulary", async () => {
    await loadVocabulary();
    renderHistory();
  });
  Glossy.listen("glossy://flush-settings", flushSave);
  // The card in the popup switches its own engine and picks its own target
  // language, and both are stored, so this window follows them — the fields it
  // does not own are left alone rather than saved back over the card's choice.
  Glossy.listen("glossy://settings", (event) => {
    const next = (event && event.payload) || null;
    if (!next) return;
    // The event carries the whole stored state, so a window that is still
    // reading its own copy takes this instead of dropping it: a dropped one
    // would leave the screen showing an engine the card has already replaced.
    if (!settings) {
      apply(next);
      return;
    }
    if (next.service?.startsWith("cloud-") && !offered.includes(next.service)) {
      offered = Glossy.availableServices(next);
      fillServiceOptions();
    }
    const service = serviceOf(next);
    const language = String(next.targetLang || settings.targetLang || "");
    const switched = els.service.value !== service;
    settings = {
      ...settings,
      targetLang: language,
      service: next.service,
      glossary: next.glossary || settings.glossary,
    };
    if (switched) {
      els.service.value = service;
      syncService();
      dropUnservedPair();
    }
    if (els.targetLang.value !== language) els.targetLang.value = fillLanguages(language);
    glossaryPanel?.sync(settings.glossary);
    if (switched) refreshDemo();
  });
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) {
      els.dataToken.value = "";
      clearDevReport();
      flushSave();
      return;
    }
    proPanel.refresh();
    // The card switches the engine and the target language while this window is
    // hidden, and a window that was still starting up or asleep may have missed
    // the event. What is on screen has to match what the backend holds before
    // the next save reads it.
    if (pending) {
      flushSave();

      return;
    }
    try {
      apply(await Glossy.readSettings());
      if (!$("page-translate").hidden || !$("page-language").hidden) refreshServices();
    } catch (error) {
      console.warn("glossy: cannot re-read the settings", error);
    }
  });
  window.addEventListener("blur", flushSave);
  window.addEventListener("focus", () => {
    if (ocrEngineVisible()) refreshOcrEngine();
    if (!proPanel.installed()) proPanel.refresh();
  });
  window.addEventListener("pagehide", flushSave);
  window.addEventListener("beforeunload", flushSave);

  /** The page this window was left on, or an empty string the first time. */
  function rememberedPage() {
    try {
      return localStorage.getItem(PAGE_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  /** Pages that no longer stand on their own, and the page that holds them now. */
  const MERGED_PAGES = { units: "reading", trigger: "general" };
  /** Pages that are closed for now; their sidebar entries are disabled. */


  /** Whether a page's sidebar entry is on show; a page whose is not is shut. */
  const sidebarStops = [...document.querySelectorAll(".sidebar button.nav-group, .sidebar .nav-item[data-page]")];
  const sectionFor = new Map();
  for (const heading of document.querySelectorAll("button.nav-group")) {
    const items = [];
    for (let item = heading.nextElementSibling; item && !item.classList.contains("nav-group"); item = item.nextElementSibling) {
      if (item.matches(".nav-item")) {
        items.push(item);
        sectionFor.set(item.dataset.page, heading);
      }
    }
    const key = "glossy.fold." + heading.dataset.i18n;
    function fold(closed) {
      heading.setAttribute("aria-expanded", String(!closed));
      for (const item of items) item.classList.toggle("nav-folded", closed);
    }
    try { fold(localStorage.getItem(key) === "1"); } catch { fold(false); }
    heading.onclick = () => {
      const closed = heading.getAttribute("aria-expanded") === "true";
      fold(closed);
      try { localStorage.setItem(key, closed ? "1" : "0"); } catch {}
    };
  }

  function reachable(name) {
    const item = NAV_ITEMS.find((entry) => entry.dataset.page === name);
    return !item || !item.hidden;
  }

  async function refreshServices() {
    await Glossy.refreshCloudChoices();
    const previous = offeredServices().join();
    readCredentials();
    if (previous !== offeredServices().join()) fillServiceOptions();
  }

  /** Shows one page of the sidebar, marks it current, and remembers it. */
  function showPage(name, restore = false) {
    const alias = MERGED_PAGES[name] || name;
    const open =
      (alias !== "glossary" || proPanel.installed()) &&
      reachable(alias) &&
      Boolean(document.getElementById("page-" + alias));
    const wanted = open ? alias : NAV_ITEMS[0].dataset.page;
    const heading = sectionFor.get(wanted);
    if (heading?.getAttribute("aria-expanded") === "false" && !restore) heading.click();
    if (wanted === "compare") comparePanel.refresh();
    if (wanted === "ai-enhance") aiEnhance.refresh();
    if (wanted === "pro") Promise.resolve(proPanel.refresh()).then(() => Glossy.credit.refresh());
    if (wanted === "app-profiles") appProfiles.refresh();
    if (wanted === "translate" || wanted === "language") refreshServices();
    PAGES.forEach((page) => {
      page.hidden = page.id !== "page-" + wanted;
    });
    NAV_ITEMS.forEach((item) => {
      if (item.dataset.page === wanted) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    try {
      localStorage.setItem(PAGE_KEY, wanted);
    } catch (error) {
      // Without storage the pages still switch, the window just does not recall.
    }
    Glossy.elementArt.showPage(wanted);
    watchSubtitle(!document.hidden && wanted === "subtitle");
    if (wanted === "resources") {
      refreshOcrEngine();
      refreshOfflinePack();
    }
    document.querySelector("main").scrollTop = 0;
    if (wanted === "backup" && developerMode) refreshLog();
    if (wanted !== "data" && devReport) clearDevReport();
    if (wanted !== "updates") {
      els.dataToken.value = "";
      $("devPrompt").hidden = true;
      if (!developerMode) els.devToggle.textContent = Glossy.i18n.t("dev.enter");
    }
  }

  NAV_ITEMS.forEach((item) => {
    item.addEventListener("click", () => showPage(item.dataset.page));
  });

  /**
   * Moves the keyboard inside the sidebar.
   *
   * The sidebar is one column of buttons, so the arrows walk it the way they
   * walk a list of them, and Home and End go to its ends. Only the focus moves:
   * a section is entered with Enter or Space, the way any button is - the entry
   * that is closed for now is skipped, because it cannot be focused at all.
   */
  /** The sidebar's entries that are on show, which are the ones it can focus. */
  function navStops() {
    return sidebarStops.filter(item => !item.disabled && !item.hidden && !item.classList.contains("nav-folded"));
  }

  function walkSidebar(step) {
    const stops = navStops();
    const here = stops.indexOf(document.activeElement);
    if (here < 0) return;
    stops[(here + step + stops.length) % stops.length].focus();
  }

  function endSidebar(end) {
    const stops = navStops();
    if (stops.length) stops[end === "first" ? 0 : stops.length - 1].focus();
  }

  sidebarStops.forEach((item) => {
    item.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        walkSidebar(1);
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        walkSidebar(-1);
      } else if (event.key === "Home") {
        event.preventDefault();
        endSidebar("first");
      } else if (event.key === "End") {
        event.preventDefault();
        endSidebar("last");
      }
    });
  });

  (async function start() {
    // Resolved before the settings paint the window, so the effect is in place
    // from the first frame on.
    await resolveBackdrop();
    // Which languages an engine translates is asked for first, so the lists
    // already leave out what the chosen engine cannot do.
    try {
      Glossy.setServiceLanguages(await Glossy.invoke("service_languages"));
    } catch (error) {
      console.warn("glossy: cannot read the language tables", error);
    }
    try {
      apply(await Glossy.readSettings());
    } catch (error) {
      showToast(Glossy.i18n.t("toast.loadFailed") + Glossy.errorMessage(error));
    }
    await proPanel.refresh();
    showPage(rememberedPage(), true);
    // The very first launch of a build that has a guide gets the guide: the
    // settings say whether it has been seen, and opening it writes that down.
    if (settings && !settings.guideSeen) openGuide();
    // The document page is set up once the settings are in, because the target
    // language it starts from is the one they hold.
    setupDocumentPage();
    await refreshStatus();
    Glossy.listen("glossy://status", refreshStatus);
    let statusTimer;
    function syncPolling() {
      clearInterval(statusTimer);
      watchSubtitle(!document.hidden && !$("page-subtitle").hidden);
      if (document.hidden) return;
      statusTimer = setInterval(refreshStatus, 4000);
    }
    document.addEventListener("visibilitychange", () => {
      syncPolling();
      if (!document.hidden) refreshStatus();
    });
    syncPolling();
    loadRunningApps();
    await loadHistory();
    await loadVocabulary();
    await loadUpdateCapability();
    await loadAppVersion();
    // The start-up check ran before this window existed, so it arrives as an
    // event rather than as the answer to a call.
    Glossy.listen("glossy://update", (event) => {
      rememberUpdate((event && event.payload) || null);
    });
  })();

  let unitCatalogLoaded = false;
  async function loadUnitDetails(refresh = false) {
    const button = $("refreshRates");
    button.disabled = true;
    $("rateStatus").textContent = Glossy.i18n.t("units.loading");
    try {
      const data = await Glossy.invoke("unit_details", { refresh });
      const catalog = $("unitCatalog");
      catalog.textContent = "";
      const groups = new Map();
      for (const unit of data.units || []) {
        if (!groups.has(unit.category)) groups.set(unit.category, []);
        groups.get(unit.category).push(unit);
      }
      for (const [category, units] of groups) {
        const group = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = Glossy.i18n.t("units.category." + category);
        group.appendChild(title);
        for (const unit of units) {
          const row = document.createElement("p");
          row.textContent = unit.unit + " · " + unit.aliases.join(" / ");
          group.appendChild(row);
        }
        catalog.appendChild(group);
      }
      const rates = data.rates;
      const table = document.createElement("table");
      for (const c of data.currencies || []) {
        const row = document.createElement("tr");
        const name = document.createElement("th");
        name.textContent = c.code + " (" + c.symbol + ") · " + c.aliases.join(" / ");
        const value = document.createElement("td");
        const number = c.code === "CNY" && rates ? 1 : rates?.values?.[c.code];
        value.textContent = Number.isFinite(number) ? Number(number).toLocaleString(undefined, { maximumSignificantDigits: 7 }) : "—";
        row.append(name, value); table.appendChild(row);
      }
      $("currencyRates").replaceChildren(table);
      $("rateStatus").textContent = rates
        ? [rates.source, rates.date || "", new Date(rates.fetched * 1000).toLocaleString(), rates.stale ? Glossy.i18n.t("units.cachedRates") : "", Glossy.i18n.t("units.marketNote")].filter(Boolean).join(" · ")
        : Glossy.i18n.t("units.noRates");
      unitCatalogLoaded = true;
    } catch (error) {
      $("rateStatus").textContent = Glossy.i18n.t("units.refreshFailed");
    } finally { button.disabled = false; }
  }
  $("unitDetails").addEventListener("toggle", () => {
    if ($("unitDetails").open && !unitCatalogLoaded) loadUnitDetails();
  });
  $("refreshRates").addEventListener("click", () => loadUnitDetails(true));
  $("restartApp").addEventListener("click", async () => {
    $("restartApp").disabled = true;
    try {
      clearTimeout(saveTimer);
      pending = false;
      await Glossy.invoke("save_settings", { settings: collect() });
      await Glossy.invoke("restart_app");
    } catch (error) {
      showToast(Glossy.errorMessage(error));
      $("restartApp").disabled = false;
    }
  });

})(window.Glossy);
