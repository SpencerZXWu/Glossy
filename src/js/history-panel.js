(function (Glossy) {
  Glossy.createHistoryPanel = function ({ els, redrawing, keptIn, toggleKept, showToast, onHistoryChanged, STAR_ICON, COPY_ICON, REMOVE_ICON }) {
    let history = [], generation = 0;
    const t = (zh,en) => Glossy.i18n.language() === "zh" ? zh : en;
    const originName = origin => ({
      ai:t("大模型翻译","LLM translation"), compare:t("多服务对比","Comparison"), document:t("文档翻译","Document translation")
    })[origin] || "";
    const inFlight = new Set();
    async function openDocument(doc) {
      if (!["pending","ready"].includes(doc.status) || inFlight.has(doc.job)) return;
      inFlight.add(doc.job);
      try {
        await Glossy.invoke("open_document_download",{job:doc.job});
      } catch (error) {
        const messages = {
          pending:t("仍在翻译，请稍后再查。","Still translating. Check again later."),
          expired:t("查询已过期，请联系作者核对额度。","Query expired. Contact support to check credits."),
          "credit.offline":t("请先切换到在线服务。","Switch to an online service first."),
          "ai.docFailed":t("翻译失败，文档额度已退回。","Translation failed. Credits returned."),
          "credit.license":t("请先激活原来的云端额度。","Activate the original credits first.")
        };
        showToast(messages[String(error)] || t("无法打开，请检查网络或链接是否已过期。","Check your connection or whether the link expired."));
      } finally {
        inFlight.delete(doc.job);
        if (doc.status === "pending") await loadHistory();
      }
    }
    function documentButton(doc) {
      if (!doc || !["ready","pending"].includes(doc.status)) return null;
      const button=document.createElement("button");
      button.type="button";
      button.className="ghost document-history-action";
      button.textContent=doc.status==="ready"?t("下载译文","Download"):t("查询进度","Check status");
      button.title=t("在默认浏览器打开已完成的译文，链接可能过期。","Open completed translation in the browser. Links may expire.");
      button.onclick=event=>{event.stopPropagation();openDocument(doc);};
      return button;
    }
    Glossy.documentAction=job=>documentButton(history.find(e=>e.document?.job===job)?.document);
    /** Reads the history the backend keeps and shows it. */
    async function loadHistory() {
      const mine=++generation;
      const rows=await Glossy.invoke("history_list").catch(()=>[]);
      if(mine!==generation)return;
      history=rows||[];
      Glossy.credit?.refreshHistory?.();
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
          originName(entry.origin).toLowerCase().includes(needle) ||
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
        translation.textContent = entry.document ? ({
          ready:t("请及时下载，链接可能过期。","Download soon. The link may expire."),
          pending:t("可查询进度，完成后将在浏览器中打开。","Check progress to open the finished translation."),
          failed:t("翻译失败，额度已退回。","Translation failed. Credits returned."),
          expired:t("任务查询已过期。","Task query expired.")
        })[entry.document.status] : result.translation || "";
        const meta = document.createElement("div");
        meta.className = "history-meta";
        meta.textContent = [
          originName(entry.origin), Glossy.i18n.providerName(result.provider),
          new Date(Number(entry.at) * 1000).toLocaleString(),
        ].filter(Boolean).join(" · ");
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
        if (entry.document) {
          const remove=actions.lastElementChild;
          const button=documentButton(entry.document);
          actions.replaceChildren(...(button?[button]:[]),remove);
          item.title=button?.title || "";
        }
        // The star and the two buttons belong to this entry, which is how the
        // keyboard finds the one it was on when the list is drawn again.
        for (const button of actions.children) button.dataset.id = String(entry.id);

        const open = () => entry.document ? openDocument(entry.document) : Glossy.invoke("history_reopen", { id: entry.id }).catch(() => null);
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
      const rows=history.filter(e=>!e.document);
      const matches=({result:item})=>item.sourceText===result.sourceText && item.targetLang===result.targetLang;
      let index=rows.findIndex(e=>matches(e) && e.result.provider===result.provider && e.result.translation===result.translation);
      if(index<0) index=rows.findIndex(matches);
      return index<0 ? null : rows[index-direction] || null;
    }
    return { historyNeighbor, loadHistory, renderHistory, historyButton, clearHistory };
  };
})(window.Glossy);
