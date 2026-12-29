/**
 * Floating popup window: renders the translation of the current selection,
 * follows the cursor and closes itself when the user clicks elsewhere.
 */
(function (Glossy) {
  const motion = Glossy.createMotion(true);
  const card = document.getElementById("card");
  const content = document.getElementById("content");
  const headword = document.getElementById("headword");
  const langbar = document.getElementById("langbar");
  const langFrom = document.getElementById("langFrom");
  const langTo = document.getElementById("langTo");
  const langSwap = document.getElementById("langSwap");
  const pinButton = document.getElementById("pin");
  const starButton = document.getElementById("star");
  const shotButton = document.getElementById("shot");
  const settingsButton = document.getElementById("settings");
  const badge = document.getElementById("badge");

  /** Source value that lets the provider detect the language itself. */
  const AUTO = "auto";

  /** Default `.card` width in CSS pixels, kept in sync with popup.css. */
  const CARD_WIDTH = 356;
  /** Transparent margin the body keeps around the card so its shadow shows. */
  const WINDOW_PADDING = 20;
  /** Same margin around the badge, which keeps its own, smaller one (2×8px). */
  const BADGE_PADDING = 16;
  /** Screen space the card leaves free for the taskbar and the edges. */
  const CARD_MARGIN = 32;
  /** Used when the screen size cannot be read. */
  const FALLBACK_CARD_HEIGHT = 640;

  let text = "";
  let current = null;
  let preferences = {
    showOriginal: true,
    minSelectionLen: 2,
    theme: "system",
    fontScale: 100,
    popupWidth: CARD_WIDTH,
    popupOpacity: 100,
    autoCloseSecs: 0,
    closeAfterCopy: false,
    compactPopup: false,
    uiLang: "system",
  };
  let size = { width: 0, height: 0 };
  /** Usable height in CSS pixels of the monitor the popup currently sits on.
      Reported by the backend, which knows where the window really landed. */
  let availableHeight = null;
  /** Height cap currently written into the stylesheet. */
  let screenCap = 0;
  let ticket = 0;
  let closeTimer = 0;
  /** Settles after the last move of the window, which is what says a drag has
      ended and the window may be sized again. */
  let moveTimer = 0;
  /** True while the card is pinned: clicks elsewhere leave it alone and the
      "close by itself" countdown stands still. */
  let pinned = false;
  /** True while the card on screen is in the wordbook. */
  let starred = false;
  /** True while the card answers a selection that is still in place behind it,
      which is what a translation can be written back over. A card showing an
      old translation from the history has nothing behind it. */
  let canOverwrite = false;
  /** True while the caret is in the card's editable original, where Ctrl+Enter
      is the field's key rather than the card's. */
  let editing = false;
  /** The history entry the card on screen is showing, once that is known. A
      card that was just translated learns it from the backend, which finds the
      entry the same translation was recorded as. */
  let historyId = null;
  /** What is known about the two arrows of the card on screen: an arrow with
      nothing behind it stays disabled. */
  let historySteps = { older: false, newer: false };

  /**
   * Arms or releases the card's accelerator, which is how the backend knows
   * whether Ctrl+Enter is the card's to answer.
   *
   * It is the card's only while there is a translation of a selection still in
   * place to write back over, and it is the field's while the caret is in the
   * grey original — there the same key translates the correction, which is what
   * the field's own hint promises. The key is registered with Windows rather
   * than with the page, so only one of the two can hold it at a time.
   */
  function syncReplace() {
    Glossy.invoke("popup_set_replace", { armed: canOverwrite && !editing }).catch(() => {});
  }

  /**
   * Records whether the card on screen can be written back over.
   *
   * Whatever card is drawn next has no editable field in it, so an edit that
   * was in progress ended with the card that held it.
   */
  function showWriteBack(value) {
    canOverwrite = value;
    editing = false;
    syncReplace();
  }

  /** Records whether the caret went into, or left, the card's editable original. */
  function showEditing(value) {
    if (editing === value) return;
    editing = value;
    syncReplace();
  }
  /** The selection the badge is holding, waiting for its click. */
  let waiting = "";

  /** Pair shown in the language bar. `source: AUTO` asks the provider to detect
      the language and `target: null` follows the configured target. */
  let pair = { source: AUTO, target: null };
  /** Language the provider reported for the current result. */
  let detected = "";
  /** Engine that translates right now; the language bar offers its languages. */
  let service = "";
  let offlineText = false;
  let choosingService = false;

  function cardWidth() {
    const width = Number(preferences.popupWidth);
    return Number.isFinite(width) && width > 0 ? width : CARD_WIDTH;
  }

  /**
   * Resolves once the layout just written has reached the screen.
   *
   * Two frames are waited out because the first one only starts the paint the
   * placement asked for; the second one runs after it, which is what "the popup
   * is on screen" means to whoever is measuring the road from the selection.
   */
  function painted() {
    return new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
  }

  function measure() {
    // The badge is the whole window while it is up, and it is not the card, so
    // it is measured instead of it.
    if (document.body.dataset.state === "badge") {
      const icon = badge.getBoundingClientRect();
      return {
        width: Math.ceil(icon.width) + BADGE_PADDING,
        height: Math.ceil(icon.height) + BADGE_PADDING,
      };
    }
    const rect = card.getBoundingClientRect();
    return {
      width: cardWidth() + WINDOW_PADDING,
      height: Math.ceil(rect.height) + WINDOW_PADDING,
    };
  }

  /** Pushes the chosen interface language into the popup chrome. */
  function applyLanguage() {
    Glossy.i18n.set(preferences.uiLang);
    Glossy.i18n.apply(document);
    settingsButton.setAttribute("aria-label", Glossy.i18n.t("popup.settings"));
    badge.setAttribute("aria-label", Glossy.i18n.t("popup.translate"));
    pinButton.setAttribute("aria-label", pinLabel());
    langFrom.setAttribute("aria-label", Glossy.i18n.t("popup.sourceLang"));
    langTo.setAttribute("aria-label", Glossy.i18n.t("popup.targetLang"));
    langSwap.setAttribute("aria-label", Glossy.i18n.t("popup.swap"));
    nameWithShortcut(shotButton, "popup.shot", preferences.hotkeyOcr);
    nameWithShortcut(settingsButton, "popup.settings", preferences.hotkeySettings);
  }

  /**
   * Names a header button after what it does, with the shortcut that does the
   * same thing in brackets.
   *
   * The combination is read from the settings on every pass rather than written
   * into the markup, because the user is the one who records it: a tooltip has to
   * name the key that works now, and a field the user cleared means no key at all.
   */
  function nameWithShortcut(button, key, shortcut) {
    const label = Glossy.i18n.withShortcut(Glossy.i18n.t(key), shortcut);
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  /** Pushes the look-and-feel settings into the stylesheet. */
  function applyAppearance() {
    motion.apply(preferences.disabledMotion);
    const root = document.documentElement;

    GlossyTheme.apply({
      theme: preferences.theme,
      palette: preferences.palette,
      accent: preferences.accent,
    });

    const scale = Number(preferences.fontScale);
    root.style.setProperty("--popup-font", String((Number.isFinite(scale) && scale > 0 ? scale : 100) / 100));
    const opacity = Number(preferences.popupOpacity);
    root.style.setProperty(
      "--popup-opacity",
      String((Number.isFinite(opacity) ? Math.min(Math.max(opacity, 50), 100) : 100) / 100),
    );
    applyMetrics();
  }

  /**
   * Writes the size limits into the stylesheet. The cap depends on the monitor
   * the popup is on, so it is re-applied once the backend reports where the
   * window was placed. Returns true when the cap actually changed.
   */
  function applyMetrics() {
    const cap = maxCardHeight();
    const changed = cap !== screenCap;
    screenCap = cap;
    document.documentElement.style.setProperty("--card-width", cardWidth() + "px");
    document.documentElement.style.setProperty("--max-card-height", cap + "px");
    return changed;
  }

  /** Tallest the card may grow: as much of the screen as the popup can use. */
  function maxCardHeight() {
    const available =
      Number.isFinite(availableHeight) && availableHeight > 0
        ? availableHeight
        : Number(window.screen && window.screen.availHeight);
    if (!Number.isFinite(available) || available < 200) return FALLBACK_CARD_HEIGHT;
    return Math.round(available - CARD_MARGIN);
  }

  function minimumLength() {
    const minimum = Number(preferences.minSelectionLen);
    return Number.isFinite(minimum) && minimum > 1 ? minimum : 2;
  }

  /** Restarts the "close by itself" countdown, if one is configured. */
  function scheduleAutoClose() {
    clearTimeout(closeTimer);
    if (pinned) return;
    const seconds = Number(preferences.autoCloseSecs);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    closeTimer = setTimeout(dismiss, Math.min(seconds, 600) * 1000);
  }

  function pinLabel() {
    return Glossy.i18n.t(pinned ? "popup.unpin" : "popup.pin");
  }

  /** Writes the pin state into the button that shows it. */
  function showPin() {
    pinButton.dataset.state = pinned ? "on" : "off";
    pinButton.setAttribute("aria-pressed", pinned ? "true" : "false");
    pinButton.setAttribute("data-i18n-title", pinned ? "popup.unpin" : "popup.pin");
    pinButton.title = pinLabel();
    pinButton.setAttribute("aria-label", pinButton.title);
  }

  /** Writes the wordbook state into the star that shows it. */
  function showStar() {
    starButton.dataset.state = starred ? "on" : "off";
    starButton.setAttribute("aria-pressed", starred ? "true" : "false");
    starButton.setAttribute("data-i18n-title", starred ? "popup.unstar" : "popup.star");
    starButton.title = Glossy.i18n.t(starred ? "popup.unstar" : "popup.star");
    starButton.setAttribute("aria-label", starButton.title);
  }

  /**
   * Asks whether the card on screen is kept already, and shows the answer on
   * its star. The question is asked every time a card is drawn, because a card
   * is drawn again when the lookups fill it in, and it belongs to that card: the
   * answer is dropped when a newer card has taken over.
   */
  async function readStar(result) {
    const mine = ticket;
    let kept = false;
    if (result && result.sourceText) {
      kept = await Glossy.invoke("vocabulary_keeps", {
        sourceText: String(result.sourceText),
        targetLang: String(result.targetLang || ""),
      }).catch(() => false);
    }
    if (mine !== ticket) return;
    starred = kept === true;
    showStar();
  }

  /** Keeps the card in the wordbook, or takes it back out of it. */
  async function toggleStar() {
    if (!current) return;
    let kept = starred;
    try {
      kept = await Glossy.invoke("vocabulary_toggle", { result: current });
    } catch (error) {
      // The star keeps the state it had; nothing was written.
      return;
    }
    starred = kept === true;
    showStar();
  }

  /**
   * Pins or unpins the card. The backend has to know as well: the click that
   * would dismiss the card is caught by the mouse hook, not by this window.
   */
  function setPinned(next) {
    if (next === pinned) return;
    pinned = next;
    showPin();
    Glossy.invoke("popup_set_pinned", { pinned }).catch(() => {});
    if (pinned) clearTimeout(closeTimer);
    else scheduleAutoClose();
  }

  /**
   * Reports the measured card size to the backend, which resizes and
   * repositions the window and answers with the height the monitor it landed on
   * offers. The card is capped to that height, so the limit always belongs to
   * the screen the popup is really on.
   */
  async function place(reveal) {
    const next = measure();
    if (!reveal && next.height === size.height && next.width === size.width) {
      size = next;
      return;
    }
    size = next;
    const command = reveal ? "popup_present" : "popup_resize";
    let available = null;
    try {
      available = await Glossy.invoke(command, next);
    } catch (error) {
      console.warn("glossy: unable to place popup", error);
    }

    // The window may have moved to another monitor, which changes how tall the
    // card is allowed to be. That is only known now, so re-measure once and
    // resize when the cap changed.
    if (Number.isFinite(available) && available > 0) availableHeight = available;
    if (!applyMetrics()) return;
    size = measure();
    try {
      await Glossy.invoke("popup_resize", size);
    } catch (error) {
      console.warn("glossy: unable to re-measure popup", error);
    }
  }

  /** Label of the entry that hands the source language over to the provider. */
  function autoLabel() {
    const name = Glossy.languageName(detected);
    const label = Glossy.i18n.t("popup.autoDetected");
    return name ? `${label} · ${name}` : label;
  }

  /**
   * The entries an engine can offer, plus the wanted code when the shared list
   * never had it: a detected language comes from the provider rather than from
   * the menu, so it stays selectable instead of leaving the bar blank.
   *
   * A language of the menu that the engine does not translate is left out, so
   * the bar only offers what the translation through this engine can be.
   */
  function entries(selected) {
    const codes = Glossy.languagesFor(service);
    if (
      selected &&
      selected !== AUTO &&
      codes.indexOf(selected) === -1 &&
      Glossy.languageCodes.indexOf(selected) === -1
    ) {
      codes.unshift(selected);
    }
    return codes;
  }

  /**
   * Rebuilds one language dropdown, and settles on the wanted value when the
   * engine still offers it: otherwise on "detect it" (the source bar) or on the
   * first language the engine does translate (the target bar).
   */
  function fillLanguageSelect(select, selected, withAuto) {
    const codes = entries(selected);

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
    const target = pair.target || (result && result.targetLang) || "";
    if (!target) {
      langbar.hidden = true;
      return;
    }
    fillLanguageSelect(langFrom, pair.source, true);
    fillLanguageSelect(langTo, target, false);
    langbar.hidden = false;
  }

  /** Back to "detect the source and use the configured target". */
  function resetLanguages() {
    pair = { source: AUTO, target: null };
    detected = "";
  }

  /** Reverse-translates the card: the translation becomes the new selection. */
  function swapLanguages() {
    if (!current || !current.translation) return;
    const value = String(current.translation).trim();
    if (value.length < minimumLength()) return;

    const source = pair.source === AUTO ? current.sourceLang : pair.source;
    const target = pair.target || current.targetLang;
    // The text of the next run is the old translation, so the pair is reversed.
    // A source the provider could not name stays on "detect it".
    pair = { source: target || AUTO, target: source || null };
    detected = "";
    run(value);
  }

  /**
   * Shows the badge for a fresh selection instead of the card. Nothing is
   * translated — and nothing is billed — until the badge is clicked, so this is
   * also the state the daily allowance is still untouched in.
   */
  async function showBadge(selection) {
    const value = String(selection || "").trim();
    if (value.length < minimumLength()) return;

    waiting = value;
    offlineText = service === "offline";
    ticket += 1;
    clearTimeout(closeTimer);
    // A badge belongs to a new selection and has to answer to a click anywhere
    // else; a pin left over from the card before would swallow that click.
    pinned = false;
    showPin();
    Glossy.invoke("popup_set_pinned", { pinned: false }).catch(() => {});
    serviceMenu = null;
    current = null;
    text = value;
    historyId = null;
    historySteps = { older: false, newer: false };
    // A badge holds a selection, but it is not a translation yet.
    showWriteBack(false);
    Glossy.render.stopSpeaking();
    document.body.dataset.state = "badge";
    size = { width: 0, height: 0 };
    await place(true);
    await painted();
    // Free unless the run was started with `GLOSSY_TIMING`.
    Glossy.invoke("popup_painted").catch(() => {});
  }

  async function run(selection, replaceSelection = canOverwrite, forceRefresh = false) {
    const fromOcr = document.body.dataset.state === "recognized";
    const value = String(selection || "").trim();
    if (!value || (replaceSelection && value.length < minimumLength())) return;

    text = value;
    offlineText = service === "offline";
    current = null;
    // A new translation becomes the newest entry, so which old one the card was
    // on has nothing to do with this one.
    historyId = null;
    historySteps = { older: false, newer: false };
    showWriteBack(replaceSelection);
    // Redrawing the card throws the list away with it, so it is forgotten here
    // rather than removed.
    serviceMenu = null;
    const mine = ++ticket;
    clearTimeout(closeTimer);

    headword.textContent = value;
    langbar.hidden = true;
    document.body.dataset.state = "loading";
    // The card is the shape of the answer that is coming, and the engine can be
    // changed from it while it is on its way.
    Glossy.render.loading(content, {
      provider: SERVICE_ENGINES[service],
      onChooseService: toggleServiceMenu,
    });
    size = { width: 0, height: 0 };
    // A pinned card stays where it is; only a fresh, unpinned one follows the
    // cursor to the new selection.
    await place(!pinned && !fromOcr);
    if (mine !== ticket) return;

    try {
      const result = await Glossy.invoke("translate_text", {
        text: value,
        offlineOnly: offlineText,
        forceRefresh,
        sourceLang: pair.source,
        targetLang: pair.target,
      });
      if (mine !== ticket) return;

      current = result;
      offlineText = result.provider === "offline";
      detected = result.sourceLang || "";
      document.body.dataset.state = result.kind === "sentence" ? "sentence" : "word";
      draw(result);
      if (result.sourceText) headword.textContent = String(result.sourceText);

      showLanguages(result);
      await place(false);
      scheduleAutoClose();
      refine(result, mine);
    } catch (error) {
      if (mine !== ticket) return;
      // The card that held the list is gone with the loading state.
      serviceMenu = null;
      document.body.dataset.state = "error";
      // The engine that refused stays on the card, so another one can be picked
      // from it and the same text asked again — which is what a reader wants
      // after a failure, rather than a trip to the settings window.
      Glossy.render.error(content, Glossy.errorMessage(error), () => run(text), {
        provider: SERVICE_ENGINES[service],
        onChooseService: toggleServiceMenu,
      });
      await place(false);
      scheduleAutoClose();
    }
  }

  /** Whether a word card is still missing something the lookups can add. */
  function needsDetails(result) {
    return !result.phonetic || !(result.meanings || []).length || !result.example;
  }

  /** Grows a word card into the full entry once the lookups have answered.
   *
   * The translation comes from the provider and is on screen already; phonetic
   * symbols, meanings and an example need the dictionary and the free endpoint,
   * which are slow and sometimes have nothing. The card therefore says that the
   * lookups are running and updates in place when they answer — staying a bare
   * translation when they have nothing to add.
   *
   * Whatever the provider already returned stays on screen while that happens:
   * emptying the card and filling it again made the whole entry slide up and
   * down twice for a single selection. */
  async function refine(result, mine) {
    if (!result || result.provider === "offline" || service === "offline" || result.kind !== "word" || !needsDetails(result)) return;

    Glossy.render.result(content, result, {
      showOriginal: preferences.showOriginal,
      onRefresh: () => run(text, canOverwrite, true),
      onRead: () => Glossy.invoke("reading_open", { result }).catch((error) => { content.setAttribute("title", Glossy.errorMessage(error)); }),
      compact: preferences.compactPopup === true,
      overwrite: canOverwrite,
      pending: true,
      confirmKey: preferences.confirmKey,
      onChooseService: toggleServiceMenu,
      onCopied: cardCopied,
      onEditing: showEditing,
      onRetranslate: run,
      onHistory: historyStepHandler(),
      onUpdate: openReleases,
    });
    await place(false);
    // The card on screen is the same one, so what the arrows already know is
    // enough: asking again would be a round trip for an answer that cannot have
    // changed.
    applyHistory();

    let details = null;
    try {
      details = await Glossy.invoke("word_details", {
        text,
        sourceLang: pair.source,
        targetLang: result.targetLang || null,
      });
    } catch (error) {
      details = null;
    }
    // A newer selection, or a card the user closed, has taken over.
    if (mine !== ticket || !current) return;

    current = {
      ...current,
      phonetic: current.phonetic || (details && details.phonetic) || null,
      meanings: (current.meanings || []).length
        ? current.meanings
        : (details && details.meanings) || [],
      example: current.example || (details && details.example) || null,
      synonyms: (current.synonyms || []).length
        ? current.synonyms
        : (details && details.synonyms) || [],
      forms: (current.forms || []).length ? current.forms : (details && details.forms) || [],
      context: current.context || (details && details.context) || null,
    };
    // Drawn either way: the card has to lose its placeholder even when the
    // lookups came back with nothing.
    draw(current);
    await place(false);
  }

  /** Draws the card the way the reading and compactness settings ask for. */
  function draw(result) {
    // The list goes with the card that held it.
    serviceMenu = null;
    Glossy.render.result(content, result, {
      showOriginal: preferences.showOriginal,
      onRefresh: () => run(text, canOverwrite, true),
      onRead: () => Glossy.invoke("reading_open", { result }).catch((error) => { content.setAttribute("title", Glossy.errorMessage(error)); }),
      compact: preferences.compactPopup === true,
      overwrite: canOverwrite,
      confirmKey: preferences.confirmKey,
      onChooseService: toggleServiceMenu,
      onCopied: cardCopied,
      onEditing: showEditing,
      onRetranslate: run,
      onHistory: historyStepHandler(),
      onUpdate: openReleases,
    });
    readStar(result);
    syncHistory();
    passOn(result.notice);
  }

  /** Opens the page a newer build can be downloaded from. */
  function openReleases() {
    Glossy.invoke("open_releases_page").catch((error) => {
      console.warn("glossy: could not open the releases page", error);
    });
  }

  /**
   * Does what a line the relay sent alongside the translation asks for.
   *
   * Only an announcement gets here: `update_available` is drawn on the card
   * itself, and the link on it is what acts on it. An announcement is about
   * Glossy rather than about the text, so it goes to the card in the corner of
   * the screen — which the backend shows once per run however many translations
   * carry the line, so repeating it here would be no help.
   */
  function passOn(notice) {
    if (!notice || String(notice.code || "") !== "announce") return;
    const message = String(notice.message || "").trim();
    if (!message) return;
    Glossy.invoke("notice_announce", { message }).catch((error) => {
      console.warn("glossy: could not show the announcement", error);
    });
  }

  /**
   * The step handler the card is drawn with, or `null` when there is no history
   * to walk: the arrows are then not drawn at all, rather than drawn dead.
   */
  function historyStepHandler() {
    return Number(preferences.historyLimit) > 0 ? stepHistory : null;
  }

  /**
   * The card the arrows are walking: the history entry it is on when that is
   * known, and the text it is showing otherwise — a card that was translated a
   * moment ago has not learned which entry it became yet, and the backend finds
   * it by its text.
   */
  function historyKey() {
    if (!current) return null;
    return {
      id: historyId,
      sourceText: String(current.sourceText || ""),
      targetLang: String(current.targetLang || ""),
    };
  }

  /** The two arrows of the card on screen, when it carries them. */
  function historyArrows() {
    return {
      older: content.querySelector('.history-step[data-step="-1"]'),
      newer: content.querySelector('.history-step[data-step="1"]'),
    };
  }

  /**
   * Draws the known state of the arrows onto whatever buttons the card holds now.
   *
   * A redraw of the same card — a word card growing into its full entry — gets
   * its arrows back this way, without asking the backend again for an answer
   * that cannot have changed.
   */
  function applyHistory() {
    const arrows = historyArrows();
    if (arrows.older) arrows.older.disabled = !historySteps.older;
    if (arrows.newer) arrows.newer.disabled = !historySteps.newer;
  }

  /**
   * Asks which translations sit either side of the card on screen, remembers the
   * answer and settles the arrows on it: an arrow with nowhere to go is left
   * disabled.
   *
   * Both are drawn disabled, so a card being drawn shows two dead arrows for
   * the round trip it takes to learn better, rather than two that do nothing
   * when they are pressed.
   */
  async function syncHistory() {
    const key = historyKey();
    const arrows = historyArrows();
    if (!key || (!arrows.older && !arrows.newer)) return;
    const mine = ticket;
    let steps = null;
    try {
      steps = await Glossy.invoke("history_neighbors", key);
    } catch (error) {
      steps = null;
    }
    if (mine !== ticket) return;
    if (steps && steps.current != null) historyId = steps.current;
    historySteps = { older: !!(steps && steps.older), newer: !!(steps && steps.newer) };
    applyHistory();
  }

  /** Walks the card to the translation made before, or after, the one on it. */
  async function stepHistory(direction) {
    const key = historyKey();
    if (!key) return;
    const mine = ticket;
    let steps = null;
    try {
      steps = await Glossy.invoke("history_neighbors", key);
    } catch (error) {
      return;
    }
    // Another card took over while the answer was on its way; the arrows the
    // user pressed belong to the one that has gone.
    if (mine !== ticket) return;
    const entry = direction < 0 ? steps && steps.older : steps && steps.newer;
    if (entry) showEntry(entry);
  }

  /**
   * Draws one translation the history holds into the card, where it stands.
   *
   * The arrows walk a list: they ask for no new translation and move nothing.
   * A card taken out of the history has no selection behind it, so nothing on it
   * can be written back over.
   */
  function showEntry(entry) {
    const result = entry && entry.result;
    if (!result || !result.translation) return;
    ticket += 1;
    clearTimeout(closeTimer);
    serviceMenu = null;
    resetLanguages();
    text = String(result.sourceText || "");
    current = result;
    historyId = entry.id;
    historySteps = { older: false, newer: false };
    showWriteBack(false);
    detected = result.sourceLang || "";
    headword.textContent = text;
    document.body.dataset.state = result.kind === "sentence" ? "sentence" : "word";
    draw(result);
    showLanguages(result);
    size = { width: 0, height: 0 };
    // Kept where it is: the card is being read, not answered to a new selection.
    place(false);
    scheduleAutoClose();
  }

  /**
   * The engines the card can switch between, in the order the settings window
   * lists them. Which one is chosen lives in the single `service` setting, so
   * the backend is asked which entry that is instead of reading the file here.
   */
  const SERVICE_ENGINES = Glossy.SERVICE_ENGINES;

  /** The service list while it is open, and the name it was opened from. */
  let serviceMenu = null;

  /**
   * Opens the list of engines under the name of the one that answered, or
   * closes it again when the name is clicked twice.
   *
   * The list is drawn inside the card rather than floating over it: the card is
   * resized to whatever it holds, so growing it is a layout the window already
   * knows how to place, and the list can never end up off the screen.
   */
  async function toggleServiceMenu(button) {
    if (serviceMenu) {
      closeServiceMenu();
      return;
    }
    let chosen = "";
    try {
      chosen = String((await Glossy.invoke("current_service")) || "");
    } catch (error) {
      chosen = "";
    }
    // The answer took a round trip; a click elsewhere may have closed the card.
    if (document.body.dataset.state === "idle") return;

    const list = document.createElement("div");
    list.className = "service-menu";
    list.setAttribute("role", "menu");
    const services = () => Glossy.availableServices({ service: chosen });
    const initial = services();
    function serviceItem(id) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "service-item";
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(id === chosen));
      const name = document.createElement("span");
      name.className = "service-name";
      name.textContent = Glossy.i18n.t(`service.${id}`);
      item.appendChild(name);
      if (id === chosen) {
        const mark = document.createElement("span");
        mark.className = "service-chosen";
        mark.textContent = "✓";
        item.appendChild(mark);
      }
      item.addEventListener("click", (event) => {
        if (event && typeof event.stopPropagation === "function") event.stopPropagation();
        chooseService(id);
      });
      return item;
    }
    list.append(...initial.map(serviceItem));
    Glossy.refreshCloudChoices().then(() => {
      const updated = services();
      if (serviceMenu?.list !== list || updated.join() === initial.join()) return;
      const focused = initial[Array.from(list.children).indexOf(document.activeElement)];
      list.replaceChildren(...updated.map(serviceItem));
      if (focused) list.children[Math.max(0, updated.indexOf(focused))]?.focus();
      place(false);
    });

    button.setAttribute("aria-expanded", "true");
    content.appendChild(list);
    serviceMenu = { list, button };
    keyboardMenu(list, button);
    await place(false);
  }

  /** The arrows, Home, End and Tab of an open menu.
   *
   * The list is a `menu` of `menuitemradio`s, so the keys are the ones that
   * pattern has: the arrows walk it, Home and End go to its ends, Tab leaves it
   * and Escape - handled with the card's own Escape - closes it. A menu that
   * opens without saying where the keyboard is would make the arrows a guess,
   * so the item the engine is currently on takes the focus.
   */
  function keyboardMenu(list, button) {
    const items = list.children;
    if (!items.length) return;
    const at = (index) => {
      const item = items[(index + items.length) % items.length];
      if (item) item.focus();
    };
    const chosen = Array.from(items).findIndex((item) => item.getAttribute("aria-checked") === "true");
    at(chosen === -1 ? 0 : chosen);

    list.addEventListener("keydown", (event) => {
      const here = Array.from(items).indexOf(document.activeElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        at(here + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        at(here < 0 ? items.length - 1 : here - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        at(0);
      } else if (event.key === "End") {
        event.preventDefault();
        at(items.length - 1);
      } else if (event.key === "Tab") {
        // Tab belongs to the card, not to the list: the list closes and the
        // caret stays on the button it was opened from.
        closeServiceMenu();
      }
    });
  }

  /** Puts the card back the way it was before the list was opened. */
  function closeServiceMenu() {
    if (!serviceMenu) return;
    const { list, button } = serviceMenu;
    serviceMenu = null;
    button.setAttribute("aria-expanded", "false");
    // A caret inside a list that is about to be removed would go with it, and
    // the tab stop it was on is the button that opened the list.
    const held = list.contains(document.activeElement);
    if (list.parentNode) list.parentNode.removeChild(list);
    if (held) button.focus();
    place(false);
  }

  /** Asks the backend which engine translates, and which languages it takes. */
  async function loadService() {
    try {
      service = String((await Glossy.invoke("current_service")) || "");
    } catch (error) {
      service = "";
    }
  }

  /** Reads the per-engine language tables once; the language bar filters with
      them, and goes on offering everything if they cannot be read. */
  async function loadLanguages() {
    try {
      Glossy.setServiceLanguages(await Glossy.invoke("service_languages"));
    } catch (error) {
      console.warn("glossy: cannot read the language tables", error);
    }
  }

  /** Switches the engine and translates the same text through it. */
  async function chooseService(id) {
    closeServiceMenu();
    const pendingOcr = document.body.dataset.state === "recognized";
    const ocrText = pendingOcr ? content.querySelector(".original")?.innerText || text : "";
    choosingService = true;
    try {
      await Glossy.invoke("set_service", { id });
    } catch (error) {
      // The card keeps the translation it already has; the settings window is
      // where the choice is explained, and nothing here can improve on that.
      choosingService = false;
      console.warn("glossy: could not switch the translation service", error);
      return;
    }
    service = id;
    choosingService = false;
    // A language the engine just left cannot stand in the bar any more, so the
    // next run goes back to the configured pair instead of asking for it.
    if (unserved(pair.source)) pair.source = AUTO;
    if (unserved(pair.target)) pair.target = null;
    if (pendingOcr) { await showRecognized(ocrText); return; }
    if (text) run(text);
  }

  /** Whether the chosen engine refuses a language the bar is holding. */
  function unserved(code) {
    return !!code && code !== AUTO && !Glossy.servesLanguage(service, code);
  }

  /**
   * Remembers the language the card is translated into, so the next selection
   * starts from it rather than from the target configured in the settings.
   */
  function rememberTarget(code) {
    if (!code || code === AUTO) return;
    Glossy.invoke("set_target_lang", { code }).catch((error) => {
      console.warn("glossy: could not remember the target language", error);
    });
  }

  /** Shows a translation the history already has, without asking the provider
      again: the stored card keeps its phonetic symbols, meanings and example. */
  async function showStored(result, entryId) {
    if (!result || !result.translation) return;
    offlineText = result.provider === "offline";
    const mine = ++ticket;
    clearTimeout(closeTimer);
    serviceMenu = null;
    resetLanguages();

    text = String(result.sourceText || "");
    current = result;
    // A card put back from the history knows which entry it is, so its arrows
    // start from there; one that came from anywhere else is found by its text.
    historyId = entryId == null ? null : entryId;
    historySteps = { older: false, newer: false };
    // An old translation has no selection behind it to be written over.
    showWriteBack(false);
    detected = result.sourceLang || "";
    headword.textContent = text;
    document.body.dataset.state = result.kind === "sentence" ? "sentence" : "word";
    draw(result);
    showLanguages(result);

    size = { width: 0, height: 0 };
    await place(!pinned);
    if (mine !== ticket) return;
    scheduleAutoClose();
    // An entry stored before the details were looked up grows into the full
    // card here as well.
    refine(result, mine);
  }

  /** Called when one side of the card reaches the clipboard: the preference
      asks for the card to close itself after a copy. */
  function cardCopied() {
    if (!preferences.closeAfterCopy) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(dismiss, 420);
  }

  function dismiss() {
    offlineText = false;
    ticket += 1;
    clearTimeout(closeTimer);
    // The card is about to be hidden with whatever is on it.
    serviceMenu = null;
    waiting = "";
    // Unpinning here keeps the button in step with the card that is about to
    // vanish; the backend forgets the pin with the card.
    pinned = false;
    showPin();
    // A card that is gone must not keep talking.
    Glossy.render.stopSpeaking();
    document.body.dataset.state = "idle";
    Glossy.invoke("popup_close").catch(() => {});
  }

  pinButton.addEventListener("click", () => setPinned(!pinned));
  starButton.addEventListener("click", toggleStar);
  // The badge is the only thing that starts a translation: the selection alone
  // only puts it on screen.
  badge.addEventListener("click", () => {
    const value = waiting;
    waiting = "";
    run(value, true);
  });
  settingsButton.addEventListener("click", () => {
    // A pinned card was asked to stay where it is, so it outlives the errand
    // the settings button sends the user on.
    if (!pinned) dismiss();
    Glossy.invoke("open_settings").catch(() => {});
  });
  // The screenshot is taken by the backend, which owns the overlay the rectangle
  // is drawn on. It puts the card away first — the card is what is in the way of
  // the thing the user wants to read — and the answer comes back to it.
  shotButton.addEventListener("click", () => {
    Glossy.render.stopSpeaking();
    Glossy.invoke("ocr_start_from_card").catch(() => {});
  });
  langFrom.addEventListener("change", () => {
    pair.source = langFrom.value;
    detected = "";
    run(text);
  });
  langTo.addEventListener("change", () => {
    pair.target = langTo.value;
    rememberTarget(pair.target);
    run(text);
  });
  langSwap.addEventListener("click", swapLanguages);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (CSS.supports("selector(select:open)") && document.querySelector("select:open")) return;
    // Escape belongs to the innermost thing that is open: the list closes
    // first, and the card goes on the next press.
    if (serviceMenu) closeServiceMenu();
    else dismiss();
  });
  // The card is shown without the keyboard so that clicking the badge leaves the
  // text selected in the program behind it alone; the space the original is
  // written in is editable, though, and the rest of the card answers the
  // keyboard too, so the focus going into it is what asks for the front.
  //
  // It has to be a keyboard focus and not a click on a button: giving the card
  // the keyboard takes it away from the program the selection came from, and
  // most of them drop the selection the moment that happens. `:focus-visible`
  // is the difference - the browser matches it for the caret going into a text
  // field and for a Tab, and not for a click on a button.
  let focusingCapture = false;
  document.addEventListener("focusin", (event) => {
    if (focusingCapture) return;
    const field = event.target;
    if (!field || typeof field.matches !== "function") return;
    if (field.matches(":focus-visible")) Glossy.invoke("popup_take_focus").catch(() => {});
  });
  // A click anywhere else on the card means the list is not wanted; the click
  // that opens it is stopped from reaching here by the name it started on, and
  // the list's own items are handled before it too.
  document.addEventListener("click", (event) => {
    if (!serviceMenu) return;
    const target = event.target;
    if (target === serviceMenu.button) return;
    if (target && typeof serviceMenu.list.contains === "function") {
      if (serviceMenu.list.contains(target)) return;
    }
    closeServiceMenu();
  });

  // Only a fresh capture can skip review. Settings and service changes redraw locally.
  async function showRecognized(recognized, capture = null) {
    const value = String(recognized || "").trim();
    if (!value) return;

    const mine = ++ticket;
    clearTimeout(closeTimer);
    serviceMenu = null;
    if (capture) {
      resetLanguages();
      showProfile(capture);
    }
    Glossy.render.stopSpeaking();
    current = null;
    text = value;
    historyId = null;
    historySteps = { older: false, newer: false };
    // There is no selection behind a screenshot to write a translation over.
    showWriteBack(false);
    detected = "";
    headword.textContent = value;
    langbar.hidden = true;
    document.body.dataset.state = "recognized";
    if (capture?.autoTranslate === true) return run(value, false);
    Glossy.render.recognized(
      content,
      { sourceText: value },
      {
        provider: SERVICE_ENGINES[service],
        onChooseService: toggleServiceMenu,
        confirmKey: preferences.confirmKey,
        onTranslate: (chosen) => run(chosen, false),
        onCleanupLayout: () => place(false),
      },
    );
    size = { width: 0, height: 0 };
    await place(false);
    if (mine !== ticket) return;
    if (capture) {
      await Glossy.invoke("popup_take_focus").catch(() => {});
      if (mine !== ticket) return;
      // The synchronous focusin handler would otherwise activate the window twice.
      focusingCapture = true;
      try { content.querySelector(".original")?.focus({ preventScroll: true }); }
      finally { focusingCapture = false; }
    }
  }

  function showProfile(payload = {}) {
    const label = document.getElementById("popupProfile");
    label.hidden = !payload.profile;
    label.textContent = payload.profile ? Glossy.i18n.t("profiles.applied", payload.profile) : "";
    if (payload.service) service = payload.service;
    else if (!payload.profile) loadService();
    if (payload.sourceLang) pair.source = payload.sourceLang;
    if (payload.targetLang) pair.target = payload.targetLang;
  }
  Glossy.listen("glossy://recognized", (event) => {
    const payload = (event && event.payload) || {};
    showRecognized(payload.text, payload);
  });

  Glossy.listen("glossy://selection", (event) => {
    resetLanguages();
    const payload = (event && event.payload) || {};
    showProfile(payload);
    const value = payload.text;
    // A selection on its own only puts the badge on screen; the click is what
    // buys a translation. A card that is pinned, and the shortcut, which the
    // user presses on purpose, translate straight away.
    if (payload.immediate === true || pinned) run(value, true);
    else showBadge(value);
  });

  Glossy.listen("glossy://result", (event) => {
    const payload = (event && event.payload) || {};
    // The card may be one the history put back, in which case it names the entry
    // it came from; the shapes are the payload and a bare result for anything
    // that has no entry to name.
    showProfile();
    showStored(payload.result || payload, payload.historyId);
  });

  // Ctrl+Enter writes the translation back over the text it came from. The
  // card holds the translation, so the accelerator only says that the key was
  // pressed, and the card answers with the same write its own button makes.
  //
  // The field holds the key while the caret is in the grey original — the card
  // hands the accelerator over on focus — so a request that arrives anyway must
  // not write over the text the reader is in the middle of correcting.
  Glossy.listen("glossy://replace", () => {
    if (editing || !canOverwrite || !current || !current.translation) return;
    Glossy.render.overwrite(String(current.translation));
  });

  // The first screenshot has to download the recognition engine before it can
  // read anything, so the card stands where the translation will appear and says
  // what is being waited for.
  Glossy.listen("glossy://popup-wait", async (event) => {
    // The card goes up the moment a rectangle is accepted, before anything is
    // read: what is coming is either a first-use download of the text reader or
    // the recognition itself.
    document.getElementById("popupProfile").hidden = true;
    const waitingFor = String((event && event.payload) || "");
    resetLanguages();
    clearTimeout(closeTimer);
    Glossy.render.stopSpeaking();
    current = null;
    text = "";
    showWriteBack(false);
    serviceMenu = null;
    ticket += 1;
    headword.textContent = "";
    langbar.hidden = true;
    document.body.dataset.state = "loading";
    if (waitingFor === "engine") {
      Glossy.render.loading(content, { message: Glossy.i18n.t("popup.engineWait") });
    } else {
      // Reading the picture: the card is the shape of the answer that is
      // coming, exactly as it is while a selection is being translated.
      Glossy.render.loading(content, {
        provider: SERVICE_ENGINES[service],
        onChooseService: toggleServiceMenu,
      });
    }
    size = { width: 0, height: 0 };
    await place(true);
  });

  // Failed recognition has no text to retry.
  Glossy.listen("glossy://popup-error", async (event) => {
    resetLanguages();
    clearTimeout(closeTimer);
    Glossy.render.stopSpeaking();
    current = null;
    text = "";
    document.body.dataset.state = "error";
    Glossy.render.error(content, String((event && event.payload) || ""), null, {
      provider: SERVICE_ENGINES[service],
      onChooseService: toggleServiceMenu,
    });
    size = { width: 0, height: 0 };
    await place(true);
    scheduleAutoClose();
  });

  Glossy.listen("glossy://settings", async (event) => {
    // Whether the card draws the arrows that walk the history is a setting, and
    // the card on screen was drawn with the old one.
    const hadArrows = historyStepHandler() !== null;
    const previous = service;
    const ownChoice = choosingService;
    preferences = { ...preferences, ...(event.payload || {}) };
    applyAppearance();
    applyLanguage();
    // The engine may have been switched in the settings window, and another
    // engine offers other languages; the labels of the bar are translated too.
    await loadService();
    if (!ownChoice && document.body.dataset.state === "recognized") {
      await showRecognized(content.querySelector(".original")?.innerText || text);
      return;
    }
    if (!ownChoice && offlineText && previous === "offline" && service !== "offline") {
      await showBadge(text);
      return;
    }
    if (!langbar.hidden) showLanguages(current);
    const state = document.body.dataset.state;
    if (!state || state === "idle") return;
    // A card whose row of arrows the setting just turned on or off is drawn
    // again, so what it shows is what the setting now says.
    if (current && (historyStepHandler() !== null) !== hadArrows) draw(current);
    // A different width or text size also changes the card size.
    place(false);
  });

  /**
   * Puts the window back where the card needs it once a move has settled.
   *
   * Dragging the card runs a modal loop in the operating system that owns the
   * window's geometry for as long as it lasts, which can spoil two things: a
   * resize asked for while the drag was going on is dropped, so the card ends up
   * taller than its window with its bottom cut off and no scrollbar to reach it;
   * and the window is left wherever the pointer let go, which can be half off
   * the screen. Once the moves have stopped the card is placed again, which asks
   * the backend for the size the card needs and for the window to be clamped
   * back onto its monitor.
   */
  Glossy.listen("glossy://popup-moved", () => {
    // Every move restarts the wait, so this only runs after the drag: a window
    // in the middle of being dragged is being placed by the loop, not by us.
    clearTimeout(moveTimer);
    moveTimer = setTimeout(async () => {
      if (document.body.dataset.state === "idle") return;
      // The monitor the window ended up on is the one the card has to be
      // measured against now, not the one the anchor still names, so the anchor
      // is taken from where the window really is before the card is placed.
      await Glossy.invoke("popup_sync_anchor").catch(() => {});
      // Forgetting the recorded size is what makes the next placement ask for it
      // again. A placement that finds nothing to change writes the same spot
      // back, and the move it causes is not passed back to us.
      size = { width: 0, height: 0 };
      await place(false);
    }, 180);
  });

  /** Renders a sample card when the page is opened outside of Tauri. */
  function preview() {
    // Browser previews lack the native window that normally resizes to the card.
    card.style.maxWidth = "100%";
    card.style.maxHeight = "calc(100vh - 20px)";
    const sample = new URLSearchParams(location.search).get("sample") || "word";
    document.body.dataset.state = sample;

    if (sample === "badge") {
      // What a selection looks like before it is clicked: the icon alone.
      showBadge("running");
      return;
    }
    if (sample === "loading") {
      Glossy.render.loading(content, {
        provider: SERVICE_ENGINES[service],
        onChooseService: toggleServiceMenu,
      });
      return;
    }
    if (sample === "engine") {
      // The wait before the first screenshot, while the recognition engine is
      // being fetched.
      document.body.dataset.state = "loading";
      langbar.hidden = true;
      Glossy.render.loading(content, { message: Glossy.i18n.t("popup.engineWait") });
      return;
    }
    if (sample === "error") {
      Glossy.render.error(content, "Translation failed: the provider is unreachable.", () => run("running"), {
        provider: SERVICE_ENGINES[service],
        onChooseService: toggleServiceMenu,
      });
      return;
    }
    if (sample === "recognized") {
      // A screenshot that has been read and not yet translated: the state a
      // rectangle used to go straight past on its way to a provider.
      showRecognized(
        "Speech recognition is not the same thing as understanding.\nThe machine writes down what was said, and nothing more.",
      );
      return;
    }

    const value =
      sample === "sentence"
        ? "The quick brown fox jumps over the lazy dog, then it keeps on running."
        : "running";
    // The sample stands in for a real selection, so the card that switches
    // services has the text to translate again.
    text = value;
    headword.textContent = value;
    Glossy.invoke("translate_text", { text: value }).then((result) => {
      current = result;
      detected = result.sourceLang || "";
      draw(result);
      showLanguages(result);
    });
  }

  (async function start() {
    try {
      const settings = await Glossy.readSettings();
      if (settings) preferences = { ...preferences, ...settings };
    } catch (error) {
      console.warn("glossy: cannot read settings", error);
    }
    // The engine and its languages are known before the card is filled, so the
    // bar of the first result already leaves out what the engine cannot do.
    await loadLanguages();
    await loadService();
    applyAppearance();
    applyLanguage();
    showPin();
    showStar();
    if (!Glossy.live) preview();
  })();
})(window.Glossy);
