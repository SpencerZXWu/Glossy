// Contour lines behind the live example.
const waves = document.querySelector("#waves");
for (let i = 0; i < 42; i++) {
  const path = document.createElementNS(waves.namespaceURI, "path");
  const t = i / 41;
  path.setAttribute("d", `M-50 ${390 + 265*t} C 410 ${605 + 85*t} 650 ${165 + 356*t} 953 ${350 + 182*t} S 1340 ${635 - 210*t} 1580 ${70 + 233*t}`);
  path.setAttribute("opacity", .1 + .21 * Math.sin(Math.PI * t));
  waves.append(path);
}

const frame = document.querySelector(".example iframe");
const box = frame.parentElement;
const word = document.querySelector("mark span");
const theme = document.querySelector("#theme");
const statusLine = document.querySelector("[role=status]");
const prompt = statusLine.textContent;
let timer;
let height = 336;
function sizeExample() {
  const scale = Math.min(1, box.clientWidth / 376);
  frame.style.transform = "scale(" + scale + ")";
  frame.height = height;
  box.style.height = Math.ceil(height * scale) + "px";
}
new ResizeObserver(sizeExample).observe(box);
theme.onclick = () => {
  const dark = theme.getAttribute("aria-pressed") !== "true";
  theme.setAttribute("aria-pressed", dark);
  theme.textContent = dark ? "切换浅色" : "切换深色";
  frame.style.colorScheme = dark ? "dark" : "light";
  frame.contentWindow.postMessage({ type: "preview-theme", dark }, location.origin);
};
window.addEventListener("message", event => {
  if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
  const data = event.data;
  switch (data?.type) {
    case "preview-height":
      height = Math.min(560, Math.max(250, data.height));
      sizeExample();
      break;
    case "preview-message":
      clearTimeout(timer);
      statusLine.textContent = data.text;
      timer = setTimeout(() => { statusLine.textContent = prompt; }, 2400);
      break;
    case "preview-replace":
      word.textContent = word.textContent === "serendipity" ? data.text : "serendipity";
      break;
    case "preview-ocr":
      document.querySelector("#screenshot").open = true;
      location.hash = "screenshot";
      break;
    case "preview-guide":
      location.hash = "start";
      break;
  }
});

const sections = [...document.querySelectorAll("nav a, .nav-download")];
function markSection() {
  const current = sections.find(link => link.hash && link.hash === location.hash);
  for (const link of sections) {
    if (link === current) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", markSection);
markSection();
