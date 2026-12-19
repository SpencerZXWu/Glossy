// The checked-in HTML works on its own. Refresh the copy in the Pages runner.
import { readFileSync, writeFileSync } from "node:fs";
import versionTitle from "../src/js/versions.js";
import "./site-preview.mjs";

const release = JSON.parse(readFileSync(0, "utf8"));
const tag = release.tag_name;
if (!/^v\d+\.\d+\.\d+$/.test(tag) || release.draft || release.prerelease) {
  throw Error("Expected a stable release tag");
}
const file = new URL("../site/index.html", import.meta.url);
const version = tag.slice(1);
const title = versionTitle(version);
const html = readFileSync(file, "utf8")
  .replace(/releases\/download\/v\d+\.\d+\.\d+/g, "releases/download/" + tag)
  .replace(/Glossy_\d+\.\d+\.\d+_/g, "Glossy_" + version + "_")
  .replace(/<span>v\d+\.\d+\.\d+<\/span> [^<]*<svg>/, "<span>" + tag + "</span> " + title.slice(version.length).trim() + " <svg>");
const files = new Set([...html.matchAll(/releases\/download\/[^/]+\/([^"]+)"/g)].map(m => m[1]));
if (files.size !== 4) throw Error("Expected three packages and checksums");
for (const name of files) {
  if (!release.assets.some(a => a.name === name && a.state === "uploaded" && a.size > 0)) {
    throw Error("Release file unavailable: " + name);
  }
}
// Keep the guide's deep links working under the project Pages subdirectory.
const pages = new Map([["index.html", html]]);
for (const name of ["guide.html", "support.html"]) {
  pages.set(name, readFileSync(new URL(name, file), "utf8"));
}
for (const [name, page] of pages) {
  for (const [, href] of page.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
    if (href.startsWith("https://")) continue;
    const target = new URL(href, new URL(name, file));
    const path = target.pathname.split("/").pop() || "index.html";
    const content = pages.get(path);
    if (!content || (target.hash && !content.includes('id="' + target.hash.slice(1) + '"'))) {
      throw Error("Broken link in " + name + ": " + href);
    }
  }
}
writeFileSync(file, html);
console.log(title, [...files]);
