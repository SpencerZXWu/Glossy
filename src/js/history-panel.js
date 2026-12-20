(function (Glossy) {
  Glossy.createHistoryPanel = function ({ els, redrawing, keptIn, toggleKept, showToast, onHistoryChanged, STAR_ICON, COPY_ICON, REMOVE_ICON }) {
    let history = [];
    /** Reads the history the backend keeps and shows it. */
    async function loadHistory() {
      try {
        history = (await Glossy.invoke("history_list")) || [];
      } catch (error) {
        history = [];
      }
      renderHistory();
      onHistoryChanged?.();
    }

    /** The entries that match what the search box holds. */
    function matchingHistory() {
      const needle = els.historySearch.value.trim().toLowerCase();
      if (!needle) return history;
      return history.filter((entry) => {
        const result = entry.result || {};
        return (
          String(result.sourceText || "").toLowerCase().includes(needle) ||
          String(result.translation || "").toLowerCase().includes(needle)
        );
      });
    }

    function historyButton(labelKey, svg, onClick) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "history-button";
      button.title = Glossy.i18n.t(labelKey);
      button.setAttribute("aria-label", button.title);
      button.innerHTML = svg;
      button.addEventListener("click", (event) => {
        // The click would otherwise reach the entry and reopen it.
        event.stopPropagation();
        onClick();
      });
      return button;
    }

    /** Draws the history the backend keeps, keeping the keyboard on its row. */
    function renderHistory() {
      redrawing(drawHistory);
    }

    function drawHistory() {
      const entries = matchingHistory();
      els.historyList.innerHTML = "";

      entries.forEach((entry) => {
        const result = entry.result || {};
        const item = document.createElement("li");
        item.className = "history-item";
        item.tabIndex = 0;
        item.setAttribute("role", "listitem");
        item.title = Glossy.i18n.t("history.open");
        // Which entry the row is, so the keyboard can find it again after the
        // list is drawn again.
        item.dataset.id = String(entry.id);

        const body = document.createElement("div");
        body.className = "history-body";
        const source = document.createElement("div");
        source.className = "history-source";
        source.textContent = result.sourceText || "";
        const translation = document.createElement("div");
        translation.className = "history-translation";
        translation.textContent = result.translation || "";
        const meta = document.createElement("div");
        meta.className = "history-meta";
        meta.textContent = [
          Glossy.i18n.providerName(result.provider),
          new Date(Number(entry.at) * 1000).toLocaleString(),
        ].join(" · ");
        body.append(source, translation, meta);

        const actions = document.createElement("div");
        actions.className = "history-actions";
        const kept = keptIn(result) !== null;
        const star = historyButton(
          kept ? "history.unstar" : "history.star",
          STAR_ICON,
          () => toggleKept(result),
        );
        if (kept) star.dataset.state = "on";
        actions.append(
          star,
          historyButton("history.copy", COPY_ICON, async () => {
            const copied = await Glossy.invoke("copy_text", { text: String(result.translation || "") }).catch(
              () => false,
            );
            showToast(Glossy.i18n.t(copied ? "toast.copied" : "dev.copyFailure"));
          }),
          historyButton("history.remove", REMOVE_ICON, async () => {
            try {
              await Glossy.invoke("history_remove", { id: entry.id });
            } catch (error) {
              showToast(Glossy.errorMessage(error));
              return;
            }
            await loadHistory();
          }),
        );
        // The star and the two buttons belong to this entry, which is how the
        // keyboard finds the one it was on when the list is drawn again.
        for (const button of actions.children) button.dataset.id = String(entry.id);

        const open = () => Glossy.invoke("history_reopen", { id: entry.id }).catch(() => null);
        item.addEventListener("click", open);
        item.addEventListener("keydown", (event) => {
          if (event.target === item && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            open();
          }
        });

        item.append(body, actions);
        els.historyList.appendChild(item);
      });

      els.historyList.hidden = entries.length === 0;
      els.historyCount.textContent = history.length
        ? Glossy.i18n.t(
            entries.length === history.length ? "history.count" : "history.matching",
            entries.length,
            history.length,
          )
        : Glossy.i18n.t("history.empty");
    }

    async function clearHistory() {
      try {
        await Glossy.invoke("history_clear");
      } catch (error) {
        showToast(Glossy.errorMessage(error));
        return;
      }
      await loadHistory();
      showToast(Glossy.i18n.t("history.cleared"));
    }
    function historyNeighbor(result, direction) {
      if (!result) return null;
      const index = history.findIndex(({ result: item }) =>
        item.sourceText === result.sourceText && item.targetLang === result.targetLang);
      return index < 0 ? null : history[index - direction] || null;
    }
    return { historyNeighbor, loadHistory, renderHistory, historyButton, clearHistory };
  };
})(window.Glossy);
