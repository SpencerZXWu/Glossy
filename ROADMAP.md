# Glossy roadmap

当前优先任务：基于正式发布的 4.2.1，完成 4.2.2 的 issue #2（本机调用接口）与 #3（截图静止画面）。其他开发顺延，本修正版不包含会员、激活或术语库草稿。详见 [CHANGELOG.md](CHANGELOG.md) 与[本机接口指南](docs/LOCAL-API.md)。

## Historical roadmap

Current as of 2026-12-14. See [PLAN.md](PLAN.md) for deployment and desktop acceptance, and [CHANGELOG.md](CHANGELOG.md) for releases since 2.0. The historical roadmap below ends at 2.0.0.

## Archived roadmap through 2.0.0

[English](#en) · [中文](#zh-cn)

<a id="en"></a>

Planned work, grouped into releases. Every release listed here maps to a GitHub
milestone of the same name; the acceptance criteria are what has to be true before
the milestone is closed and the tag is pushed.

What is left after v2.0.0 — the deployment, the end of tags, and the state of every
open item on the day it was written — is in [PLAN.md](./PLAN.md).

## Where the project stands

| Area | State |
| --- | --- |
| Version | `2.0.0`. `src-tauri/tauri.conf.json` is authoritative; `scripts/version.ps1` keeps the five other locations in step and CI fails when one drifts |
| Size | ~38,500 lines: ~21,000 Rust, ~11,200 frontend (plain HTML/CSS/JS), ~2,100 frontend test lines and ~4,200 in `server/`, comments included |
| Tests | 338 Rust tests, 153 frontend tests (`node --test`) and 143 tests for `server/`; `cargo fmt`, `cargo clippy`, `cargo test` and the frontend suite run in CI on `windows-latest` |
| Platform | Windows only, but no longer Windows-shaped: every OS-bound module sits in `src/platform/windows/` behind the neutral surface in `src/platform/mod.rs`, and any other target fails to compile with a message pointing at the layer |
| Distribution | Three artefacts: the NSIS installer, an MSI package and a portable zip. Unsigned by default, with `scripts/release.ps1 -Sign` ready to sign and verify all three once a certificate or cloud signing credential exists; a self-update skeleton that stays inert until a signing key pair exists, optional start with Windows |
| Backend | `server/` holds a translation proxy that keeps the provider credentials server side, so the app needs no key of its own; it runs on Cloudflare Workers and on Tencent Cloud SCF Web 函数, and one deployment is live. It speaks to an OpenAI-compatible model, to Baidu and to Youdao, and a request can name the one it wants |
| Repository | MIT licensed, changelog and roadmap in place. Tagged and published through `v1.7.1` — the versions from `v1.7.2` onwards are staged in `release/vX.Y.Z/` and not published yet |

No defect is carried into the plan below. The last one — API keys sitting in
`%APPDATA%\com.glossy.translator\settings.json` as readable text — is fixed by the
first item of v0.2.0, which is already in the tree.

## Versioning policy

Semantic Versioning. The `0.x` range was used the way it is meant to be used — every
release could change the settings file format or an IPC command name — and `1.0.0`
ends that:

- `0.1.x` — patches. Bug fixes only: no new settings, no changes to the settings file format.
- `0.x.0` (x ≥ 2) — feature releases. May add settings; `Settings` is
  `#[serde(default)]`, so files written by older versions keep loading.
- `1.x` — feature releases. Settings are only added, never removed or renamed, and IPC
  command names and their arguments stay as they are; a file written before an addition
  keeps loading. Since `1.3.0` this is a published contract rather than a habit:
  `contract/contract.json` lists the format version of the settings file, every key it
  holds and every command the app answers to, and CI fails when the code and the
  contract disagree.
- `2.0.0` — the release that may break the contract. Anything from `1.3.0` onwards is
  migrated instead of dropped, and a file this build cannot read is copied aside before
  the defaults are used, so a deliberate break still never costs anyone their settings.
- Every `X.Y.0` gets a GitHub milestone, and every release is a `vX.Y.Z` tag with the
  NSIS installer attached.

## v0.1.1 — Open-source ready (patch)

Goal: a stranger can clone the repository, build it and trust the result.

| Work item | Acceptance criteria | State |
| --- | --- | --- |
| Add `LICENSE` | File present at the root, referenced from the README | done |
| Single-source the version | Only `tauri.conf.json` carries the number; `scripts/version.ps1` writes the other five locations, and CI fails when one of them disagrees with it | done |
| Add `CHANGELOG.md` | Keep a Changelog format, with a retrospective `0.1.0` section | done |
| CI workflow | `cargo fmt --check`, `cargo clippy -- -D warnings` and `cargo test` on a Windows runner for every push and pull request | done, in `.github/workflows/ci.yml` |
| Build documentation | README covers the required Rust (GNU toolchain) and Node versions, `npm run dev`, `npm run build` and where the installer lands | done |

All five items are in the tree; the release is waiting for its tag. The work needed
to get `clippy` and `rustfmt` to pass cleanly — a derived `Default` for the three
enums in `settings.rs`, one unreachable branch in `default_target_lang`, and a
`cargo fmt` pass over ten files — is behaviour-preserving.

Estimated effort: 0.5–1 day.

## v0.2.0 — Daily driver

Goal: from "it runs" to "I leave it running".

| Work item | Details | State |
| --- | --- | --- |
| Encrypt stored credentials | API keys are protected with DPAPI (`CryptProtectData`, current-user scope) before writing. A settings file written by an older version is migrated and rewritten on the first launch of this build, and a key that belongs to another Windows login is dropped instead of being sent on | done, in `src-tauri/src/secrets.rs` |
| Autostart | `tauri-plugin-autostart` backs a settings toggle. The single-instance guard already ships: a second launch says so in the notification area instead of installing a second mouse hook | done, in `src-tauri/src/autostart.rs` |
| Auto-update skeleton | `tauri-plugin-updater` with a signing key, fed from GitHub releases; can be switched off in the settings | done, in `src-tauri/src/updater.rs`; waiting for a key pair |
| Translation history | A list in the settings window (in memory, optional persistence, configurable cap) with search, reopen-in-card and copy | done, in `src-tauri/src/history.rs` |
| Pin the popup | A button in the header that keeps the card open through clicks outside and disables auto-close until it is closed; a new selection or the hotkey then translates into the pinned card instead of opening a second one | done |
| Import and export settings | JSON file out and in, validating through `sanitized()`. Now that credentials are protected, an export has to confirm before it includes them, and an import has to protect what it brings | done, in `export_settings` / `import_settings` |
| Frontend tests | `node --test` coverage for the logic behind `i18n.js`, `render.js` and the classification in `classify.rs`; at least 25 cases | done, 71 cases in `tests/`, wired into CI |
| Manual regression list | A pre-release checklist in the README: multiple monitors, 150% scaling, both colour schemes, every provider, the ignore list | done, 17 items in the README |

All eight items are in the tree. The update check works end to end except for the
signing key: `tauri.conf.json` carries a placeholder public key, so the check
reports that this build cannot update itself, and the uploader needs a real key
pair before a release can be published as an update.

Estimated effort: 3–5 days.

## v0.3.0 — One visual language, and the reading card

Goal: the three windows look like one product, and a translated passage carries
the numbers a reader of the target language needs.

| Work item | Details | State |
| --- | --- | --- |
| Design tokens | `src/styles/tokens.css` holds every colour, radius, shadow, font size and duration; the WinUI palette; `app.css`, `popup.css` and `notice.css` alias the tokens instead of repeating literals | done |
| Theme resolution | `js/theme.js` resolves `system`/`light`/`dark` in one place for all three windows | done |
| Window material | Mica behind the settings window (`window-vibrancy`), a theme-matched title bar colour, and a `SurfaceInfo.ready` handshake so the stylesheet only turns transparent once the backdrop is confirmed | done, in `src-tauri/src/surface.rs` |
| Unit and currency conversion | A measurement or amount the target language does not use is shown converted, with its rate, under the card: length, mass, volume, speed, area, temperature, and money through a live rate table. The numbers are read from the translation rather than the selection — the translator is what decides whether a symbol is a unit, and it writes the measurement in a language the tables know — with the original as the fallback when the translation holds none | done, in `src-tauri/src/units/`; reading the translation from 0.3.1 |
| Conversion switch | `Convert units and currency`, on by default; off means no conversion and no rate request | done |
| Word-card placeholder | The card says the dictionary is being looked up instead of changing under the reader, and the lookups share a short budget | done |

Remaining visual work — the navigation and settings-panel rework, the popup card
rebuild, icon and motion polish, and the accessibility pass — is listed in v1.1.0.
It is behaviour-preserving and ships as its own step.

Estimated effort: 3–4 days.

## v1.0.0 — Glossy Cloud, and the Windows line called stable

Goal: install it and use it. Until now the first thing a new user had to do was
get an API key from a vendor; this release removes that step, and with it the
reason the version stayed in `0.x`.

| Work item | Details | State |
| --- | --- | --- |
| Glossy Cloud provider | A sixth provider that talks to a server of our own instead of to a vendor. The app sends the text and an install id; the server holds the provider credentials, so nothing has to be filled in and no key ever reaches a copy of the app. The address is a setting, validated for `https://`, and a build made from this source already carries the address of the live deployment | done, in `src-tauri/src/translate/cloud.rs` |
| Today's allowance, in the window | The settings window asks the server what is left of today and shows it under the provider row, with a button to ask again; an unreachable server says so in the same line | done, `cloud_status` and `/v1/quota` |
| Install id | One random `cloudId` per installation, kept on disk and regenerated only when a settings file written before this release has none, so the allowance is counted per device rather than per launch | done, in `settings.rs` |
| Server-side quota | Per installation, per caller address and global daily character caps, a per-minute request cap and a per-request size cap, all configurable through environment variables; the caller address comes from the end of `X-Forwarded-For` minus the hops the host's gateway appends, so a client cannot claim a fresh bucket | done, in `server/src/handler.js`; limits documented in `server/README.md` |
| Upstream resilience | The providers are asked again — twice, 600 ms and 1400 ms apart — when they answer with their per-second throttling code or with a temporary failure, because a paid tier with a one-request-per-second limit is the plan the server runs on | done, in `server/src/upstream.js` |
| Deployable two ways | The same source runs on a Cloudflare Worker (a Durable Object makes the count exact) and on a Tencent Cloud SCF Web 函数 through `node-server.js`, with the deployment steps for both in `server/README.md` | done |
| Dark-mode selectors | The language selectors in the popup and in the settings window are readable in dark mode: Windows paints a `select` and its option list with the control's own background, so the translucent fill showed the desktop through the names | done |
| Documentation | The README's provider tables carry the new provider in all three languages, and the server has its own deployment guide | done |

Estimated effort: 4–6 days, spread over several sessions.

## v1.1.0 — Translation quality and the rest of the appearance work

Goal: make the reading use case actually good.

| Work item | Details | State |
| --- | --- | --- |
| Settings window rework | A left navigation rail in place of one long scroll, a search box that filters the options, and grouped panels with the WinUI control look | partly done — the rail, its *Features* and *Settings* groups, the one-page-per-group layout, the memo of the last page and the **Shortcuts** page are in `src/index.html`, `src/styles/app.css` and `src/js/app.js`; the search box is still to come |
| Translation service: one list | Four entries only: our own server with Baidu (`cloud-baidu`) or with Youdao (`cloud-youdao`), a model running on this machine over any OpenAI-compatible endpoint, and the free public Google endpoint. Nothing in the window asks for a key any more. Underneath, the stored shape stayed `channel` + `provider` (plus `cloudVendor` for the server-backed entries), so a file written earlier keeps working — a provider this build no longer offers reads as the built-in Baidu entry — and a new one starts on `cloud-baidu` | done, in `settings.rs`, `translate/local.rs` and `server/src/llm.js` |
| Named vendor channels | Baidu and Youdao appear in the same dropdown as channels that need nothing set up, because they are our server with a vendor attached: the app sends `cloudVendor`, the server tries that upstream first and falls back to the others, and the card names the one that answered | done, in `server/src/upstream.js`, `server/src/youdao.js` and `src-tauri/src/translate/cloud.rs` |
| Server address is no longer a field | The one service that needs nothing set up should not come with a box that lets people break it, so the address travels with the build: the `DEFAULT_ENDPOINT` the app was compiled with wins, a leftover address in an older settings file is ignored, and the window keeps only the allowance line and its `Check again` button. Pointing the app at your own deployment means editing that one line in `src-tauri/src/translate/cloud.rs`; a build made without an address still reads the setting | done, in `src-tauri/src/translate/cloud.rs` |
| Popup rebuild | The card rebuilt on the token layer: header actions, original/translation hierarchy, dictionary and conversion blocks, and a compact mode that keeps the translation, the phonetic and the meanings and drops the rest | done |
| Icons, motion and accessibility | One icon set, transitions on the popup's appearance and dismissal, full keyboard operability, focus rings, high-contrast colours | planned |
| Provider fallback | When the active provider fails or rate-limits (Google answering `429`), fall back through a configurable order and name the provider that answered in the card footer | done, in `server/src/upstream.js` and in the app: the **Fallback** panel holds the order, the first entry is the chosen service and cannot be moved |
| More providers | At least two more free tiers (Tencent, Volcengine, or a self-hosted LibreTranslate), plus a custom base URL per provider. Youdao is in: `server/src/youdao.js` serves it, and the app reaches it through the named vendor channels. Tencent was dropped — its machine translation API no longer has a text action, only `ImageTranslateLLM` | partly done |
| Richer word cards | Inflections, synonyms and merged definitions from several sources; an optional sentence-by-sentence view that pairs the original with the translation | done, `morphology.rs` and the `forms`, `synonyms` and `pairs` blocks |
| Word to sentence | Optionally translate the sentence the selected word sits in, alongside the word itself | done, `context.rs`, behind the **Show the sentence a word was selected from** switch in the **Reading** panel |
| Text to speech | A pronunciation button for the original and the translation, via Windows SAPI or edge-tts | done, `speech.rs` and the `say` / `stop_speaking` commands |
| Selection robustness | A dedicated pass over rich text, browsers, Office and terminals, where `stripTags` is currently a simple cleanup; backed by a set of real-world fixtures | partly, `text.rs` and the fixtures under `src-tauri/tests/fixtures/text/` cover the clipboard shapes |

Estimated effort: 6–10 days.

## v1.2.0 — Cross-platform and distribution

Goal: leave Windows behind and stop being flagged by SmartScreen.

| Work item | Details | Status |
| --- | --- | --- |
| Platform abstraction | Move the direct Win32 calls behind one dispatch layer, so a port has a single place to stand | done — `src/platform/mod.rs` publishes what the rest of the backend may assume about an operating system, `src/platform/windows/` holds the ten modules that talk to Win32, and any other target fails to compile with a message pointing at the layer |
| Packaging matrix | NSIS, MSI and a portable zip; x64 and ARM64 | partly done — the installer, the MSI and `Glossy_<version>_x64_portable.zip` are built, staged and checksummed by `scripts/release.ps1`; ARM64 needs an MSVC toolchain and this machine has only the GNU one, so it moves to the release that has it |
| Content Security Policy | `tauri.conf.json` carried `"csp": null`; replace it with an explicit whitelist | done — `default-src`, `script-src`, `style-src` and `font-src` at `'self'`, images may add `data:`, and `object-src`, `frame-src`, `frame-ancestors`, `base-uri` and `form-action` are closed. The frontend loads nothing remote, so nothing had to be widened; verified in the running app, where a deliberate remote `fetch` is refused and everything the app itself loads is not |
| macOS | Selection capture through the Accessibility API with a permission onboarding flow; the popup becomes an `NSPanel` that does not take focus; signing and notarisation | deferred — the interface it will be written against is in place, but no macOS code exists, because none of it could be compiled or run here |
| Linux | X11 first, where the `PRIMARY` selection maps naturally onto select-to-translate. On Wayland the global hook is not available, so it is documented as an unsupported combination rather than silently failing | deferred, at the maintainer's request |
| Code signing | A certificate behind the installers, so a fresh install no longer shows a SmartScreen warning. Azure Trusted Signing (now Artifact Signing) is the cheapest of them, but it issues Public Trust certificates to organizations in the US, Canada, the EU, the UK, Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway and Israel only, and to individuals in the US and Canada only, which rules it out for a maintainer in China. The route taken instead is the free signing [SignPath Foundation](https://signpath.org) gives open source projects: the certificate is issued to the foundation and the signing runs in their cloud, from CI | in progress — the artefacts are still unsigned, and the local path is finished: `scripts/release.ps1 -Sign` merges a `bundle.windows` signing override (`signCommand`, or `certificateThumbprint`, plus `digestAlgorithm` and `timestampUrl`) from the environment and fails the release when any staged artefact lacks a valid, timestamped signature, so a certificate of one's own is all that path waits for. The conditions the application has to meet are in place too: the **Code signing policy** section of the [README](./README.md#code-signing-policy) names the foundation, the roles and the MFA requirement, and [PRIVACY.md](./PRIVACY.md) says what the app sends where. The tag-triggered build workflow, `.github/workflows/release.yml`, is where their signing step gets submitted from once the application is approved |

What the release leaves behind: the OS-bound modules were moved, not rewritten, so the
behaviour of a selection is the one it had before, and the split is not finished. The
hotkey's key parsing, the speech queue, `secrets::is_protected`, `context::sentence_in`
and the click chain in `selection.rs` are portable and still sit in Windows files.
`src/platform/mod.rs` names each of them where it belongs; moving one is a
self-contained change with tests already around it.

Estimated effort: 8–15 days, of which the abstraction, the packaging matrix and the
policy are done.

## v1.2.1 — Language honesty

Goal: stop offering a language the chosen engine does not translate, and keep the language
the reader picked.

| Work item | Details | Status |
| --- | --- | --- |
| Channel language lists | Each engine is offered, and accepts, only the languages it translates: a standard Baidu account refuses eight of Glossy's 31, so the two language bars build themselves from the chosen engine's table. The target a reader picks becomes the configured target, so the next selection starts from it | done — `src-tauri/src/translate/languages.rs` is the only table, published to both windows through `service_languages`, the backend's `resolve_target` clamps a target no engine serves, and `set_target_lang` remembers the pick |

Estimated effort: 1 day.

## v1.3.0 — Format freeze

Goal: stop the shape of the stored file and the names of the commands from moving, so
that a later release can honestly promise to keep reading what an earlier one wrote.

| Work item | Details | State |
| --- | --- | --- |
| A version in the file | Every settings file carries `formatVersion` alongside the settings. Two numbers move independently here: the file this release writes says `formatVersion: 1`, and the release that introduced the rule is `1.3.0`. Adding a key does not move the file version; renaming one, removing one, or changing what one means does | done — `FORMAT_VERSION` in `src-tauri/src/settings.rs` |
| Migration before the merge | The version the file was written with decides what has to be translated before the file is merged: an older file is read as it was written, brought forward, and only then compared key by key against the current shape, so nothing is lost on the way | done — `Settings::migrate`, called by `parse` |
| A fallback that keeps the original | A file that is not a JSON object, or that names a version newer than this build understands, is copied to `settings.backup-<unix seconds>.json` next to it, one line is printed, and the app starts from the defaults. The file is never overwritten invisibly | done — `unreadable` and `set_aside`, called by `load` |
| The contract, published | `contract/contract.json` is the contract: the format version, every key the settings file holds, and every command the app answers to | done |
| Two tests that hold it | The Rust suite compares the shape `Settings::default()` actually serializes to against the frozen key list and both format versions; the frontend suite compares the command list in `lib.rs` and every `invoke("…")` in `src/js/` against the frozen command list | done — `settings.rs` and `tests/contract.test.js` |

Acceptance criteria for the milestone: `cargo test` and `node --test` pass with the two
contract tests among them; a settings file written by `1.2.4` loads into `1.3.0` with
nothing dropped; a file claiming a newer format version is set aside instead of
overwritten. Adding a setting or a command now fails CI until the contract is edited in
the same commit, which is the point of the release.

Estimated effort: 1 day.

## v1.4.0 — Performance budget

Goal: the numbers a background tool has to keep, held by a measurement instead of an
impression.

| Work item | Details | State |
| --- | --- | --- |
| Idle cost | Below 0.5% CPU and below 80 MB of memory with the popup closed and the hook listening, measured on a release build — a debug build is not a number anyone runs | done — `scripts\latency.ps1` |
| Latency | Selection to popup under 150 ms, from the mouse-up that ends the drag to the moment the card is painted | done — `src-tauri/src/timing.rs`, p50 42 ms |
| Long-run behaviour | No handle or GDI leak over a day of use; the mouse hook, the clipboard and the speech voice are the three places to watch, and each gets a counter a test can read | done — `src-tauri/src/vitals.rs`; the clipboard is the one whose balance moves while running |
| The number in the README | What was measured, on what machine and how to repeat it | done — README.md, "Performance" |

Estimated effort: 2–3 days.

## v1.5.0 — Text from anywhere

Goal: a translation that does not have to start with the mouse. Three global shortcuts
instead of one, a card that says what it was an answer to, and the two sources a selection
cannot carry — a rectangle drawn over the screen, and a whole document.

| Work item | Details | State |
| --- | --- | --- |
| Three global shortcuts | `Ctrl+Alt+C` translates, `Ctrl+Alt+G` brings the window to the front and `Ctrl+Alt+Q` starts a screen reading. Each one is recorded, each has its own identifier and its own line on the Shortcuts page, an empty field simply switches that one off, and a combination Windows refuses is reported without taking the others down | done — `platform/windows/hotkey.rs`, `Slot` |
| The card shows the original | Both shapes of card — the word card and the sentence card — open with the grey original under the language row, and that text can be edited in place: `Ctrl+Enter` or leaving the field translates the correction, `Esc` puts the translated text back, and an empty or unchanged text costs nothing | done — `render.js` |
| Reading text off the screen | The screen is captured behind an overlay, a rectangle is dragged over the text, Baidu OCR reads it on Glossy's own server, and the recognised text takes the ordinary popup path — the same card, the same allowances, the same history. `Esc`, a right click or an empty rectangle cancels without a request | done — `ocr.rs`, `platform/screen.rs`, `src/ocr.html` |
| Document translation | A `.txt`, `.md`, `.srt`, `.pdf` or `.docx` file is translated a paragraph at a time, capped at 1500 characters per request, with progress, a cancel button and a save into the folder the page names — the `Desktop` unless another one is picked. Markdown keeps its code fences and headings and a subtitle file keeps its cue numbers and time codes, so the result lines up with the original. A PDF is read into the words of its pages locally and written out as text; a Word document keeps its styles, tables and pictures because the translation is written back into a copy of the same `.docx` | done — `document.rs`, `docx.rs`, `platform/windows/encoding.rs` |
| The Glossy mark | The row that names the engine that answered ends with the translucent logo and the wordmark | done — `render.js` |
| What did not change | A selection still costs nothing until the icon under it is clicked, and clicking anywhere else still makes the icon disappear. A shortcut is the opposite: it translates at once, because there is nothing left to click | done — the whole diff was written around this |

Estimated effort: 6–8 days.

## v1.6.0 — Accessibility

Goal: both windows are usable with the keyboard alone and readable by a high-contrast
theme.

| Work item | Details | State |
| --- | --- | --- |
| Keyboard | Every control of both windows reachable and operable with Tab, Shift+Tab, Enter, Space and the arrow keys; the popup takes focus as its own window and gives it back when it closes | done — `popup.js` (`keyboardMenu`, the `:focus-visible` hand-over), `app.js` (`walkSidebar`, the confirm dialog's trap), `popup.rs` → `desktop::restore_focus_owner` |
| Focus order and labels | A focus order that follows the card top to bottom, `aria-label` on every icon-only button, and roles where the markup says nothing | done — the card was built this way in v1.5.0; what v1.6.0 added is the keyboard reaching it, the icon-only buttons audited once more and the dialog and the menus given the roles their markup implies |
| High contrast | A theme built on the Windows high-contrast colours, selected through `prefers-contrast` rather than as another entry in the theme menu | done — the `prefers-contrast` block in `tokens.css` maps every semantic token onto the system colours, the two surface sheets lift the opacity a contrast theme cannot read through, and `theme.js` stops a custom accent from overriding the system highlight while one is on |
| A written pass | The keyboard and contrast passes added to the manual regression list in the README | done — items 33–35 |

Estimated effort: 2–4 days.

## v1.7.0 — Stability

Goal: a tool that survives its own failures and can say what happened without asking
anyone to trust it. These three items were planned as v1.5.0 and moved behind the
OCR and document work.

| Work item | Details | State |
| --- | --- | --- |
| Crash recovery | A failure in the hook or in the popup does not take the tray icon with it: the process keeps answering, and if it cannot, it writes the reason down before it goes | done, in `src-tauri/src/log.rs` and the guards in `input_hook.rs` / `selection.rs` |
| Error log | A rotating log next to `settings.json` holding the failures the app already prints, with a size cap and a button that opens the folder | done, `glossy.log` (256 KB, rotated to `glossy.log.1`) shown under **Files and logs** |
| Anonymous reporting | Optional, off by default, asked about on the first run, with the exact payload shown before it is sent and described in `PRIVACY.md` | not built, on purpose: `Export…` writes the log to Documents and `Copy` puts it on the clipboard, so whoever is asked for one gets it without anything leaving the machine — nothing is sent, so there is no payload to show and no new promise to write down |

Estimated effort: 2–4 days.

## v1.8.0 — Subtitles

Goal: the second thing that needs no selection — a region of the screen read again and again,
with its translation drawn where the user wants it. It is a feature that looks at the screen on
its own, so it ships behind a switch rather than in the way of everyone else.

| Work item | Details | State |
| --- | --- | --- |
| Pick the two rectangles | The area the subtitles are in and the place the translation is drawn, both with the overlay the screenshot translation already has, which is told which of the two it is asking for | done — `ocr.rs` (`Pick`, `begin_pick`), `subtitle.rs` (`area_picked`) |
| Read it again and again | One region, one recognition language, a tick every 700 ms, and a translation only when what was read changed | done — `subtitle.rs` (`read_forever`, `read_once`, `TICK`, `MIN_CHARS`), `ocr.rs` (`subtitle_pack`, `recognize_one`) |
| Draw it where the box was | A window exactly over the second rectangle: transparent, always on top, no frame, and taking neither the mouse nor the keyboard, so a subtitle is never in the way of the video | done — `subtitle.html`, `styles/subtitle.css`, `js/subtitle.js` (`fit`), `subtitle.rs` (`place_window`), the `subtitle` window in `tauri.conf.json` |
| Show the boxes, and move them | A faint dashed frame around both rectangles, neither of them taking a click, and an editor window that draws both over the video so they can be dragged and resized — from the page, or from the tray menu while the reading runs | done — `subtitle-area.html`, `styles/subtitle-frame.css`, `subtitle-edit.html`, `js/subtitle-edit.js`, `subtitle.rs` (`frames`, `begin_edit`, `edit_apply`, `CssBox`), `tray.rs` (`MENU_BOXES`) |
| One recognition language | A pack of its own rather than the checked list, because the region is read every second and a subtitle is written in one language | done — `Settings::subtitle_pack`, `ocr::subtitle_pack`, the picker on the page |
| Developer mode | The switch that reveals the page, turned on by typing a key on the **Updates** page; the key is compared in the process, and everything the mode hides is gone when it is off | done — `lib.rs` (`DEVELOPER_KEY`, `developer_unlock`, `developer_lock`), `Settings::developer_mode`, `app.js` (`applyDeveloperMode`) |

Estimated effort: 3–5 days.

## v1.8.3 — The fourth channel

Goal: translating with no connection at all, by a model that runs on this machine — and
only for the pair the reader actually needs, because a model that covers every language
would be hundreds of megabytes for something the cloud does better.

| Work item | Details | State |
| --- | --- | --- |
| One pack per direction | OPUS-MT's `opus-mt-en-zh` and `opus-mt-zh-en`, the int8 ONNX exports, each about 114 MB and downloaded on its own: a direction is a whole translator, so one way round never waits for the other. Apache-2.0 and CC-BY-4.0 respectively, named file by file in `THIRD_PARTY_NOTICES.md` | done — `offline.rs` (`PAIRS`, `RUNTIME`), the Resources page rows |
| The ids the graphs expect | A Marian model reads ids, not text, and the joint 65,001-piece table is not the 32,000-piece `source.spm`/`target.spm` that sit beside it — those ids would look up the wrong rows of the embedding. The merged table is read from `tokenizer.json`, and the most likely reading of the text is computed here rather than taken from a tokenizer crate | done — `offline.rs` (`Vocabulary`, `mark`, `tidy`) |
| A channel of its own | `offline` is the fourth entry of the translation service menu and is **not** in the fallback order: it is a choice the reader makes, not a substitution the app makes for them. The language bars narrow to the pair the installed packs translate | done — `settings.rs` (`Service::Offline`), `translate/languages.rs`, `app.js` (`SERVICES`) |
| Downloaded where every other pack is | The same verified download the recognition engine uses: the digest of each file is checked before it is written, progress is published as it goes, and the rows can be removed one at a time | done — `offline.rs` (`install`, `remove`, `EVENT`) |
| A sentence in about a second | Greedy decoding with the whole translation handed back at every step rather than a key/value cache: more arithmetic, but it does not depend on how a given export names its cache inputs | done — `offline.rs` (`Model::run`, `MAX_OUTPUT`) |

Estimated effort: 2–3 days.

## v2.0.0 — The written promises

Goal: what the project promises is written down, so a stranger can check it instead of
trusting it.

| Work item | Details | State |
| --- | --- | --- |
| FAQ | The questions the README answers in passing, gathered in one place: why a selection needs a click, what is sent where, what happens when a provider quota runs out | done — [`FAQ.md`](./FAQ.md) |
| Provider quotas and terms | A page per service: what is free, what it forbids, and what the app does when it is exhausted — the research is already in the README, and this is the part a user reads | done — [`PROVIDERS.md`](./PROVIDERS.md) |
| Compatibility statement | What `2.x` reads (any settings file from `1.3.0` onwards), what it will not change (the contract), and what a future major release is allowed to break | done — [`COMPATIBILITY.md`](./COMPATIBILITY.md) |
| The contract break itself | The four fields naming the translation service — `channel`, `cloudProvider`, `cloudVendor`, `provider` — folded into one `service`; the address of the relay and the credential map dropped, along with the mode that took a key of the user's own, which no service in this build offers. `FORMAT_VERSION` moves to `2` and `migrate` carries every file from `1.3.0` onwards across | done — `settings.rs` (`FORMAT_VERSION`, `Service::from_legacy`, the `from < 2` step), `contract/contract.json`; the DPAPI module is gone with the keys it protected |

Estimated effort: 1–2 days.

## Priority

When time is short, the order of return on effort is: **provider fallback in
v1.1.0 → the settings window rework → the rest of v1.2.0**.
The abstraction layer, the packaging matrix and the Content Security Policy are in the
tree, so what is left of v1.2.0 is the part that cannot be finished on this machine:
macOS, Linux, ARM64 and code signing. Cross-platform support is the only item large
enough that it may never be finished, so decide on it after the settings window rework
rather than investing in it early.

## Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The Google endpoint is unofficial | It can start rate-limiting or change protocol at any time, and its terms of use are unclear | A retry across two clients already lives in `google.rs`; provider fallback in v1.1.0 is the real fix |
| A currency rate service changes shape or goes down | An amount in the card loses its conversion | Two independent sources (exchangerate-api.com, and the ECB through `frankfurter.app`), a six-hour memory and disk cache, a stale table that stays usable for seven days and is labelled as such, and a two-minute quiet period after both fail |
| Antivirus flags the low-level mouse hook | Installs and runs get blocked | The README's note on the hook says what it does and why it is needed; `scripts/release.ps1 -Sign` is the mitigation and only waits for a certificate, since code signing is what actually removes the warning |
| The portable zip is assembled outside Tauri | Tauri has no zip target, so the archive is packed by script, and an archive that loses `WebView2Loader.dll` unpacks into an app that cannot start | `scripts/release.ps1` stages the release binary and the loader together, puts both at the archive root, and checksums the archive next to the installers |
| macOS and Linux permission models | The port costs more than expected | The contract is in place: a non-Windows target fails to compile and names the layer, so the port starts from one file. X11 first, Wayland explicitly unsupported |
| Credential leakage | A readable API key on disk | Not possible any more, and the storage that guarded against it went with it: the mode that took a key of the user's own was removed in `2.0.0`, because no service this build offers asks for one. A key left in an old settings file is dropped — unused, unsent — the next time the settings are saved |
| Hand-built releases | Installers cannot be reproduced | Version check, format, lints and tests run in CI since v0.1.1; the installer, the MSI and the portable zip are built by `scripts/release.ps1`, which fails rather than staging an incomplete set, and pushing a release tag now builds and publishes them on a runner through `.github/workflows/release.yml`, so the artefacts stop depending on this machine |

## Release process

1. Set the version in its single source and update `CHANGELOG.md`:
   `powershell -ExecutionPolicy Bypass -File scripts/version.ps1 -Set X.Y.Z` writes all
   six locations, and `-Check` lists any that drifted apart.
2. `cargo test`, the frontend tests and CI all pass.
3. `powershell -ExecutionPolicy Bypass -File scripts/release.ps1` builds the installer,
   the MSI and the portable zip, and stages all three in `release/vX.Y.Z/` with
   `SHA256SUMS.txt` and the text for the release description. It stops if a build was
   asked for a bundle target and produced none, and it verifies that the portable archive
   carries the loader the binary needs. The notes it writes are bilingual: English from
   `CHANGELOG.md`, then the same text translated into Chinese, each behind
   an anchor (`<a id="en">`, `<a id="zh-cn">`) that the links at the top
   jump to, so one file serves both languages. A freshly generated file still
   holds the translation as a placeholder and the script warns about it; the
   translation is written by hand (Google Translate is fine as the starting point)
   before the release goes out.
   Adding `-Sign` signs the binary and both installers and verifies every staged
   artefact before writing the checksums. The credentials come from the environment,
   never from the repository: `GLOSSY_SIGN_COMMAND` holds a signing command with `%1`
   where the file goes (a cloud signing service such as `relic`, or `signtool`),
   `GLOSSY_CERT_THUMBPRINT` names a certificate in `Cert:\CurrentUser\My` and
   `GLOSSY_TIMESTAMP_URL` overrides the default timestamp server. The command wins
   when both are set. The override is passed to the build through `tauri build
   --config`, so `tauri.conf.json` stays free of anything machine specific and an
   unsigned run behaves exactly as it did before. A release that asked for signing
   and did not get a valid, timestamped signature on all three artefacts fails
   instead of staging itself; a run without `-Sign` says so in one line.
4. Tag `vX.Y.Z` on `main` and push the tag. `.github/workflows/release.yml` then builds the
   installer, the MSI and the portable zip on a Windows runner, stages them with
   `scripts/release.ps1 -SkipBuild` and publishes what step 5 describes. It stops before
   building when the tag does not name the version the tagged commit declares, so a tag that
   points at the wrong commit is caught instead of published.
5. What the published release has to look like, whether CI or this machine built it: titled
   `Glossy X.Y.Z` — the tag carries the `v`, the title does not — with
   `release/vX.Y.Z/RELEASE_NOTES.md` as the description, both languages, anchors
   included, and the installer, the MSI, the portable zip and `SHA256SUMS.txt` attached.
   Check that each artefact is the one this version staged, that its name carries the
   version, and that `SHA256SUMS.txt` lists it, and say in the description which download
   suits whom: v0.3.1 went out with v0.3.0's installer attached, so the release did not
   contain the fixes the notes described. A release signed with a certificate on this
   machine still goes out locally, with `scripts/release.ps1 -Sign -Publish`: it pushes the
   same tag, and the workflow that starts from that push finds the release already there and
   leaves it and its assets alone.
6. From v0.2.0 on, the release also serves as the auto-update feed.

## What is explicitly out of scope

- Browser extensions and mobile apps. Glossy is a desktop utility, and the selection
  capture it relies on has no equivalent there.
- Bundling a *general* translation engine. One model per language pair is a pack the
  user downloads when they want it (see v1.8.3); a model that translates every language
  is hundreds of megabytes for something the cloud does better, which is the
  "lightweight" goal this project is not willing to spend.

<a id="zh-cn"></a>

# Glossy 路线图 · 中文

按版本分组的计划工作。这里列出的每个版本都对应一个同名的 GitHub 里程碑；验收标准
是关闭该里程碑、推送标签之前必须成立的条件。

v2.0.0 之后剩下的事——部署、不再建标签，以及每一条未完成项写下当天的状态——在
[PLAN.md](./PLAN.md)。

## 项目现状

| 方面 | 状态 |
| --- | --- |
| 版本 | `2.0.0`。以 `src-tauri/tauri.conf.json` 为准；`scripts/version.ps1` 让其余五个位置保持一致，任何一处走样 CI 都会失败 |
| 规模 | 约 38,500 行：Rust 约 21,000 行，前端约 11,200 行（纯 HTML/CSS/JS），前端测试约 2,100 行，`server/` 约 4,200 行，含注释 |
| 测试 | Rust 338 个测试、前端 153 个测试（`node --test`）、`server/` 143 个测试；CI 在 `windows-latest` 上跑 `cargo fmt`、`cargo clippy`、`cargo test` 和前端测试 |
| 平台 | 仅 Windows，但不再是 Windows 的形状：所有与操作系统绑定的模块都放在 `src/platform/windows/`，由 `src/platform/mod.rs` 提供的中立接口隔开，其他目标会直接编译失败并提示去看这一层 |
| 分发 | 三种产物：NSIS 安装包、MSI 包和便携 zip。默认不签名，但证书或云签名凭据一到位，`scripts/release.ps1 -Sign` 就能为三者签名并逐一校验；自更新框架在签名密钥对就位之前保持静默；可选开机自启 |
| 后端 | `server/` 是一个翻译代理，把服务商凭据留在服务端，所以 app 自己不需要任何密钥；可跑在 Cloudflare Workers 和腾讯云 SCF Web 函数上，已有一处在线部署。它对接 OpenAI 兼容模型、百度和有道，请求里可以点名要用哪一个 |
| 仓库 | MIT 许可，CHANGELOG 和路线图齐备。已打标签并发布到 `v1.7.1`；`v1.7.2` 起的版本都暂存在 `release/vX.Y.Z/`，尚未发布 |

下面的计划里没有遗留缺陷。最后一个 —— API 密钥以明文躺在
`%APPDATA%\com.glossy.translator\settings.json` 里 —— 由 v0.2.0 的第一项修复，
而那一项已经在代码库里。

## 版本策略

遵循语义化版本。`0.x` 阶段就是按它的本意用的 —— 每个版本都可能改动设置文件格式
或某个 IPC 命令名 —— `1.0.0` 结束了这一点：

- `0.1.x` —— 补丁。仅修 bug：不加设置项，不动设置文件格式。
- `0.x.0`（x ≥ 2）—— 功能版本。可以新增设置；`Settings` 是
  `#[serde(default)]`，所以旧版本写出的文件照样能加载。
- `1.x` —— 功能版本。设置只增不删、不改名，IPC 命令名及其参数保持原样；在新增项
  之前写出的文件仍然能加载。自 `1.3.0` 起这不再是习惯而是公开的契约：
  `contract/contract.json` 列出设置文件的格式版本、其中每一个键，以及应用能应答的
  每一条命令，代码与契约不一致时 CI 会失败。
- `2.0.0` —— 允许打破该契约的版本。`1.3.0` 及以后写出的文件会被迁移而不是被丢弃，
  本构建读不了的文件会先被另存一份再使用默认值，所以即使是有意破坏，也不会让人丢
  掉设置。
- 每个 `X.Y.0` 都配一个 GitHub 里程碑，每个版本都是一个带 NSIS 安装包的
  `vX.Y.Z` 标签。

## v0.1.1 —— 可开源（补丁）

目标：陌生人能克隆仓库、构建它，并信任构建结果。

| 工作项 | 验收标准 | 状态 |
| --- | --- | --- |
| 加入 `LICENSE` | 根目录存在该文件，README 里有引用 | 完成 |
| 版本单一来源 | 只有 `tauri.conf.json` 带版本号；`scripts/version.ps1` 写入其余五个位置，CI 在任一位置与它不一致时失败 | 完成 |
| 加入 `CHANGELOG.md` | 采用 Keep a Changelog 格式，并有一节回溯性的 `0.1.0` | 完成 |
| CI 工作流 | 每次推送和 PR 都在 Windows runner 上跑 `cargo fmt --check`、`cargo clippy -- -D warnings` 和 `cargo test` | 完成，见 `.github/workflows/ci.yml` |
| 构建文档 | README 覆盖所需的 Rust（GNU 工具链）和 Node 版本、`npm run dev`、`npm run build` 以及安装包落地的位置 | 完成 |

五项都在代码库里；这个版本只差标签。为了让 `clippy` 和 `rustfmt` 干净通过所做的
工作 —— 给 `settings.rs` 里三个枚举派生 `Default`、`default_target_lang` 里一个
不可达分支，以及对十个文件跑一遍 `cargo fmt` —— 都不改变行为。

预计工作量：0.5–1 天。

## v0.2.0 —— 日常可用

目标：从“能跑”到“我就让它一直开着”。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 加密已存凭据 | API 密钥在写入前用 DPAPI（`CryptProtectData`，当前用户范围）保护。旧版本写出的设置文件在本版本首次启动时迁移并重写；属于另一个 Windows 登录的密钥会被丢弃，而不是被发出去 | 完成，见 `src-tauri/src/secrets.rs` |
| 开机自启 | `tauri-plugin-autostart` 支撑一个设置开关。单实例保护已就位：第二次启动只在通知区域提示，不会装上第二个鼠标钩子 | 完成，见 `src-tauri/src/autostart.rs` |
| 自更新框架 | 带签名密钥的 `tauri-plugin-updater`，由 GitHub release 提供更新；可在设置里关闭 | 完成，见 `src-tauri/src/updater.rs`；等待密钥对 |
| 翻译历史 | 设置窗口里的一份列表（内存存储、可选持久化、可配置上限），支持搜索、在卡片中重开和复制 | 完成，见 `src-tauri/src/history.rs` |
| 固定弹窗 | 标题栏上一个按钮，固定后卡片在点击外部时保持打开，直到手动关闭前都不自动关闭；此后的新选区或快捷键会直接翻译进这张固定卡片，而不是再开一张 | 完成 |
| 设置导入导出 | JSON 文件导出与导入，导入时经 `sanitized()` 校验。既然凭据已被保护，导出时必须先确认才会带上它们，导入时必须保护带进来的内容 | 完成，见 `export_settings` / `import_settings` |
| 前端测试 | 对 `i18n.js`、`render.js` 背后的逻辑以及 `classify.rs` 的分类做 `node --test` 覆盖；至少 25 个用例 | 完成，`tests/` 里 71 个用例，已接入 CI |
| 手动回归清单 | README 里的一份发布前清单：多显示器、150% 缩放、两种配色方案、每个服务商、忽略列表 | 完成，README 里 17 项 |

八项都在代码库里。除了签名密钥，更新检查已经端到端可用：`tauri.conf.json` 里放的是
占位公钥，所以检查会报告本版本无法自更新；要把某个发布当作更新推送出去，上传器需要
一对真实的密钥。

预计工作量：3–5 天。

## v0.3.0 —— 统一的视觉语言，以及阅读卡片

目标：三个窗口看起来像同一个产品，并且一段译文会带上目标语言读者需要的数字。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 设计变量 | `src/styles/tokens.css` 收纳所有颜色、圆角、阴影、字号和时长；WinUI 调色板；`app.css`、`popup.css` 和 `notice.css` 引用变量，而不是重复字面量 | 完成 |
| 主题解析 | `js/theme.js` 为三个窗口统一解析 `system`/`light`/`dark` | 完成 |
| 窗口材质 | 设置窗口背后的 Mica（`window-vibrancy`）、跟随主题的标题栏颜色，以及 `SurfaceInfo.ready` 握手，让样式表只在确认背景材质后可透明 | 完成，见 `src-tauri/src/surface.rs` |
| 单位与货币换算 | 目标语言不使用的计量或金额会在卡片下方显示换算值及其汇率：长度、质量、体积、速度、面积、温度，以及通过实时汇率表的货币。数字从译文里读取，而不是从选区 —— 因为一个符号是不是单位由翻译器决定，而它会用表里认识的语种写出该计量 —— 译文里没有时回退到原文 | 完成，见 `src-tauri/src/units/`；从 0.3.1 起改为读译文 |
| 换算开关 | `换算单位与货币`，默认开启；关闭即不换算、也不请求汇率 | 完成 |
| 单词卡片占位 | 卡片会显示正在查词典，而不是在读者眼前变来变去，且多次查询共享一段很短的时间预算 | 完成 |

剩余的视觉工作 —— 导航与设置面板重做、弹窗卡片重建、图标与动效打磨、无障碍梳理
—— 列在 v1.1.0。它们不改变行为，作为独立一步发布。

预计工作量：3–4 天。

## v1.0.0 —— Glossy Cloud，以及正式稳定的 Windows 版本线

目标：装上就能用。此前新用户要做的第一件事是去厂商申请 API 密钥；这个版本去掉了
这一步，也随之去掉了版本停留在 `0.x` 的理由。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| Glossy Cloud 服务商 | 第六个服务商，它对接我们自己的服务器而不是厂商。app 发送文本和一个安装 id；服务器持有服务商凭据，所以用户什么都不用填，密钥也永远不会进入任何一份 app 副本。地址是一个设置项，按 `https://` 校验，而由本源码构建出的版本已经带上在线部署的地址 | 完成，见 `src-tauri/src/translate/cloud.rs` |
| 窗口里显示今日额度 | 设置窗口向服务器询问今天还剩多少，并显示在服务商那一行下面，附一个再次询问的按钮；服务器不可达时在同一行说明 | 完成，`cloud_status` 与 `/v1/quota` |
| 安装 id | 每个安装一份随机 `cloudId`，落盘保存，仅当一个早于本版本的设置文件里没有时才重新生成，因此额度按设备而非按启动次数计算 | 完成，见 `settings.rs` |
| 服务端额度 | 按安装、按调用方地址和全局的每日字符上限，加上每分钟请求上限和单次请求大小上限，全部可通过环境变量配置；调用方地址取自 `X-Forwarded-For` 的末位、扣除宿主网关追加的跳数，因此客户端无法自称一个新的配额桶 | 完成，见 `server/src/handler.js`；限额记在 `server/README.md` |
| 上游容错 | 当服务商返回每秒限流的错误码或临时失败时，会再请求两次 —— 间隔 600 ms 和 1400 ms —— 因为服务器跑在的就是每秒一次请求的付费档 | 完成，见 `server/src/upstream.js` |
| 两种部署方式 | 同一份源码可跑在 Cloudflare Worker 上（用 Durable Object 让计数精确），也可通过 `node-server.js` 跑在腾讯云 SCF Web 函数上，两种部署步骤都在 `server/README.md` | 完成 |
| 深色模式下的选择器 | 弹窗和设置窗口里的语种选择器在深色模式下可读：Windows 会用控件自己的背景绘制 `select` 及其选项列表，于是半透明填充会让名字后面透出桌面 | 完成 |
| 文档 | README 的服务商表格在三种语言里都带上了新服务商，服务器也有自己的部署指南 | 完成 |

预计工作量：4–6 天，分散在若干次会话里。

## v1.1.0 —— 翻译质量与外观工作的剩余部分

目标：让阅读这个用法真正好用。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 设置窗口重做 | 用左侧导航栏取代一整条长滚动、一个能筛选选项的搜索框，以及符合 WinUI 控件观感的分组面板 | 部分完成 —— 导航栏、它的「功能」与「设置」两组、一组一页的布局、上次停留页面的记忆以及**快捷键**页都已落在 `src/index.html`、`src/styles/app.css` 与 `src/js/app.js` 里；搜索框仍未做 |
| 翻译渠道：一个列表 | 下拉框里只留四项：我们自己的服务器配百度（`cloud-baidu`）或有道（`cloud-youdao`）、通过任意 OpenAI 兼容接口跑在本机上的模型，以及免费的公开 Google 接口。窗口里再也没有任何地方要求填密钥。底层保存格式仍然是 `channel` + `provider`（走服务器的两个渠道另有 `cloudVendor`），因此旧文件照常可用——这个构建不再提供的 `provider` 会读作内置的百度渠道——新文件默认走 `cloud-baidu` | 已完成，见 `settings.rs`、`translate/local.rs` 与 `server/src/llm.js` |
| 点名上游的渠道 | 「百度翻译」和「有道翻译」并列在同一个下拉框里，同样是「无需配置」——因为它们就是我们自己的服务器，只是指定了用哪家上游：应用发送 `cloudVendor`，服务器先试点名的那个，答不上来再按顺序兜底，卡片页脚会注明这次是谁译的 | 已完成，见 `server/src/upstream.js`、`server/src/youdao.js` 与 `src-tauri/src/translate/cloud.rs` |
| 服务器地址不再是一个输入框 | 唯一一个「无需配置」的服务不该给用户留下把它填坏的机会，所以地址改为跟着构建走：构建时的 `DEFAULT_ENDPOINT` 优先，旧设置文件里残留的地址被忽略，窗口只保留额度提示行与「重新检查」。想用自己的部署就改 `src-tauri/src/translate/cloud.rs` 里的那一行；不带地址的构建仍然读设置文件 | 已完成，见 `src-tauri/src/translate/cloud.rs` |
| 弹窗重建 | 在变量层上重建卡片：头部操作、原文/译文层级、词典与换算区块，以及一个只保留译文、音标和释义、其余全部省略的紧凑模式 | 已完成 |
| 图标、动效与无障碍 | 统一图标集、弹窗出现与消失的过渡、完整键盘操作、焦点环、高对比配色 | 计划中 |
| 服务商回退 | 当前服务商失败或限流时（Google 返回 `429`），按可配置顺序回退，并在卡片页脚注明是哪家服务的 | 已完成：服务端见 `server/src/upstream.js`，客户端见「回退」面板——列表首项是上面选中的服务且不可移动 |
| 更多服务商 | 至少再接入两个免费档（腾讯、火山引擎，或自建 LibreTranslate），并支持为每个服务商自定义 base URL。有道已接入：`server/src/youdao.js` 提供上游，客户端通过点名上游的渠道使用它。腾讯已放弃——它的机器翻译接口只剩 `ImageTranslateLLM`，没有文本翻译动作了 | 部分完成 |
| 更丰富的单词卡片 | 词形变化、同义词，以及合并多个来源的释义；可选的逐句对照视图，把原文与译文配对 | 已完成，见 `morphology.rs` 与卡片里的 `forms`、`synonyms`、`pairs` 区块 |
| 单词所在句 | 可选地，在显示单词本身的同时翻译它所在的句子 | 已完成，见 `context.rs`，由「阅读」面板中的「显示所查单词所在的句子」开关控制 |
| 朗读 | 原文与译文各一个发音按钮，通过 Windows SAPI 或 edge-tts | 已完成，见 `speech.rs` 与 `say` / `stop_speaking` 命令 |
| 选区健壮性 | 针对富文本、浏览器、Office 和终端做一轮专门梳理，目前 `stripTags` 只是简单清理；并用一组真实场景的样本作支撑 | 部分完成：`text.rs` 与 `src-tauri/tests/fixtures/text/` 下的样本已覆盖剪贴板的各种形态 |

预计工作量：6–10 天。

## v1.2.0 —— 跨平台与分发

目标：走出 Windows，并且不再被 SmartScreen 拦下。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 平台抽象 | 把直接调用的 Win32 挪到一层分派之后，让移植只需要面对一个地方 | 完成 —— `src/platform/mod.rs` 声明后端可以假设操作系统的哪些能力，`src/platform/windows/` 收拢十个与 Win32 打交道的模块，其他目标会编译失败并提示去看这一层 |
| 打包矩阵 | NSIS、MSI 和便携 zip；x64 与 ARM64 | 部分完成 —— 安装包、MSI 和 `Glossy_<version>_x64_portable.zip` 都由 `scripts/release.ps1` 构建、暂存并计算校验和；ARM64 需要 MSVC 工具链，而本机只有 GNU 工具链，因此挪到装好它的那一版 |
| 内容安全策略 | `tauri.conf.json` 原本是 `"csp": null`，换成显式白名单 | 完成 —— `default-src`、`script-src`、`style-src`、`font-src` 均为 `'self'`，图片可额外用 `data:`，并关闭 `object-src`、`frame-src`、`frame-ancestors`、`base-uri` 和 `form-action`。前端不加载任何远程内容，所以无需放宽；已在运行中的应用里验证：刻意发起的远程 `fetch` 被拒绝，而应用自身加载的东西没有被拒 |
| macOS | 通过 Accessibility API 捕捉选区，并配一个权限引导流程；弹窗改为不抢焦点的 `NSPanel`；签名与公证 | 推迟 —— 它将要针对的那套接口已经就位，但没有写任何 macOS 代码，因为在这里既编译不了也跑不起来 |
| Linux | 先做 X11，那里的 `PRIMARY` 选区天然对应“划词翻译”。Wayland 上没有全局钩子，因此明确记为不支持的组合，而不是悄悄失效 | 推迟，按维护者的要求 |
| 代码签名 | 安装包背后要有证书，让全新安装不再弹 SmartScreen 警告。Azure Trusted Signing（现已改名 Artifact Signing）是最便宜的一种，但 Public Trust 证书只签发给美、加、欧盟、英、澳、新西兰、日、韩、新、瑞士、挪、以色列的组织，个人仅限美、加，因此对身在中国大陆的维护者不适用。改走的是 [SignPath Foundation](https://signpath.org) 面向开源项目的免费签名：证书签发给该基金会，签名在它们的云端、由 CI 发起 | 进行中 —— 产物仍未签名；本地那条路已经做完：`scripts/release.ps1 -Sign` 会从环境变量拼出 `bundle.windows` 的签名覆盖项（`signCommand` 或 `certificateThumbprint`，外加 `digestAlgorithm` 与 `timestampUrl`），并在任何产物缺少有效且带时间戳的签名时让发布失败，所以这条路只等一张自己的证书。申请要满足的条件也已就位：[README](./README.md#code-signing-policy) 的 **Code signing policy** 一节写明基金会、角色和双因素认证要求，[PRIVACY.md](./PRIVACY.md) 说明应用会把什么发到哪里。由标签触发的构建工作流 `.github/workflows/release.yml` 就是申请批准后提交签名的那一处 |

这次发布留下的是：与操作系统绑定的模块是被“搬走”而不是重写的，所以划词的行为和
以前一致，而拆分并没有做完。热键的按键解析、朗读队列、`secrets::is_protected`、
`context::sentence_in`，以及 `selection.rs` 里的点击判定链，都是可移植的，却仍然
待在 Windows 文件里。`src/platform/mod.rs` 在哪一处就标注哪一处；搬走其中一个是
自成一体的改动，周围已有测试。

预计工作量：8–15 天，其中抽象层、打包矩阵与安全策略已经完成。

## v1.2.1 —— 语言诚实

目标：不再提供所选渠道翻不了的语言，并记住读者选定的语言。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 渠道语言表 | 每个渠道只提供、也只接受它能翻的语言：百度普通账号会拒绝 Glossy 提供的 31 种中的 8 种，因此两个语言栏按所选渠道的表来构建。读者手动选定的目标语言会成为已配置的目标语言，下一次选区直接从它开始 | 完成 —— `src-tauri/src/translate/languages.rs` 是唯一的表，通过 `service_languages` 下发给两个窗口，后端 `resolve_target` 会拦下没有渠道支持的目标语言，`set_target_lang` 记住这次选择 |

预计工作量：1 天。

## v1.3.0 —— 格式冻结

目标：让存下来的文件形状和命令名不再变动，好让后续版本能诚实地说出「旧版本写下的
文件我照样读得懂」。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 文件里带版本号 | 每个设置文件都写入 `formatVersion`。这里有两个各自独立的数字：本版本写出的文件是 `formatVersion: 1`，定下这条规矩的版本是 `1.3.0`。新增一个键不会推动文件版本；改名、删除或改变某个键的含义才会 | 已完成 —— `src-tauri/src/settings.rs` 里的 `FORMAT_VERSION` |
| 先迁移再合并 | 文件写入时带的版本决定哪些内容要先翻译一遍再合并：旧文件按它当时的样子解读、往前带一步，然后才逐键与当前形状比对，过程中不丢任何东西 | 已完成 —— `Settings::migrate`，由 `parse` 调用 |
| 保住原文件的兜底 | 不是 JSON 对象、或声明的版本比本构建更新的文件，会被复制为旁边的 `settings.backup-<Unix 秒数>.json`，打印一行提示，然后从默认值开始。原文件绝不会被无声覆盖 | 已完成 —— `unreadable` 与 `set_aside`，由 `load` 调用 |
| 公布契约 | `contract/contract.json` 就是契约本身：格式版本、设置文件里的每一个键，以及应用能应答的每一条命令 | 已完成 |
| 两个测试守住它 | Rust 测试把 `Settings::default()` 实际序列化出来的形状与冻结的键表、两个格式版本号逐一比对；前端测试把 `lib.rs` 里的命令表和 `src/js/` 里每一次 `invoke("…")` 与冻结的命令表比对 | 已完成 —— `settings.rs` 与 `tests/contract.test.js` |

里程碑的验收标准：`cargo test` 与 `node --test` 通过，且包含这两个契约测试；`1.2.4`
写出的设置文件能被 `1.3.0` 完整读入；声称格式版本更新的文件会被另存而不是被覆盖。
从此新增一个设置项或一条命令都必须连同契约一起改，否则 CI 直接失败 —— 这正是这个
版本的意义。

预计工作量：1 天。

## v1.4.0 —— 性能预算

目标：后台工具必须守住的那些数字，靠测量而不是靠感觉。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 空闲开销 | 弹窗关闭、钩子还在听的情况下，CPU 低于 0.5%、内存低于 80 MB；量在 release 构建上 —— debug 构建的数字没人会真的去跑 | 完成 —— `scripts\latency.ps1` |
| 延迟 | 从选区到弹窗低于 150 ms，起点是结束拖选的鼠标抬起，终点是卡片绘制完成 | 完成 —— `src-tauri/src/timing.rs`，p50 42 ms |
| 长时间运行 | 一整天使用不泄漏句柄或 GDI；鼠标钩子、剪贴板和朗读引擎是最需要盯的三处，各配一个测试能读到的计数 | 完成 —— `src-tauri/src/vitals.rs`；运行中会变动的是剪贴板这一项 |
| 把数字写进 README | 测了什么、在什么机器上测的、怎么复现 | 完成 —— README.md「性能」 |

预计工作量：2–3 天。

## v1.5.0 —— 文本从各处进来

目标：一次翻译不必再从鼠标开始。三个全局快捷键取代一个，卡片说清自己翻译的是什么，以及选区带不动的两种来源——屏幕上框出的一块，和一整份文档。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 三个全局快捷键 | `Ctrl+Alt+C` 翻译、`Ctrl+Alt+G` 把窗口切到最前、`Ctrl+Alt+Q` 开始一次屏幕取字。三个都要录制，各有各的标识符、各有各的一行提示；字段留空就等于关掉这一个，某个组合被 Windows 拒绝也不会牵连另外两个 | 完成 —— `platform/windows/hotkey.rs` 的 `Slot` |
| 卡片显示原文 | 两种卡片——单词卡和句子卡——都在语言栏下方以灰色显示原文，且这段文字可以就地编辑：`Ctrl+Enter` 或离开字段即翻译改过的文字，`Esc` 把译文的那段原文放回去，空文本或没改动的文本不产生任何请求 | 完成 —— `render.js` |
| 读取屏幕文字 | 在遮罩之后截取整块屏幕，框选要识别的文字，由 Glossy 自己的服务器调用百度 OCR，识别结果走上普通的弹窗流程——同一张卡片、同一套额度、同一份历史。`Esc`、右键或空选区都会取消，并且不发出请求 | 完成 —— `ocr.rs`、`platform/screen.rs`、`src/ocr.html` |
| 文档翻译 | `.txt`、`.md`、`.srt`、`.pdf`、`.docx` 按段落逐段翻译，单次请求上限 1500 字符，带进度、取消按钮，并保存到页面上写的那个文件夹（默认是桌面）。Markdown 保留代码块与标题，字幕文件保留序号与时间轴，因此译文与原文逐行对得上。PDF 在本地取出页面文字后按文本写出；Word 文档因为译文是写回同一份 `.docx` 的副本，样式、表格和图片都保持不变 | 完成 —— `document.rs`、`docx.rs`、`platform/windows/encoding.rs` |
| Glossy 标识 | 写明由哪个引擎作答的那一行，末尾是半透明的 logo 与字标 | 完成 —— `render.js` |
| 没有改变的部分 | 划选文字在点击图标前依然不产生任何开销，点击别处图标依然消失。快捷键正相反：按下即翻译，因为已经没有东西可点了 | 完成 —— 整个改动都是围绕这一点写的 |

预计工作量：6–8 天。

## v1.6.0 —— 无障碍

目标：两个窗口都能只用键盘操作，也能被高对比主题读清。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 键盘 | 两个窗口的每个控件都能用 Tab、Shift+Tab、Enter、空格和方向键到达并操作；弹窗以自身窗口的身份获取焦点，关闭时把焦点还回去 | 完成 —— `popup.js`（`keyboardMenu`、`:focus-visible` 的索取前台）、`app.js`（`walkSidebar`、确认框的焦点圈定）、`popup.rs` → `desktop::restore_focus_owner` |
| 焦点顺序与标签 | 焦点顺序沿卡片自上而下；每个只有图标的按钮都带 `aria-label`；结构本身说明不了的地方补上 role | 完成 —— 卡片在 v1.5.0 就是这么搭的；v1.6.0 补上的是键盘真的能走到它、又核了一遍只有图标的按钮，并给确认框和菜单补上它们结构所隐含的 role |
| 高对比 | 一套建立在 Windows 高对比配色上的主题，通过 `prefers-contrast` 选取，而不是在主题菜单里再加一项 | 完成 —— `tokens.css` 里的 `prefers-contrast` 段落把每个语义 token 映射到系统颜色，两个界面样式表把高对比下读不了的透明度抬回来，`theme.js` 在高对比开启时不再让自定义强调色盖掉系统高亮色 |
| 写成清单 | 键盘与对比度的梳理结果补进 README 的手工回归清单 | 完成 —— 第 33–35 条 |

预计工作量：2–4 天。

## v1.7.0 —— 稳定性

目标：一个能扛住自身故障的工具，并且不需要任何人「相信它」，自己就能说清发生了什么。这三项原本排在 v1.5.0，现在挪到 OCR 与文档翻译之后。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 崩溃恢复 | 钩子或弹窗里的失败不该把托盘图标一起带走：进程继续应答；实在不行，也要在退出前把原因写下来 | 已完成，见 `src-tauri/src/log.rs`，以及 `input_hook.rs` / `selection.rs` 里的保护 |
| 错误日志 | 在 `settings.json` 旁边写一份滚动日志，收录应用原本就打印的失败信息，带大小上限，以及一个打开所在文件夹的按钮 | 已完成，`glossy.log`（上限 256 KB，写满后轮换为 `glossy.log.1`），可在**文件与日志**里查看 |
| 匿名上报 | 可选、默认关闭、首次运行时询问；发送前展示将要发出的确切内容，并在 `PRIVACY.md` 里说明 | 有意不做：`导出…` 会把日志写到「文档」，`复制` 会把它放进剪贴板，被问到日志的人由此就能拿到，而任何东西都不必离开这台机器——既然不发送，就没有需要展示的内容，也没有新的承诺要写下来 |

预计工作量：2–4 天。

## v1.8.0 —— 字幕

目标：第二个不需要选中文字的功能 —— 一块屏幕区域被反复读取，译文画在用户指定的位置。
这是一个会自己盯着屏幕看的功能，所以它藏在一个开关后面，而不是挡在所有人面前。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 框选两个矩形 | 字幕所在的区域，以及译文要画在哪里，都用截图翻译已有的那个遮罩来框，遮罩会被告知这次要的是哪一个 | 已完成 —— `ocr.rs`（`Pick`、`begin_pick`），`subtitle.rs`（`area_picked`） |
| 反复读取 | 一块区域、一种识别语言、每 700 毫秒一次，并且只在读到的内容变化时才翻译 | 已完成 —— `subtitle.rs`（`read_forever`、`read_once`、`TICK`、`MIN_CHARS`），`ocr.rs`（`subtitle_pack`、`recognize_one`） |
| 画在框选处 | 一个正好盖住第二个矩形的窗口：透明、置顶、无边框，并且不吃鼠标也不吃键盘，所以字幕永远不会挡住视频 | 已完成 —— `subtitle.html`、`styles/subtitle.css`、`js/subtitle.js`（`fit`）、`subtitle.rs`（`place_window`）、`tauri.conf.json` 里的 `subtitle` 窗口 |
| 显示方框并移动它们 | 两个矩形各带一圈很淡的虚线，都不会吃掉点击；另有一个编辑器窗口把它们画在画面上，可以拖动和改大小——识别期间从托盘菜单也能进 | 已完成 —— `subtitle-area.html`、`styles/subtitle-frame.css`、`subtitle-edit.html`、`js/subtitle-edit.js`、`subtitle.rs`（`frames`、`begin_edit`、`edit_apply`、`CssBox`）、`tray.rs`（`MENU_BOXES`） |
| 只用一种识别语言 | 它是独立的语言包而不是资源页上勾选的那一份，因为这块区域每秒都要读一次，而字幕只会用一种语言书写 | 已完成 —— `Settings::subtitle_pack`、`ocr::subtitle_pack`、页面上的选择框 |
| 开发者模式 | 在**更新**页输入密钥即可显示这一页的开关；密钥在应用进程里比对，关掉后这个模式隐藏的东西全部消失 | 已完成 —— `lib.rs`（`DEVELOPER_KEY`、`developer_unlock`、`developer_lock`）、`Settings::developer_mode`、`app.js`（`applyDeveloperMode`） |

预计工作量：3–5 天。

## v1.8.3 —— 第四种渠道

目标：完全不联网也能翻译，靠跑在这台机器上的模型——而且只为读者真正需要的那个语言方向
准备模型，因为一个能翻所有语言的模型动辄几百 MB，而云端在这些语言上做得更好。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| 每个方向一个包 | OPUS-MT 的 `opus-mt-en-zh` 与 `opus-mt-zh-en`，即 int8 ONNX 导出，各约 114 MB，各下各的：一个方向本身就是一台完整的翻译器，所以选一个方向不必等另一个下完。许可分别为 Apache-2.0 与 CC-BY-4.0，`THIRD_PARTY_NOTICES.md` 里按文件逐一列出 | 完成 —— `offline.rs`（`PAIRS`、`RUNTIME`）、资源页的两行 |
| 用图真正期待的 id | Marian 模型读的是 id 而不是文本，而那份 65,001 项的**合并**词表并不是旁边那两个 32,000 项的 `source.spm`/`target.spm`——用它们的 id 会查到嵌入矩阵里错误的行。合并词表从 `tokenizer.json` 读入，最可能的切分方式在这里自己算，而不是引入分词库 | 完成 —— `offline.rs`（`Vocabulary`、`mark`、`tidy`） |
| 独立成一种渠道 | `offline` 是翻译服务菜单里的第四项，且**不进**兜底顺序：它是读者主动做的选择，不是 App 替他做的替换。语言栏收窄到已安装的包能翻的那个方向 | 完成 —— `settings.rs`（`Service::Offline`）、`translate/languages.rs`、`app.js`（`SERVICES`） |
| 和别的包一样下载 | 与识别引擎同一套带校验的下载：每个文件写入前先核对摘要，下载进度随时发布，两行可以分别删除 | 完成 —— `offline.rs`（`install`、`remove`、`EVENT`） |
| 一句话约一秒 | 贪心解码，每一步都把已生成的整段交回模型，而不用键值缓存：算得更多，但不依赖某个导出如何命名它的缓存输入 | 完成 —— `offline.rs`（`Model::run`、`MAX_OUTPUT`） |

预计工作量：2–3 天。

## v2.0.0 —— 写下来的承诺

目标：项目承诺了什么，白纸黑字写出来，让陌生人可以去核对而不是只能相信。

| 工作项 | 细节 | 状态 |
| --- | --- | --- |
| FAQ | 把 README 里顺带回答过的问题收拢到一处：为什么选中之后还要点一下、会往哪里发送什么、服务商额度用尽时会怎样 | 已完成 —— [`FAQ.md`](./FAQ.md) |
| 服务商配额与条款 | 每个服务一页：哪些是免费的、禁止什么、额度耗尽时应用怎么做 —— 调研其实已经在 README 里，这一项是写给用户看的那一版 | 已完成 —— [`PROVIDERS.md`](./PROVIDERS.md) |
| 兼容性声明 | `2.x` 读得懂什么（`1.3.0` 及以后的任何设置文件）、不会改什么（那份契约），以及将来某个大版本被允许打破什么 | 已完成 —— [`COMPATIBILITY.md`](./COMPATIBILITY.md) |
| 契约打破本身 | 命名翻译服务的四个字段——`channel`、`cloudProvider`、`cloudVendor`、`provider`——合并为一个 `service`；中转地址与凭据映射被删除，连同"自带密钥"这一模式一起消失，因为本构建提供的服务都不需要密钥。`FORMAT_VERSION` 升到 `2`，`migrate` 把 `1.3.0` 及以后的每个文件都带过来 | 已完成 —— `settings.rs`（`FORMAT_VERSION`、`Service::from_legacy`、`from < 2` 这一步）、`contract/contract.json`；DPAPI 模块随它保护的密钥一起删除 |

预计工作量：1–2 天。

## 优先级

时间紧张时，投入产出比的顺序是：**v1.1.0 的服务商回退 → 设置窗口重做 →
v1.2.0 的剩余部分**。
抽象层、打包矩阵和安全策略都已在代码库里，所以 v1.2.0 剩下的是在这台机器上做不完
的部分：macOS、Linux、ARM64 和代码签名。跨平台是大到可能永远做不完的一项，所以等
设置窗口重做之后再决定要不要做，而不是提前投入。

## 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Google 接口并非官方 | 它随时可能开始限流或改变协议，使用条款也不清晰 | `google.rs` 里已有跨两个客户端的重试；v1.1.0 的服务商回退才是真正的解法 |
| 汇率服务改结构或宕机 | 卡片里的金额失去换算 | 两个独立来源（exchangerate-api.com，以及通过 `frankfurter.app` 的欧洲央行），六小时的内存与磁盘缓存，过期表在七天内仍可用并明确标注，以及两者都失败后的两分钟静默期 |
| 杀毒软件拦截底层鼠标钩子 | 安装与运行被阻止 | README 里关于钩子的那节说明了它做什么、为什么需要；而真正能消掉警告的代码签名现在只差一张证书，落地入口是 `scripts/release.ps1 -Sign` |
| 便携 zip 由 Tauri 之外拼装 | Tauri 没有 zip 目标，压缩包由脚本打包；一旦丢掉 `WebView2Loader.dll`，解压出来就是一个起不来的应用 | `scripts/release.ps1` 把发布二进制和这个 DLL 一起暂存、都放在压缩包根目录，并把该压缩包与安装包一起算校验和 |
| macOS 与 Linux 的权限模型 | 移植成本超出预期 | 约定已经就位：非 Windows 目标会编译失败并点名那一层，移植只需从一个文件开始。先 X11，明确不支持 Wayland |
| 凭据泄露 | 磁盘上有可读的 API 密钥 | 已经不可能发生，而防它的那套存储方式也随之一并消失：`2.0.0` 删掉了"自带密钥"这一模式，因为本构建提供的服务都不需要密钥。旧设置文件里残留的密钥会在下次保存设置时被丢弃——不会被使用，也不会被发送 |
| 手工构建的发布 | 安装包无法复现 | 自 v0.1.1 起版本检查、格式、lint 和测试都在 CI 里跑；安装包、MSI 与便携 zip 由 `scripts/release.ps1` 构建，产物不全时它会直接失败，而现在推送发布标签就会由 `.github/workflows/release.yml` 在 runner 上构建并发布，产物不再依赖这台机器 |

## 发布流程

1. 在唯一来源里设置版本号，并更新 `CHANGELOG.md`：
   `powershell -ExecutionPolicy Bypass -File scripts/version.ps1 -Set X.Y.Z` 会写入全部
   六个位置，`-Check` 会列出任何走样的位置。
2. `cargo test`、前端测试和 CI 全部通过。
3. `powershell -ExecutionPolicy Bypass -File scripts/release.ps1` 构建安装包、MSI 和
   便携 zip，把三者一并暂存到 `release/vX.Y.Z/`，附上 `SHA256SUMS.txt` 和发布说明
   文本。如果某个打包目标被写进了配置却没产出产物，它会直接停下；它也会检查便携
   压缩包里是否带着二进制需要的那个 DLL。它写出的说明是三语的：英文取自
   `CHANGELOG.md`，随后是同一段文字的中文和西班牙文译版，各自带一个锚点
   （`<a id="en">`、`<a id="zh-cn">`、`<a id="es">`），顶部链接跳转到这些锚点，
   因此一个文件服务三种语言。新生成的文件里译文还是占位符，脚本会就此警告；发布前
   需手工写好两份译文（拿 Google Translate 起稿即可）。
   加上 `-Sign` 会为二进制和两个安装包签名，并在写校验和之前逐一校验所有暂存产物。
   凭据只从环境变量读取，绝不进仓库：`GLOSSY_SIGN_COMMAND` 放带 `%1` 占位（表示待签
   文件路径）的签名命令（如云签名服务 `relic`，或 `signtool`），
   `GLOSSY_CERT_THUMBPRINT` 指定 `Cert:\CurrentUser\My` 里的证书，`GLOSSY_TIMESTAMP_URL`
   可覆盖默认时间戳服务器；两者同时存在时以命令为准。这些设置通过 `tauri build
   --config` 作为覆盖项传给构建，因此 `tauri.conf.json` 里不会出现任何与本机绑定的
   东西，不签名时的行为与以前完全一致。要求签名却没能让三个产物都带上有效且带时间
   戳的签名时，脚本会直接失败而不是照旧暂存；没传 `-Sign` 时它会用一行说明本次为
   未签名发布。
4. 在 `main` 上打 `vX.Y.Z` 标签并推送该标签。`.github/workflows/release.yml` 会在
   Windows runner 上构建安装包、MSI 与便携 zip，用 `scripts/release.ps1 -SkipBuild`
   暂存它们，并发布第 5 步所述的内容。若标签所指提交里声明的版本与标签不一致，它会在
   构建之前就停下，于是打错位置的标签会被拦下而不是被发布出去。
5. 发布出来要长什么样，无论构建者是 CI 还是这台机器：标题 `Glossy X.Y.Z` —— 标签带
   `v`，标题不带 —— 描述用 `release/vX.Y.Z/RELEASE_NOTES.md`，三种语言、锚点一并
   保留，附件是安装包、MSI、便携 zip 与 `SHA256SUMS.txt`。确认每个产物都正是本版本
   暂存的那个、文件名带版本号、且 `SHA256SUMS.txt` 里列出了它，并在描述里说明哪个
   下载适合谁：v0.3.1 发布时附上的却是 v0.3.0 的安装包，于是发布里并不包含说明所描述
   的修复。若要用自己机器上的证书签名的发布，仍走本地：`scripts/release.ps1 -Sign
   -Publish` 会推送同一个标签，而由此触发的工作流发现该发布已存在，便不再动它和它的
   附件。
6. 从 v0.2.0 起，发布同时充当自动更新的更新源。

## 明确不在范围内

- 浏览器扩展和移动端 app。Glossy 是桌面工具，它依赖的选区捕捉在那些平台上没有对应
  能力。
- 捆绑**通用**翻译引擎。按语言方向打包、用户想要时自己下载的包不在此列（见 v1.8.3）；
  一个能翻所有语言的模型动辄几百 MB，而云端在这些语言上做得更好，这正是本项目不愿
  为之付出的"轻量"代价。
