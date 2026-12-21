(function (Glossy) {
  const normalize = (text) => String(text || "").replace(/\s+/gu, " ").replace(/([.!?。！？]) +/gu, "$1").trim();
  function aligned(result) {
    const pairs = result?.pairs;
    return Array.isArray(pairs) && pairs.length > 1
      && pairs.every(p => typeof p.source === "string" && typeof p.translation === "string" && p.source.trim() && p.translation.trim())
      && normalize(pairs.map(p => p.source).join("")) === normalize(result.sourceText)
      && normalize(pairs.map(p => p.translation).join("")) === normalize(result.translation);
  }
  function sequence(current, entries) {
    const results = (Array.isArray(entries) ? entries : []).map(entry => entry.result).filter(Boolean);
    if (!current) return { results: [], index: -1 };
    const index = results.findIndex(result => result.sourceText === current.sourceText && result.targetLang === current.targetLang);
    if (index < 0) { results.unshift(current); return { results, index: 0 }; }
    results[index] = current;
    return { results, index };
  }
  Glossy.reading = { aligned, sequence };
})(window.Glossy = window.Glossy || {});
