// Pointer reflections affect only the surface under the pointer.
(() => {
  const fine = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  const art = document.querySelector(".orbit-art");
  let frame, surface;
  function clear() {
    surface?.style.removeProperty("--x");
    surface?.style.removeProperty("--y");
    surface = null;
  }
  document.addEventListener("pointermove", event => {
    if (!fine.matches || event.pointerType === "touch") return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const target = event.target.closest(".glass,.grid details,.package,.examples summary,.element,.directory");
      if (target !== surface) clear();
      if (target) {
        surface = target;
        const rect = target.getBoundingClientRect();
        target.style.setProperty("--x", (event.clientX - rect.left) + "px");
        target.style.setProperty("--y", (event.clientY - rect.top) + "px");
      }
      if (art && event.target.closest(".pro-cover")) {
        art.style.setProperty("--tx", (event.clientX / innerWidth - .5) * 16 + "px");
        art.style.setProperty("--ty", (event.clientY / innerHeight - .5) * 12 + "px");
      }
    });
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => {
    cancelAnimationFrame(frame);
    clear();
  });
  // Keep a preview visible in the desktop gallery. Phones use a normal accordion.
  const desktop = matchMedia("(min-width:801px)");
  desktop.addEventListener("change", () => {
    const gallery = document.querySelector(".examples");
    if (desktop.matches && gallery && !gallery.querySelector("details[open]")) {
      gallery.querySelector("details").open = true;
    }
  });
  document.querySelectorAll(".examples summary").forEach(summary => {
    summary.addEventListener("click", event => {
      if (summary.parentElement.open && desktop.matches) event.preventDefault();
    });
  });
})();
