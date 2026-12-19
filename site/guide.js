const search = document.querySelector("#search");
const links = [...document.querySelectorAll(".toc a")];
const chapters = links.map(link => document.querySelector(link.hash));
const normalize = value => value.toLowerCase().replace(/\s+/g, "");
const text = chapters.map(section => normalize(section.textContent));

function filter() {
  const query = normalize(search.value);
  let count = 0;
  chapters.forEach((section, i) => {
    const match = text[i].includes(query);
    section.hidden = links[i].hidden = !match;
    if (match) count++;
  });
  document.querySelector("#matches").textContent = !query ? "" :
    count ? "找到 " + count + " 个相关主题" : "没有找到相关主题。试试“截图”“离线”或“快捷键”。";
}
search.addEventListener("input", () => {
  filter();
  window.scrollTo({top: 0, behavior: "instant"});
});
function highlight() {
  const target = links.find(link => link.hash === location.hash);
  if (target?.hidden) {
    search.value = "";
    filter();
    document.querySelector(target.hash).scrollIntoView();
  }
  for (const link of links) {
    if (link === target) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", highlight);
window.addEventListener("pageshow", () => { filter(); highlight(); });
