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
  .replace(/releases\/(tag|download)\/v\d+\.\d+\.\d+/g, "releases/$1/" + tag)
  .replace(/Glossy_\d+\.\d+\.\d+_/g, "Glossy_" + version + "_")
  .replace(/<span>v\d+\.\d+\.\d+<\/span> [^<]*<svg>/, "<span>" + tag + "</span> " + title.slice(version.length).trim() + " <svg>");
const files = new Set([...html.matchAll(/releases\/download\/[^/]+\/([^"]+)"/g)].map(m => m[1]));
if (files.size !== 4) throw Error("Expected three packages and checksums");
for (const name of files) {
  if (!release.assets.some(a => a.name === name && a.state === "uploaded" && a.size > 0)) {
    throw Error("Release file unavailable: " + name);
  }
}
writeFileSync(file, html);
console.log(title, [...files]);
