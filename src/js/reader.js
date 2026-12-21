(async function (Glossy) {
  let result = null, view = "compare", ticket = 0;
  let results = [], index = -1;
  let historyTicket = 0;
  const previous = document.getElementById("previous"), nextButton = document.getElementById("next");
  const position = document.getElementById("position");
  const target = document.getElementById("text"), status = document.getElementById("status");
  const t = key => Glossy.i18n.t("reading." + key);
  function passage(text, key) {
    const section = document.createElement("section"), heading = document.createElement("h2"), body = document.createElement("div");
    heading.textContent = t(key); body.className = "passage"; body.textContent = text || "";
    section.append(heading, body); return section;
  }
  function draw() {
    previous.disabled = index < 0 || index >= results.length - 1;
    nextButton.disabled = index <= 0;
    position.textContent = index < 0 ? "" : Glossy.i18n.t("reading.position", results.length - index, results.length);
    target.replaceChildren();
    document.querySelectorAll("[data-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === view)));
    status.textContent = !result ? t("empty") : view === "compare" && !Glossy.reading.aligned(result) ? t("fallback") : "";
    if (!result) return;
    if (view !== "compare") { target.append(passage(view === "source" ? result.sourceText : result.translation, view)); return; }
    const pairs = Glossy.reading.aligned(result) ? result.pairs : [{ source: result.sourceText, translation: result.translation }];
    for (const pair of pairs) { const row = document.createElement("div"); row.className = "row"; row.append(passage(pair.source, "source"), passage(pair.translation, "translation")); target.append(row); }
  }
  async function refresh() {
    const mine = ++ticket;
    ++historyTicket;
    const [next, entries] = await Promise.all([Glossy.invoke("reading_result"), Glossy.invoke("history_list")]);
    if (mine !== ticket) return;
    result = next;
    ({ results, index } = Glossy.reading.sequence(result, entries));
    draw(); window.scrollTo(0, 0);
  }
  function step(direction) {
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= results.length) return;
    index = destination; result = results[index]; draw(); window.scrollTo(0, 0);
  }
  previous.addEventListener("click", () => step(1));
  nextButton.addEventListener("click", () => step(-1));
  document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => { view = button.dataset.view; draw(); }));
  const pin = document.getElementById("pin");
  pin.addEventListener("change", async () => {
    const wanted = pin.checked; pin.disabled = true;
    try { await Glossy.invoke("reading_pin", { pinned: wanted }); }
    catch (error) { pin.checked = !wanted; status.textContent = Glossy.errorMessage(error); }
    finally { pin.disabled = false; }
  });
  try {
    const settings = await Glossy.invoke("get_settings"); Glossy.i18n.set(settings?.uiLang || "system"); Glossy.i18n.apply(document);
    await Glossy.listen("glossy://reading", () => refresh().catch(error => { status.textContent = Glossy.errorMessage(error); }));
    await Glossy.listen("glossy://history", async () => {
      const mine = ticket, historyMine = ++historyTicket;
      try {
        const entries = await Glossy.invoke("history_list");
        if (mine !== ticket || historyMine !== historyTicket) return;
        ({ results, index } = Glossy.reading.sequence(result, entries)); draw();
      } catch (error) { status.textContent = Glossy.errorMessage(error); }
    });
    await refresh();
  } catch (error) { status.textContent = Glossy.errorMessage(error); }
})(window.Glossy);
