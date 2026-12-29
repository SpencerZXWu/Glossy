(function (Glossy) {
  // Delegation also covers tools and menus inserted after translation.
  Glossy.createMotion = function (popup) {
    const root = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const group = popup ? "popup" : "buttons";
    const enabled = () => !reduce.matches && !root.dataset.motionOff?.split(" ").includes(group);
    // Give long values a separate clipping box. Language and service lists
    // are rebuilt dynamically, so restore the display after a list refresh.
    if ("HTMLSelectedContentElement" in window && CSS.supports("appearance", "base-select")) {
      for (const select of document.querySelectorAll("select:not([multiple])")) {
        const ensureLabel = () => {
          if (select.firstElementChild?.tagName === "BUTTON") {
            // Updating an option in place (e.g. detected language) does not
            // refresh Chromium's selectedcontent clone until selection changes.
            const value = select.querySelector("selectedcontent");
            const text = select.selectedOptions[0]?.textContent || "";
            if (value && value.textContent !== text) value.textContent = text;
            return;
          }
          const label = document.createElement("button");
          label.type = "button";
          label.appendChild(document.createElement("selectedcontent"));
          select.prepend(label);
        };
        ensureLabel();
        new MutationObserver(ensureLabel).observe(select, { childList: true, subtree: true, characterData: true });
      }
    }
    const selector = "button:not(select > button):not(:disabled):not(.nav-item):not(.nav-group):not(.sponsor-link):not(#projectLink):not(.brand)";
    function apply(disabled) {
      const value = Array.isArray(disabled) ? disabled.join(" ") : "";
      if (root.dataset.motionOff === value) return;
      root.dataset.motionOff = value;
      Glossy.elementArt?.refresh();
    }
    const halo = document.createElement("div");
    halo.className = "button-halo";
    halo.setAttribute("aria-hidden", "true");
    document.body.appendChild(halo);
    let target, fade;
    function hideHalo() {
      target = null;
      halo.style.opacity = "0";
    }
    document.addEventListener("pointermove", event => {
      const button = event.target.closest(selector);
      if (!enabled() || event.pointerType === "touch") return hideHalo();
      if (!button) {
        if (target && !fade) fade = setTimeout(() => { fade = 0; hideHalo(); }, 80);
        return;
      }
      clearTimeout(fade);
      fade = 0;
      if (target === button) return;
      const box = button.getBoundingClientRect();
      const previous = target?.getBoundingClientRect();
      target = button;
      const distant = !previous || Math.hypot(box.left-previous.left, box.top-previous.top) > 240;
      if (distant) {
        halo.style.transition = "none";
        halo.style.opacity = "0";
      }
      Object.assign(halo.style, {
        transform: "translate(" + box.left + "px," + box.top + "px)",
        width: box.width + "px", height: box.height + "px",
        borderRadius: getComputedStyle(button).borderRadius,
      });
      if (distant) {
        void halo.offsetWidth;
        halo.style.removeProperty("transition");
      }
      halo.style.opacity = "1";
    });
    document.addEventListener("scroll", hideHalo, true);
    window.addEventListener("resize", hideHalo);
    document.documentElement.addEventListener("pointerleave", hideHalo);
    document.addEventListener("click", event => {
      hideHalo();
      const button = event.target.closest(selector);
      if (!button || !enabled()) return;
      button.animate([{ scale: ".92", boxShadow: "inset 0 0 0 18px var(--accent-soft)" },
        { scale: "1.04" }, { scale: "1", boxShadow: "inset 0 0 0 0 transparent" }],
        { duration: 240, easing: "ease-out" });
      button.querySelector("svg")?.animate([{ rotate: "-12deg" }, { rotate: "6deg" }, { rotate: "0deg" }],
        { duration: 260, easing: "ease-out" });
    }, true);

    if (popup) {
      const content = document.getElementById("content");
      let previous;
      new MutationObserver(() => {
        if (!enabled() || !content.firstChild || document.body.dataset.state === "idle") return;
        previous?.cancel();
        previous = content.animate([{ opacity: .5, translate: "0 5px" }, { opacity: 1, translate: "0 0" }],
          { duration: 180, easing: "cubic-bezier(.2,.75,.25,1)" });
      }).observe(content, { childList: true });
    }

    function gather(button) {
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      for (let i = 0; i < 68; i++) {
        const beam = document.createElement("i");
        beam.className = "charge-beam";
        beam.setAttribute("aria-hidden","true");
        const dx = Math.random() * innerWidth - x, dy = Math.random() * innerHeight - y;
        const length = Math.hypot(dx, dy);
        const distance = Math.max(160, length);
        Object.assign(beam.style, {left:x+"px", top:y+"px", rotate:Math.atan2(dy,dx)+"rad"});
        document.body.appendChild(beam);
        const flight = beam.animate([
          {transform:"translateX("+distance+"px) scaleX(.2)",opacity:0},
          {transform:"translateX("+distance*.67+"px) scaleX(1)",opacity:.8,offset:.43},
          {transform:"translateX(0) scaleX(.1)",opacity:1}
        ], { duration: 410 + Math.random()*180, delay: Math.random()*310, easing:"ease-in" });
        flight.finished.then(()=>beam.remove(),()=>beam.remove());
      }
    }

    function burst(button, quiet) {
      const box = button.getBoundingClientRect();
      const colors = ["var(--accent)", "#ffc759", "#ff7095", "#65daba", "#a28cff"];
      const count = quiet ? 9 : 156;
      for (let i = 0; i < count; i++) {
        const ribbon = document.createElement("i");
        ribbon.className = "sponsor-ribbon";
        ribbon.setAttribute("aria-hidden", "true");
        ribbon.style.left = box.left + box.width / 2 + "px";
        ribbon.style.top = box.bottom - 5 + "px";
        ribbon.style.backgroundColor = colors[i % colors.length];
        document.body.appendChild(ribbon);
        const vx = quiet ? (Math.random()-.5)*95 : (Math.random()*innerWidth-box.left)*1.18;
        const vy = quiet ? Math.random()*30-6 : innerHeight*(Math.random()*1.25-.22);
        const spin = (Math.random() - .5) * 1500;
        const frames = Array.from({ length: 19 }, (_, step) => {
          const t = step / 18;
          const x = vx * (1 - (1 - t) ** 2);
          const y = vy * t + (quiet ? 14 : innerHeight*.78) * t*t;
          return {
            transform: "translate(" + x + "px," + y + "px) rotate(" + spin*t + "deg) rotateY(" + spin*2*t + "deg)",
            opacity: Math.min(1, (1-t)*3),
          };
        });
        const flight = ribbon.animate(frames, { duration: quiet ? 280 : 1200 + Math.random()*680 });
        flight.finished.then(() => ribbon.remove(), () => ribbon.remove());
      }
    }

    let busy = false;
    function sponsor(button, open) {
      button.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        button.setAttribute("aria-busy", "true");
        try {
          const quiet = reduce.matches;
          if (!quiet) gather(button);
          button.classList.add("charging");
          await new Promise(resolve => setTimeout(resolve, quiet ? 160 : 900));
          button.classList.remove("charging");
          burst(button, quiet);
          if (!quiet) button.animate([{ scale: "1.17" }, { scale: ".96" }, { scale: "1" }], { duration: 380 });
          await new Promise(resolve => setTimeout(resolve, quiet ? 200 : 820));
          await open();
        } finally {
          button.classList.remove("charging");
          button.removeAttribute("aria-busy");
          busy = false;
        }
      });
    }
    return { apply, sponsor };
  };
})(window.Glossy);
