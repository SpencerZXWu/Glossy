// Contour lines behind the live example.
const waves = document.querySelector("#waves");
for (let i = 0; i < 42; i++) {
  const path = document.createElementNS(waves.namespaceURI, "path");
  const t = i / 41;
  path.setAttribute("d", `M-50 ${390 + 265*t} C 410 ${605 + 85*t} 650 ${165 + 356*t} 953 ${350 + 182*t} S 1340 ${635 - 210*t} 1580 ${70 + 233*t}`);
  path.setAttribute("opacity", .1 + .21 * Math.sin(Math.PI * t));
  waves.append(path);
}

const statusLine = document.querySelector("[role=status]");
const language = statusLine.textContent;
let timer;
function feedback(text) {
  clearTimeout(timer);
  statusLine.textContent = text;
  timer = setTimeout(() => { statusLine.textContent = language; }, 2400);
}

const save = document.querySelector("#save");
const key = "glossy.example.serendipity";
function saved(on) {
  save.setAttribute("aria-pressed", String(on));
  save.title = on ? "取消收藏" : "在此浏览器收藏示例";
}
try { saved(localStorage.getItem(key) === "1"); } catch { /* Storage may be disabled. */ }
save.onclick = () => {
  const on = save.getAttribute("aria-pressed") !== "true";
  saved(on);
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
    feedback(on ? "已收藏在此浏览器中" : "已取消收藏");
  } catch {
    feedback(on ? "仅在当前页面收藏" : "已取消收藏");
  }
};

document.querySelector("#copy").onclick = async () => {
  const meaning = document.querySelector(".meaning span");
  try {
    await navigator.clipboard.writeText(meaning.textContent);
    feedback("已复制释义");
  } catch {
    getSelection().selectAllChildren(meaning);
    feedback("已选中释义，请手动复制");
  }
};
document.querySelector("#speak").onclick = () => {
  if (!window.speechSynthesis) return feedback("浏览器不支持朗读");
  speechSynthesis.cancel();
  const word = new SpeechSynthesisUtterance(document.querySelector(".word strong").textContent);
  word.lang = "en-US";
  word.rate = .88;
  word.onerror = event => {
    if (!["canceled", "interrupted"].includes(event.error)) feedback("请检查浏览器英文语音设置");
  };
  speechSynthesis.speak(word);
};

const sections = [...document.querySelectorAll("nav a, .nav-download")];
function markSection() {
  const current = sections.find(link => link.hash === location.hash);
  for (const link of sections) {
    if (link === current) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", markSection);
markSection();
