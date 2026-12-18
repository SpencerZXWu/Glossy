// Run with node scripts/site-preview.mjs before serving site/ locally.
// Only ship files required by the popup, never the desktop or server config.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const source = new URL("../src/", import.meta.url);
const target = new URL("../site/app/", import.meta.url);
const popup = readFileSync(new URL("popup.html", source), "utf8");
const assets = [...popup.matchAll(/(?:src|href)="((?:js|styles|images)\/[\w.-]+)"/g)];
for (const [, file] of assets) {
  if (file === "js/bridge.js") continue;
  const dest = new URL(file, target);
  mkdirSync(new URL(".", dest), { recursive: true });
  copyFileSync(new URL(file, source), dest);
}
const entry = '<script src="js/bridge.js"></script>';
if (!popup.includes(entry)) throw Error("Check popup entry point before publishing");
writeFileSync(new URL("popup.html", target),
  popup.replace(entry, '<script src="../example.js"></script>'));
