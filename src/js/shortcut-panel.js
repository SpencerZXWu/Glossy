(function (Glossy) {
  Glossy.createShortcutPanel = function (HOTKEYS, getStatus, showToast, scheduleSave, onConfirm) {
    function showHotkey(row, status) {
      // A recording owns the line while it is running: the event that ends it
      // writes the verdict, and the registration behind it follows a moment later.
      if (row.recording) return;
      // A combination the window handles itself is not registered with Windows, so
      // there is no verdict to report: its line says what the key does instead.
      if (row.local) {
        setHotkeyHint(
          row,
          "",
          Glossy.i18n.t("hotkey.values.confirm", Glossy.keycombo.spec(row.saved)),
        );
        return;
      }
      const reported = ((status && status.hotkeys) || []).find(
        (entry) => entry && entry.slot === row.name,
      );
      if (reported && reported.spec) {
        setHotkeyHint(row, "ok", Glossy.i18n.t(row.active, reported.spec));
      } else if (reported && reported.error) {
        setHotkeyHint(row, "bad", reported.error);
      } else {
        setHotkeyHint(row, "", Glossy.i18n.t("hotkey.none"));
      }
    }

    function showHotkeys(status) {
      for (const row of HOTKEYS) showHotkey(row, status);
    }

    function setHotkeyHint(row, tone, text) {
      if (tone) row.hint.dataset.tone = tone;
      else delete row.hint.dataset.tone;
      row.hint.textContent = text;
    }

    /** Keeps the field's placeholder and the record button in the set language. */
    function syncHotkeyLabels(row) {
      row.input.placeholder = Glossy.i18n.t(row.recording ? "hotkey.press" : "hotkey.empty");
      row.record.textContent = Glossy.i18n.t(row.recording ? "hotkey.cancel" : "hotkey.record");
    }

    function syncAllHotkeyLabels() {
      for (const row of HOTKEYS) syncHotkeyLabels(row);
    }

    function startHotkey(row) {
      if (row.recording) return;
      // Two recorders listening at once would fight over the same keystrokes.
      for (const other of HOTKEYS) if (other !== row) cancelHotkey(other);
      row.recording = true;
      row.input.value = "";
      row.input.dataset.recording = "true";
      syncHotkeyLabels(row);
      setHotkeyHint(row, "", Glossy.i18n.t("hotkey.press"));
      row.input.focus();
    }

    /** Leaves recording mode and puts the stored combination back on screen. */
    function stopHotkey(row) {
      row.recording = false;
      delete row.input.dataset.recording;
      row.input.value = row.saved;
      syncHotkeyLabels(row);
    }

    function cancelHotkey(row) {
      stopHotkey(row);
      showHotkey(row, getStatus());
    }

    /** Reads a combination off a keypress and hands it to the backend. */
    function recordHotkey(row, event) {
      if (event.isComposing || event.keyCode === 229 || event.repeat) return;
      if (event.key === "Escape" && !event.altKey && !event.metaKey) {
        event.preventDefault();
        cancelHotkey(row);
        return;
      }

      // Tab is how the keyboard leaves a field, and a recorder that swallowed it
      // would hold the keyboard for good - the field is reached by Tab in the
      // first place, and focusing it is what starts the recording. Plain Tab and
      // Shift+Tab leave it unchanged; a modified one is still a combination to
      // record, so `Ctrl+Tab` and `Ctrl+Shift+Tab` are still spelled out here.
      if (event.key === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey) {
        cancelHotkey(row);
        return;
      }

      event.preventDefault();
      const read = Glossy.keycombo.capture(event);
      if (read.problem === "modifiers") {
        setHotkeyHint(row, "", Glossy.i18n.t("hotkey.press"));
        return;
      }
      if (read.problem === "unknown") {
        setHotkeyHint(row, "bad", Glossy.i18n.t("hotkey.unsupported", read.key || "?"));
        return;
      }
      if (read.problem === "nomod" && !(row.local && read.spec === "Enter")) {
        setHotkeyHint(row, "bad", Glossy.i18n.t("hotkey.hold"));
        return;
      }

      const clash = Glossy.keycombo.conflict(read.spec);
      if (clash === "blocked") {
        stopHotkey(row);
        setHotkeyHint(row, "bad", Glossy.i18n.t("hotkey.blocked", read.spec));
        return;
      }

      if (HOTKEYS.some(other => other !== row && other.saved &&
          Glossy.keycombo.normalize(other.saved) === Glossy.keycombo.normalize(read.spec))) {
        cancelHotkey(row);
        setHotkeyHint(row, "bad", Glossy.i18n.t("hotkey.taken", read.spec));
        return;
      }
      row.saved = read.spec;
      // A combination this window answers to itself takes effect at once: the box
      // below is listening for it, and a reader who just recorded one will try it
      // without saving first.
      if (row.local) {
        onConfirm(Glossy.keycombo.spec(read.spec));
      }
      stopHotkey(row);
      setHotkeyHint(row, "", Glossy.i18n.t("hotkey.recorded", read.spec));
      // The warning outlives the line: the registration that follows replaces it
      // with the verdict either way.
      if (clash === "busy") showToast(Glossy.i18n.t("hotkey.busy", read.spec));
      scheduleSave();
    }
    return { showHotkeys, syncAllHotkeyLabels, startHotkey, cancelHotkey, recordHotkey, stopHotkey, setHotkeyHint };
  };
})(window.Glossy);
