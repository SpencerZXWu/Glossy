(function (Glossy) {
  const { build, orbit, project } = Glossy.atomModel;
  const field = document.querySelector(".element-field");
  const light = field.querySelector(".element-light");
  const signature = document.getElementById("elementSignature");
  const sidebar = document.getElementById("sidebar");
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
  const enabled = name => !reduced.matches && !document.documentElement.dataset.motionOff?.split(" ").includes(name);
  const atom = document.createElement("canvas");
  atom.className = "atom";
  atom.setAttribute("aria-hidden", "true");
  field.appendChild(atom);
  const ctx = atom.getContext("2d");
  let model, page, pointer, frame, last, accent, sprites;
  let time = 0, yaw = 0, pitch = 0, zoom = 1, visible = true;
  const controls = "input, textarea, select, button, a[href], label, summary, [contenteditable=true], [role=button], [role=option], [role=combobox]";
  let hovering = false, speed = .22;

  // Cache highlights and curved shading once per accent, not once per particle.
  function sphere(tone, edge) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 64;
    const c = tile.getContext("2d");
    const g = c.createRadialGradient(17, 12, 5, 26, 23, 44);
    g.addColorStop(0, tone);
    g.addColorStop(.16, tone);
    g.addColorStop(1, edge);
    c.fillStyle = g;
    c.beginPath();
    c.arc(32, 32, 31.5, 0, 2 * Math.PI);
    c.fill();
    // Fine, deterministic grain breaks up the smooth gradient on the nucleus.
    if (tone !== edge) {
      const image = c.getImageData(0, 0, 64, 64);
      for (let i = 0; i < image.data.length; i += 4) {
        const noise = 10 * Math.sin(i * .84) * Math.cos(i * i);
        for (let j = 0; j < 3; j++) image.data[i+j] += noise;
      }
      c.putImageData(image, 0, 0);
    }
    return tile;
  }

  function render(px, py, interactive) {
    const items = [];
    const tau = Math.PI * 2;
    const depthOrder = (a,b) => a.z - b.z;
    model.layers.forEach((layer, level) => {
      const point = orbit(layer, time, yaw, pitch);
      let from = project(point(0));
      for (let i = 1; i <= 96; i++) {
        const to = project(point(tau * i / 96));
        items.push({ from, to, z: (from.z + to.z) / 2 });
        from = to;
      }
      for (let i = 0; i < layer.count; i++) {
        const a = tau * i / layer.count + level * .71 + time * layer.plane[2];
        const e = project(point(a));
        const dx = e.x - px, dy = e.y - py;
        const d = Math.hypot(dx, dy);
        const force = interactive ? 39 * Math.max(0, 1 - d / 110) ** 2 : 0;
        e.x += force * (d < 1 ? Math.cos(a) : dx/d);
        e.y += force * (d < 1 ? Math.sin(a) : dy/d);
        items.push({ ...e, kind: "electron", r: 5.6 * e.scale + force * .067 });
      }
    });
    const turn = time * .17 + yaw * 1.6;
    const c = Math.cos(turn), s = Math.sin(turn);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const pull = interactive ? 16 / Math.max(100, Math.hypot(px, py)) : 0;
    for (const p of model.particles) {
      const z = p.z*c - p.x*s;
      const q = project({ x: p.x*c + p.z*s + px*pull, y: p.y*cp - z*sp + py*pull, z: p.y*sp + z*cp });
      items.push({ ...q, kind: p.proton ? "proton" : "neutron", r: 9.1 * q.scale });
    }

    ctx.strokeStyle = ctx.fillStyle = accent;
    ctx.lineCap = "round";
    for (const p of items.sort(depthOrder)) {
      if (p.from) {
        ctx.globalAlpha = .40 + .00155*p.z;
        ctx.lineWidth = 1.65 + .004*p.z;
        ctx.beginPath();
        ctx.moveTo(p.from.x, p.from.y);
        ctx.lineTo(p.to.x, p.to.y);
        ctx.stroke();
        continue;
      }
      if (p.kind === "electron") {
        ctx.globalAlpha = .16;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r*1.85, 0, tau);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, .89 + p.z*.0018);
      } else {
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(sprites[p.kind], p.x-p.r, p.y-p.r, p.r*2, p.r*2);
    }
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    frame = 0;
    if (!model || !visible || document.hidden) return;
    const running = enabled("orbit");
    const dt = last ? Math.min(.08, (now-last)/1000) : .033;
    if (running && dt < .03) return schedule();
    last = now;
    if (running) {
      const engaged = hovering || (document.hasFocus() && document.activeElement?.closest(controls));
      speed += ((engaged ? .075 : .22) - speed) * (1 - Math.exp(-dt * 5));
      time += dt * speed;
    }
    const box = atom.getBoundingClientRect();
    if (!box.width) return;
    const p = enabled("interaction") && pointer;
    const x = p ? (p.x - box.left) / box.width - .5 : 0;
    const y = p ? (p.y - box.top) / box.height - .5 : 0;
    const proximity = p ? Math.max(0, 1 - Math.hypot(x,y) * 1.55) : 0;
    const smooth = enabled("interaction") ? 1 - Math.exp(-dt*9) : 1;
    const targetYaw = .38*Math.tanh(2*x), targetPitch = -.35*Math.tanh(2*y);
    const targetZoom = 1 + .16*proximity;
    yaw += (targetYaw-yaw)*smooth;
    pitch += (targetPitch-pitch)*smooth;
    zoom += (targetZoom-zoom)*smooth;
    const pixels = Math.round(box.width * Math.min(2.5, Math.max(1.5, devicePixelRatio)));
    if (atom.width !== pixels) atom.width = atom.height = pixels;
    const color = getComputedStyle(atom).color;
    if (accent !== color) {
      accent = color;
      sprites = {
        proton: sphere(accent, "#15233c"),
        neutron: sphere("#b3c1cd", "#263349"),
        electron: sphere(accent, accent),
      };
    }
    const scale = zoom * model.size / 565;
    ctx.resetTransform();
    ctx.clearRect(0, 0, pixels, pixels);
    ctx.setTransform(pixels*scale, 0, 0, pixels*scale, pixels/2, pixels/2);
    render(x/scale, y/scale, Boolean(p));
    if (running || Math.abs(targetYaw-yaw)+Math.abs(targetPitch-pitch)+Math.abs(targetZoom-zoom) > .001) schedule();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function refresh(pointerOnly = false) {
    const p = pointer;
    const nav = sidebar.getBoundingClientRect();
    const x = p && enabled("light") ? p.x/innerWidth - .5 : 0;
    const y = p && enabled("light") ? p.y/innerHeight - .5 : 0;
    const position = offset => Math.max(0, Math.min(100, 50 - 56 * offset)) + "%";
    light.style.backgroundPosition = position(x) + " " + position(y) + ", " +
      position(.72*x - .3*y) + " " + position(.72*y + .3*x);
    if (p && enabled("navigation")) {
      sidebar.style.setProperty("--spot-strength", String(Math.max(0, 1 - Math.max(p.x-nav.right, nav.top-p.y, 0)/65)));
      sidebar.style.setProperty("--spot-x", p.x - nav.left + "px");
      sidebar.style.setProperty("--spot-y", p.y - nav.top + "px");
    } else {
      sidebar.style.setProperty("--spot-strength", "0");
    }
    if (!pointerOnly || enabled("interaction")) schedule();
  }
  function reset() {
    pointer = null;
    refresh();
  }
  document.addEventListener("pointermove", event => {
    if (reduced.matches || event.pointerType === "touch") return;
    pointer = { x: event.clientX, y: event.clientY };
    refresh(true);
  });
  document.addEventListener("pointerover", event => {
    hovering = event.pointerType !== "touch" && Boolean(event.target.closest(controls));
  });
  document.documentElement.addEventListener("pointerleave", () => { hovering = false; });
  // Free the HiDPI backing store while in the tray, without resetting the
  // orbit or pointer. A short delay avoids reallocating on quick switches.
  let releaseCanvas;
  function syncVisibility() {
    clearTimeout(releaseCanvas);
    if (!document.hidden) {
      last = 0;
      schedule();
      return;
    }
    releaseCanvas = setTimeout(() => {
      if (!document.hidden) return;
      atom.width = atom.height = 1;
      sprites = accent = null;
    }, 15000);
  }
  document.addEventListener("visibilitychange", syncVisibility);
  syncVisibility();
  document.querySelector("main").addEventListener("scroll", schedule, { passive: true });
  reduced.addEventListener("change", reset);
  new ResizeObserver(schedule).observe(atom);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(atom);
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true });

  function setVersion(version) {
    const element = Glossy.versionTitle.elementFor(version);
    if (!element) return;
    signature.hidden = false;
    signature.querySelector("strong").textContent = element.name;
    signature.querySelector("small").textContent = element.english;
    model = build(element);
    schedule();
  }
  function showPage(name) {
    const next = document.getElementById("page-" + name);
    const host = name === "updates" ? signature : field;
    if (atom.parentNode !== host) host.appendChild(atom);
    if (page && next !== page && enabled("navigation")) {
      next.animate([{ opacity: .55, translate: "0 9px" }, { opacity: 1, translate: "0 0" }],
        { duration: 250, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    page = next;
    schedule();
  }
  sidebar.addEventListener("click", event => {
    const button = event.target.closest(".nav-item");
    if (!button || !enabled("navigation")) return;
    button.querySelector("svg")?.animate([{ scale: 1 }, { scale: .8 }, { scale: 1.16 }, { scale: 1 }],
      { duration: 300, easing: "ease-out" });
  });
  Glossy.elementArt = { setVersion, showPage, refresh };
})(window.Glossy);
