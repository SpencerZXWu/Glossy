## Development

### What you need

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 18 or newer | only for the Tauri CLI; the frontend has no bundler |
| Rust | `1.98.1` | Use the same GNU toolchain as CI for compatibility with tauri-build 2.6.3 |
| `rustfmt` + `clippy` | same toolchain | `rustup component add rustfmt clippy` |
| MinGW-w64 | 8.1 or newer | the linker for the GNU target; on `PATH` as `gcc.exe` |

```powershell
rustup toolchain install 1.98.1-x86_64-pc-windows-gnu --component rustfmt --component clippy
rustup override set 1.98.1-x86_64-pc-windows-gnu
npm.cmd install          # npm.ps1 is blocked by the default execution policy
npm.cmd run tauri dev    # dev build with hot reload of src/
npm.cmd run tauri build  # release build (installer + MSI + .exe)
```

`scripts\dev.cmd` is the dev command in a file that can be double clicked: it checks that
`cargo` is on `PATH`, installs the Tauri CLI when `node_modules` is missing, refuses to start
while another Glossy is running — a second one would install a second mouse hook — and keeps
the console open with the dev log. Running
`powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1` once puts a shortcut to
it on the desktop.

`npm.cmd run icon` regenerates `src-tauri/icons` from `assets/`.

`npm.cmd run tauri build` writes the NSIS installer to
`src-tauri\target\release\bundle\nsis\Glossy_<version>_x64-setup.exe`, the MSI to
`src-tauri\target\release\bundle\msi\Glossy_<version>_x64_en-US.msi` and the
standalone binary to `src-tauri\target\release\Glossy.exe`. Both bundlers need a
network connection the first time they run, to download their tooling — WiX for the
MSI, NSIS plug-ins for the installer — into `%LOCALAPPDATA%\tauri`.

The portable zip is not a Tauri target, since Tauri has none: `scripts\release.ps1`
packs it from the release binary and the `WebView2Loader.dll` that sits next to it
and that the GNU build loads at run time.

`scripts\release.ps1` wraps the release build: it builds and stages the installer,
the MSI and the portable zip in
`release\v<version>\` together with a checksum and the text for the release
description. Run it as `powershell -ExecutionPolicy Bypass -File
scripts\release.ps1` — scripts are blocked by the default execution policy, the same
reason `npm.cmd` is used above. See [release/README.md](../release/README.md).

### Checks

```powershell
powershell -ExecutionPolicy Bypass -File scripts\version.ps1 -Check   # all version numbers agree
node --test                                                          # 292 frontend tests
cd src-tauri
cargo fmt --all --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked                                                  # 317 Rust tests
cd ..\server
npm test                                                             # 140 server tests
```

`npm test` runs the same `node --test` command. The frontend tests load the frontend
scripts into a minimal DOM (see `tests/helpers/`) and cover the dictionaries and the
placeholder substitution (`i18n.test.js`), the card renderer (`render.test.js`), the markup
and the labels in it (`markup.test.js`), the recorded shortcuts (`keycombo.test.js`), and
the two files both halves of the app are held to: `contract/contract.json`
(`contract.test.js`) and the Tauri capabilities (`capabilities.test.js`).
Run the plain directory form on Node 24/Windows — `node --test tests` and
`node --test .` do not resolve the test files there.

The suite in `server/` needs nothing installed: the calls to the translation
provider are injected, so the quota rules, the request signature and the caller
address parsing are all covered without a network.

The version lives in six places (see `scripts\version.ps1`), so never edit them by
hand: `tauri.conf.json` is authoritative, `scripts\version.ps1 -Set 0.1.2` writes it
everywhere else, and `scripts\version.ps1 -Get` prints it for scripts such as
`release.ps1`, which refuses to build when the numbers disagree. The same check runs
in CI, so a forgotten bump fails the build.

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs all four checks plus
the frontend test suite on `windows-latest` for every push and pull request.

### Performance

The v1.4.0 budget is a measurement and not an impression: `scripts\latency.ps1`
injects twelve selection drags into a text box, waits for the popup each time and
prints the samples the app records itself.

Measured on an Intel Core i9-14900HX, 16 GB of RAM, Windows 11 build 26200,
2560x1600 at 150 %, release build:

| Number | Budget | Measured |
| --- | --- | --- |
| Idle cost, popup closed | below 0.5 % CPU | 0.00 % over 20 s |
| Idle memory | below 80 MB | 39.4 MB working set (14.0 MB private) |
| Mouse-up to painted card | below 150 ms | p50 42 ms, p95 53 ms, max 65 ms |

Both timestamps come from the app: the hook marks the mouse-up that ends the drag,
the popup reports its first frame back through `popup_painted`, and
`src-tauri/src/timing.rs` prints one line per sample. Neither side does anything
unless `GLOSSY_TIMING` is set, and a mark older than five seconds is dropped rather
than paired with the wrong paint.

Long-run balance is counted rather than guessed: `src-tauri/src/vitals.rs` keeps seven
counters for the three places that could be held for a day — the mouse hook, the
clipboard and the speech voice — and derives from them what is still live, which a test
reads directly. The clipboard is the one whose balance moves while Glossy runs; the hook
and the voice are taken once and live for the whole run, so for those two a second one
would be the fault. An imbalance seen on two selections in a row is said once on stderr.

```powershell
cargo build --release
powershell -ExecutionPolicy Bypass -File scripts\latency.ps1
```

The script needs the release binary to itself — a second instance would install a
second mouse hook, so it refuses to start while Glossy is up — and it stops the
instance it started when it is done. The samples go to `GLOSSY_TIMING_LOG` as well
as to stderr, because Glossy is a GUI-subsystem binary and a console started from a
script does not stay around to show its stderr.

### Updates

Glossy asks
`https://github.com/SpencerZXWu/Glossy/releases/latest/download/latest.json` for a
newer release. An update is only accepted if it carries a signature made with the
release key:

```powershell
cargo tauri signer generate -w $env:USERPROFILE\.tauri\glossy.key   # once
```

Put the printed public key into `plugins.updater.pubkey` in
`src-tauri\tauri.conf.json` (the placeholder there is what makes the settings
window say the build cannot update itself) and export the private one before
building a release:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content $env:USERPROFILE\.tauri\glossy.key -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '<the password you chose>'
```

`bundle.createUpdaterArtifacts` in `tauri.conf.json` stays off until that secret
exists: without it the bundler fails, with it the build also writes the signed
installer and the `latest.json` an update is read from. Keep the private key out of
the repository — it is the only thing that lets a release be replaced.

### Manual regression checklist

Run this before tagging a release. Every item was a real bug at some point, and
none of them is covered by the automated tests.

| # | What to do | What has to happen |
| --- | --- | --- |
| 1 | Start Glossy on a clean profile | The settings window opens, nothing is preselected by accident, and the status line says the capture is running |
| 2 | Close the settings window, then start Glossy again | No second window and no second mouse hook: the notification says Glossy is already running, and the tray icon opens the window again |
| 3 | Tick "Start Glossy with Windows", reboot, then sign in | No console window flashes, no "running" card appears, the tray icon is there |
| 4 | Untick it, reboot | Glossy does not start (`reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v Glossy` finds nothing) |
| 5 | Select a word in Notepad, a browser, Word and a terminal, and click the Glossy icon under it | The icon appears under the selection each time with nothing sent yet, and clicking it opens the card with phonetics and definitions for the word |
| 6 | Select a sentence in each of the same programs, then click the icon | The popup shows the translation only, without phonetics or meanings, with the original in grey under the language row |
| 7 | Drag the popup to each monitor, and to each screen edge | The card stays inside the work area on every monitor and at 100 %, 125 % and 150 % scaling |
| 8 | Pin the popup, click elsewhere on the desktop, wait past the auto-close timeout | The card stays open until the pin is released or the × is used |
| 9 | Click outside an unpinned card | It closes as soon as the click lands outside |
| 10 | Switch Windows between light and dark, then force each scheme in the settings | Both windows follow the choice, with readable text and borders in both |
| 11 | Translate through each of the four translation services — Glossy's server with 百度, the same server with 有道, the free public Google endpoint, and the models on this machine once the offline pack is downloaded — then once with `cloud-baidu` chosen and the network unplugged | A result for the four; with the network down, a readable error with a retry button, and the fallback order naming the engine that did not answer |
| 12 | Add a running program to the ignore list, translate inside it, then remove it | Nothing pops up while it is listed, and the popup is back once it is removed |
| 13 | Press `Ctrl+Alt+C` with text on the clipboard, then with an empty clipboard and a selection | The translation opens next to the cursor in the first case, the current selection is used in the second, and neither shows an icon first |
| 14 | Export the settings, edit a value in the file, then import it | The import applies the edited value and leaves everything else alone; a credential in the export is a `dpapi:` blob, so pasting the file into a chat window hands over nothing usable |
| 15 | Set the history to `The last 50`, translate 60 texts, then set it to `Off` | The list keeps 50, search filters them, clicking one reopens it in the card, and `Off` empties the file |
| 16 | Change the opacities, font size and width, restart | The popup keeps the chosen values |
| 17 | Open the Updates section | This build, without a signing key, hides the check buttons and says the build cannot update itself; after a key pair exists, `Check now` reports either the running version or the one that is waiting |
| 18 | Press a read-aloud button, press it again while it is lit, then start another reading and close the card | The button turns into a stop square while its text is read, and back into a speaker once the voice stops; the second press stops the reading, closing the card stops it too, and no reading talks over the next card |
| 19 | Press `Ctrl+Alt+G` while the window is hidden in the notification area, then while it is minimised | The window comes to the front both times, and `Ctrl+Alt+C` keeps working afterwards |
| 20 | Clear the `Ctrl+Alt+Q` field, restart, then set it again to a combination another program already owns | No shortcut is registered while the field is empty and the other two keep working; the refused one is reported under its own field and leaves the others alone |
| 21 | Press `Ctrl+Alt+Q`, drag a rectangle over a paragraph, then repeat and cancel with `Esc` | The recognised text is translated in the popup in the first case; the second makes no request and charges nothing |
| 23 | Select a short text, edit the grey original, press `Enter`, then press `Esc` while editing | The corrected text is translated and the card shows it — the card's own Ctrl+Enter is let go of while the caret is in the field, so the key translates instead of writing the translation back over the text behind; `Esc` in the field puts the translated text back without closing the card |
| 30 | Select text in a text box, translate it, then press `Ctrl+Enter` | The selection is replaced by the translation where it stood, the button under the translation says "Original replaced", and the clipboard holds what it held before once the setting asks for that |
| 31 | Reopen an old translation from the History, then press `Ctrl+Enter` | The card carries no replace button and the key does nothing to it — the program in front keeps its own Ctrl+Enter |
| 32 | Pin the card, open the settings from its header, then repeat without the pin | The pinned card is still there when the settings window comes up; the unpinned one is gone |
| 33 | Walk the settings window with the keyboard alone: Tab and the arrows in the sidebar, Tab through every control of each section, Enter and Space to work one, then open the confirm dialog for the engine and answer it with Tab, Shift+Tab and `Esc` | Every control is reached and works, and the ring is visible on each of them; the dialog holds the keyboard until it is answered and gives it back to what was focused before; and a control that a save draws again — the language picker, a history entry, an arrow of the fallback order — keeps the keyboard instead of sending it back to the top of the page |
| 34 | Click into the grey original of a card, then walk the card with the keyboard: Tab down to the engine menu at the foot, the arrows inside it, then close it with `Esc` and with Tab | The keyboard goes to the card, its controls are reached in the order they are drawn, the menu opens with the arrows and closes with `Esc` or Tab, and either way the caret ends up on the button the menu belongs to |
| 35 | Turn on a Windows contrast theme (Settings → Accessibility → Contrast themes), look at both windows, then turn it off | Both windows take the system colours, no text is read through a translucent surface, the ring on a focused control and the state of a switch stay visible, and the ordinary light and dark palettes come back afterwards |
| 36 | Download a second language on the Resources page, check it, take a screenshot of text in that language, then delete the pack | The download fetches only the new pair of files (the engine is not downloaded again), the screenshot is read by both languages at once and comes back in the script of the picture, and after the delete the check moves off that language while at least one stays checked |
| 37 | On the Resources page, read one row of every kind | Every downloadable file names its source and its licence, the sources block opens and names RapidOCR, PaddleOCR and Apache-2.0, and `THIRD_PARTY_NOTICES.md` sits next to `glossy.exe` in the install folder |
| 38 | Press the screenshot shortcut with the reading engine already installed, and again with a language whose pack is not | The card is up under the cursor the moment the rectangle is let go — naming the engine that is about to be asked, or saying that the reading engine is being fetched — and when the reading is done the card stops on the text it read, copyable, with the **Translate** button that turns it into a translation |
| 39 | In the card's engine menu, switch to another service, then open the settings, change something unrelated on another page, and close it | The engine stays the one the card chose; the two windows and the settings file agree, and nothing goes back to Baidu on its own |
| 40 | On a machine that still has to fetch the reading engine, press **Download the engine** on the Resources page, then watch a language row while it is downloaded | The bar and its numbers appear under the engine while the runtime and the detector arrive, and the language's row counts that language alone — a 10 MB language never reads as a 33 MB engine; a failure says so on the row it belongs to |
| 41 | Mark the history file read-only (`attrib +r "%APPDATA%\com.glossy.translator\history.json"`), translate something, then open **Files and logs** | The app keeps working and the failure is in `glossy.log`; the page shows the path and the new size, **Open the folder** opens Explorer with `glossy.log` selected, and **Clear** empties the file, after which the size reads 0.0 of 256 KB |
| 42 | Fill `glossy.log` past 256 KB by pasting text into it, then cause one more failure | `glossy.log.1` holds the old file, `glossy.log` starts over with the new line, and a third file is not left behind |
| 43 | With a card on screen that is still reading, press the selection shortcut twice more, then open the window from the tray icon | The card answers the newest selection without a second one piling up behind it, and the tray icon still opens the window — the hook and the card survived the pile-up |
| 44 | On the Updates section of a build without a signing key, click the releases address | The page opens in the default browser and this window stays where it was — it never navigates away from the settings; the line is not shown at all on a build that can update itself |
| 45 | On the Language section, change **Translation service** from Baidu to Youdao, to Google, back to Baidu, and then to `offline` | The list below follows the choice and holds each of the others once — 有道 and Google under Baidu, 百度 and Google under Youdao, 百度 and 有道 under Google, and all three under `offline`, because the models on this machine are a choice the reader makes rather than a substitution the app makes for them — with no engine twice and none missing; the same list is what the settings file holds |
| 46 | Translate once with a service whose upstream cannot answer (Baidu with its allowance used up), then take the network down and translate again | The footer names the engine that answered and the line under it names the one that did not, with the reason — *Baidu Translate did not answer — its allowance is used up*, and *Youdao Translate did not answer — the Glossy relay could not be reached* when it was the relay that never answered — never the other way round — the same line is in `glossy.log`, and `service` in `settings.json` is still the chosen one: the choice did not move |
| 47 | With a card on screen, press the camera in its header, then drag a rectangle over text in another program | The card is gone before the screen freezes, the text inside the rectangle is translated into the same card (the daily allowance moves by that much), and pressing `Esc` in the overlay instead leaves no request and no card |
| 48 | Hover the camera in a card, the settings button next to it, and the screenshot button in this window; then record a different screenshot shortcut and hover them again; then clear the field and hover once more | Each tooltip names its action and the combination that does the same thing, the combination is the one just recorded, and a cleared field leaves the tooltip without one; the mark in the card drawn on the Translate page is the size of the mark in the floating card, not of the file |
| 49 | Check the recognition languages one at a time (Japanese, Traditional Chinese, Latin, Cyrillic, Korean) and screenshot a picture written in that script each time; then check only Chinese and English and screenshot the same Japanese picture | Every language that is checked reads at once: the Japanese picture comes back with its kana and its kanji when Japanese is checked, and with the kana missing and the kanji guessed when only Chinese and English are — which is why the languages are checked rather than guessed; each extra language makes a screenshot about 0.3 s slower |
| 50 | Copy some text in another program, then pick **Translate the clipboard** from the tray menu; then empty the clipboard and pick it again; then record a different screenshot shortcut and open the menu once more | The card translates the copied text, at the pointer; with an empty clipboard the card says there is nothing to translate instead of the click doing nothing; and the **Translate a screenshot** entry names the shortcut that was just recorded, without a restart |
| 51 | On the Updates page, type a wrong key, then the right one, then turn the mode off again | The wrong key is refused with a message and changes nothing; the right one adds **Subtitles** to the sidebar with its *Developer* mark and leaves the field empty; turning the mode off takes the entry away, closes the page if it was open, and answers nothing else about the app |
| 56 | On the Colours section, walk the palette cards with the arrow keys, take each one with `Space`, and switch between light and dark on each | Every card takes the arrow keys and keeps a visible ring; choosing one repaints both windows at once — sidebar, panels, the buttons in the demo card and their text — while the card's own preview never moves, because each previews itself rather than the window; the title bar and the frame follow the palette, and both go back to the system's own when WinUI is chosen again |
| 57 | On the Colours section, take each accent swatch in turn, then the last one with a colour that is none of the eight, then `let the palette decide` | The chosen swatch carries the ring and the line under the row names it; the app repaints the moment a colour is picked, including a selection made in the demo box and the caret; the system's colour picker opens for the last swatch and its colour is stored as `#rrggbb` in `accent`; `let the palette decide` brings the palette's own colour back and stores an empty `accent` |
| 58 | Turn on a Windows contrast theme with a palette and a custom accent chosen, look at both windows, then turn it off | The contrast scheme wins over both — no palette colour and no custom accent survives in it — and both come back exactly as they were once the theme is off |
| 59 | Click the state in the title bar, select some text in another program, then click it again and select again, and reopen the settings window | The click pauses the capture straight away — the label reads *Paused*, the dot goes grey and the setting's own switch follows — so nothing is translated and nothing is charged while it is off; the second click brings it back, the choice matches the master switch on **General**, and it is still there after the window is closed and reopened |
| 60 | Drag across an image in a browser or in WeChat to select more than one picture, then drag across a paragraph of text | Holding and dragging where there is no text leaves the keyboard alone: the pictures keep their selection and nothing is copied; dragging over the paragraph still translates it, and so does a double click on a word — the check only ever answers for elements that have text of their own |
| 61 | Start a build whose settings file has `"guideSeen": false`, watch the tour that opens, step through all four with the rail and the arrow keys, press Escape, then open **General** and press **Watch the guide again** | The tour opens on the first step over the window with the keyboard inside it; each step shows its own animation and its own two lines of text, the counter follows, and **Next** becomes **Start using Glossy** on the last one; Escape closes it and the settings file now says `"guideSeen": true`; the button on **General** plays it again from the first step, and reopening the window no longer opens it by itself |
| 62 | With the tour open, press its pause button, switch the interface language, then turn on a Windows contrast theme and a palette | Pausing stops every scene where it is and the button turns into a play button; the copy, the rail and the counter come back in the new language without the window being reopened; in a contrast theme and under a palette the scenes are still legible, because every colour in them is a token |
| 63 | Fill the Baidu APP ID and key on the General page, then open the **Translation service** dropdown of the Language page and of the Translate page | Both dropdowns gain *Baidu Translate — your own key*, the two lists stay identical, and choosing it translates a word and a sentence with the account rather than with Glossy's server (the allowance line stays empty, and the card's footer names `Baidu Translate (your key)`) |
| 64 | With `api-baidu` chosen, empty the key field, then open the settings file | The entry leaves both dropdowns as the field empties, the choice falls back to `cloud-baidu` and the two language lists follow it, and `apiBaidu.apiKey` in `settings.json` is a `dpapi:` blob rather than the key |
| 65 | Fill the OpenAI compatible fields with a wrong key, then with a right one, and with a model name that does not exist | The key is refused with the service's own reason after the status code; a right key translates a word with its phonetics and meanings from one request; an unknown model is reported as such instead of as a broken answer |

### Toolchain notes (Windows, GNU toolchain)

The project builds with the GNU Rust target (`x86_64-pc-windows-gnu`), which needs
no Visual Studio installation, but there are two quirks:

- The `windows` crate grows the import table past what old MinGW binutils accept.
  `src-tauri/Cargo.toml` therefore declares `[lib] crate-type = ["rlib"]` and the
  application crate is linked as a binary only.
- `cargo test` needs the generated resource archive (icon, version info and the
  common-controls v6 manifest) in the test harness as well, otherwise the harness
  fails to start with `0xC0000139` before `main`. `src-tauri/build.rs` adds a plain
  `cargo:rustc-link-arg` for `libresource.a` to reach every test target. Build
  scripts cannot tell binary and test targets apart, so binary targets receive the
  archive twice and GNU ld prints `.rsrc merge failure: multiple non-default
  manifests` warnings; the resulting `.exe` still carries the manifest and runs.
- The GNU target links `WebView2Loader.dll` dynamically, where MSVC links it into
  the executable, so the installer has to carry the DLL as well. `src-tauri/build.rs`
  copies the DLL for the target architecture from the locked `webview2-com-sys`
  package into `src-tauri/resources/`,
  `bundle.resources` places it next to `glossy.exe` in the installed app, and
  `scripts/release.ps1` refuses to stage a release without it. The copy `tauri-build`
  leaves in `target/<profile>/` only covers running from the build directory.

```powershell
cd src-tauri
cargo test   # 326 tests; see "Checks" above for lint and format runs
```

### Content Security Policy

`app.security.csp` in `src-tauri/tauri.conf.json` is an explicit whitelist rather
than `null`:

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
font-src 'self'; connect-src 'self' ipc: http://ipc.localhost; media-src 'none';
object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none';
form-action 'none'
```

The windows load nothing remote — no CDN, no remote font, no remote image — so a
page that tries to reach the network is refused. Two entries exist for the
framework rather than for the app: `connect-src` names `ipc:` and
`http://ipc.localhost`, which is how a window talks to the Rust side on Windows,
and Tauri adds the `script-src` and `style-src` hashes it needs itself. `img-src`
allows `data:` so an icon can be inlined without editing the policy. Translation
requests are unaffected: they leave from Rust, not from the window.

## 开发

### 环境要求

| 工具 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | 18 或更新 | 仅用于 Tauri CLI；前端没有打包器 |
| Rust | `1.98.1` | 使用与 CI 一致的 GNU 工具链，以兼容 tauri-build 2.6.3 |
| `rustfmt` + `clippy` | 同一工具链 | `rustup component add rustfmt clippy` |
| MinGW-w64 | 8.1 或更新 | GNU 目标的链接器；需在 `PATH` 中作为 `gcc.exe` |

```powershell
rustup toolchain install 1.98.1-x86_64-pc-windows-gnu --component rustfmt --component clippy
rustup override set 1.98.1-x86_64-pc-windows-gnu
npm.cmd install          # npm.ps1 is blocked by the default execution policy
npm.cmd run tauri dev    # dev build with hot reload of src/
npm.cmd run tauri build  # release build (installer + MSI + .exe)
```

`scripts\dev.cmd` 把上面那条开发命令包成一个可以双击的文件：它会检查 `cargo` 是否在
`PATH` 中、在缺少 `node_modules` 时安装 Tauri CLI、发现已有 Glossy 在运行时拒绝启动
（第二个实例会装上第二个鼠标钩子），并让控制台留着显示开发日志。运行一次
`powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1` 可以在桌面上生成
指向它的快捷方式。

`npm.cmd run icon` 会从 `assets/` 重新生成 `src-tauri/icons`。

`npm.cmd run tauri build` 会把 NSIS 安装包写到
`src-tauri\target\release\bundle\nsis\Glossy_<version>_x64-setup.exe`，把 MSI 写到
`src-tauri\target\release\bundle\msi\Glossy_<version>_x64_en-US.msi`，把独立可执行文件写到
`src-tauri\target\release\Glossy.exe`。两个打包器首次运行都需要网络连接，以下载各自的
工具（MSI 用 WiX，安装包用 NSIS 插件）到 `%LOCALAPPDATA%\tauri`。

便携 zip 不是 Tauri 的打包目标，因为 Tauri 没有这种目标：它由 `scripts\release.ps1`
从发布二进制和紧挨着它的 `WebView2Loader.dll`（GNU 构建在运行时加载它）打包而成。

`scripts\release.ps1` 封装了发布构建：它会构建安装包、MSI 和便携 zip，并把三者暂存到
`release\v<version>\`，连同校验和与发布说明的文本。用
`powershell -ExecutionPolicy Bypass -File
scripts\release.ps1` 运行它——脚本会被默认执行策略拦截，这也是上面使用 `npm.cmd` 的同一个原因。参见 [release/README.md](../release/README.md)。

### 检查

```powershell
powershell -ExecutionPolicy Bypass -File scripts\version.ps1 -Check   # all version numbers agree
node --test                                                          # 292 frontend tests
cd src-tauri
cargo fmt --all --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked                                                  # 317 Rust tests
cd ..\server
npm test                                                             # 140 server tests
```

`npm test` 运行的是同一条 `node --test` 命令。前端测试把前端脚本
加载进一个最小 DOM（见 `tests/helpers/`），覆盖词典与占位符替换
（`i18n.test.js`）、卡片渲染器（`render.test.js`）、页面标记与其中的标签
（`markup.test.js`）、录制的快捷键（`keycombo.test.js`），以及约束应用两端的两份文件：
`contract/contract.json`（`contract.test.js`）与 Tauri capabilities
（`capabilities.test.js`）。在 Node 24/Windows 上请使用纯目录形式运行——`node --test tests` 和
`node --test .` 在那里无法解析测试文件。

`server/` 里的测试不需要安装任何依赖：对上游的调用是注入进去的，所以
额度规则、请求签名和调用方地址解析都能在离线环境下被覆盖。

版本号存在于六个地方（见 `scripts\version.ps1`），所以绝不要手动修改它们：
`tauri.conf.json` 是权威来源，`scripts\version.ps1 -Set 0.1.2` 会把它写到其他所有地方，
`scripts\version.ps1 -Get` 会为 `release.ps1` 之类的脚本打印它，后者在版本号不一致时拒绝构建。同一个检查也在 CI 中运行，所以忘记升版本会让构建失败。

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) 会在每次推送和拉取请求时，于 `windows-latest` 上运行全部四项检查以及前端测试套件。

### 性能

v1.4.0 的预算是测出来的，不是感觉出来的：`scripts\latency.ps1` 会向一个文本框注入十二次划选，每次都等待弹窗，并打印应用自己记录的样本。

在 Intel Core i9-14900HX、16 GB 内存、Windows 11 build 26200、2560x1600 缩放 150 % 上测得，release 构建：

| 数字 | 预算 | 实测 |
| --- | --- | --- |
| 空闲开销（弹窗关闭） | CPU 低于 0.5 % | 20 秒内 0.00 % |
| 空闲内存 | 低于 80 MB | 工作集 39.4 MB（私有 14.0 MB） |
| 从松开鼠标到卡片画出 | 低于 150 ms | p50 42 ms，p95 53 ms，最大 65 ms |

两个时间戳都来自应用本身：钩子在结束划选的那次松开鼠标处打点，弹窗通过 `popup_painted` 回报第一帧，`src-tauri/src/timing.rs` 每个样本打印一行。除非设置了 `GLOSSY_TIMING`，两边什么都不做；超过五秒的标记会被丢弃，而不会被配到另一次绘制上。

长时间运行的收支是数出来的，不是猜出来的：`src-tauri/src/vitals.rs` 给一天里可能被一直占着的地方各留了计数——鼠标钩子、剪贴板、朗读引擎，共七个——并据此算出还有几个没还，测试直接读这些计数。运行中真正会变动的是剪贴板这一项；钩子和朗读引擎每进程只取一次、活到程序结束，所以对它们来说「多出一个」才算错。连续两次取词都看到不平衡，应用才在 stderr 上说一次。
```powershell
cargo build --release
powershell -ExecutionPolicy Bypass -File scripts\latency.ps1
```

脚本需要独占 release 二进制——第二个实例会装上第二个鼠标钩子，所以 Glossy 在运行时它拒绝启动——结束时它会关掉自己启动的那个实例。样本同时写进 `GLOSSY_TIMING_LOG` 和 stderr，因为 Glossy 是 GUI 子系统程序，从脚本启动的控制台不会留下来显示它的 stderr。

### 更新

Glossy 会向
`https://github.com/SpencerZXWu/Glossy/releases/latest/download/latest.json` 查询是否有更新的版本。只有携带用发布密钥生成的签名时，更新才会被接受：

```powershell
cargo tauri signer generate -w $env:USERPROFILE\.tauri\glossy.key   # once
```

把打印出来的公钥填入
`src-tauri\tauri.conf.json` 中的 `plugins.updater.pubkey`（里面的占位符正是设置窗口声称该构建无法自我更新的原因），并在构建发布版之前导出私钥：

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content $env:USERPROFILE\.tauri\glossy.key -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '<the password you chose>'
```

`tauri.conf.json` 中的 `bundle.createUpdaterArtifacts` 在该私钥存在之前保持关闭：
没有它打包器会失败，有它构建还会写出已签名的安装包和读取更新所用的 `latest.json`。请把私钥留在仓库之外——它是唯一能让发布版被替换的东西。

### 手动回归检查清单

在给发布版打标签之前运行这一清单。其中每一项都曾在某个时刻是真实的 bug，而且没有任何一项被自动化测试覆盖。

| # | 要做的事 | 应有的结果 |
| --- | --- | --- |
| 1 | 在干净的配置下启动 Glossy | 设置窗口打开，没有任何东西被意外预选，状态行显示捕获正在运行 |
| 2 | 关闭设置窗口，然后再次启动 Glossy | 没有第二个窗口，也没有第二个鼠标钩子：通知显示 Glossy 已在运行，托盘图标可以再次打开窗口 |
| 3 | 勾选"随 Windows 启动"，重启，然后登录 | 没有控制台窗口闪现，没有"运行中"卡片出现，托盘图标就在那里 |
| 4 | 取消勾选，重启 | Glossy 没有启动（`reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v Glossy` 查不到任何内容） |
| 5 | 在记事本、浏览器、Word 和终端中选中一个单词，然后点击选区下方的 Glossy 图标 | 图标每次都会出现在选区下方，此时还没有发出任何请求；点击后才弹出卡片，并带有该单词的音标和释义 |
| 6 | 在同样的每个程序中选中一个句子，然后点击图标 | 弹窗只显示译文，没有音标或释义，语言栏下方是灰色的原文 |
| 7 | 把弹窗拖到每台显示器和每个屏幕边缘 | 卡片在每台显示器上、在 100 %、125 % 和 150 % 缩放下都保持在工作区内 |
| 8 | 固定弹窗，点击桌面别处，等待超过自动关闭超时 | 卡片保持打开，直到取消固定或使用 × |
| 9 | 点击未固定卡片的外部 | 点击一落到外面，它就关闭 |
| 10 | 在 Windows 中切换浅色/深色，然后在设置中强制使用每种方案 | 两个窗口都跟随该选择，两者的文字和边框都清晰可读 |
| 11 | 对四个翻译服务各翻译一次——Glossy 自己的服务器配百度、同一台服务器配有道、免费的公开 Google 接口，以及下载好离线包之后跑在本机的模型——然后选中 `cloud-baidu` 并断开网络再翻一次 | 前四个都能出结果；断网时显示可读的错误和重试按钮，备用顺序里点名说明是哪一家没能应答 |
| 12 | 把正在运行的程序加入忽略列表，在其中翻译，然后移除它 | 它在列表中时不会弹出任何东西，移除后弹窗恢复 |
| 13 | 剪贴板中有文本时按 `Ctrl+Alt+C`，然后在剪贴板为空且有选区时再按一次 | 第一种情况下译文在光标旁打开，第二种情况下使用当前选区，两者都不会先出现图标 |
| 14 | 导出设置，在文件中改一个值，然后导入它 | 导入会应用改过的值，其余设置保持不变；导出文件里的凭据是 `dpapi:` 加密块，所以把这个文件贴到聊天窗口里也不会交出任何可用的东西 |
| 15 | 把历史记录设为 `最近 50 条`，翻译 60 段文本，然后把它设为 `关闭` | 列表保留 50 条，搜索能过滤它们，点击一条会在卡片中重新打开它，`关闭` 会清空文件 |
| 16 | 修改不透明度、字号和宽度，然后重启 | 弹窗保持所选择的值 |
| 17 | 打开更新部分 | 没有签名密钥的这个构建会隐藏检查按钮并说明该构建无法自我更新；密钥对存在之后，`立即检查` 要么报告当前运行的版本，要么报告正在等待的那个版本 |
| 18 | 按一次朗读按钮，再按一次那个正在朗读的按钮，然后开始一次朗读并关闭卡片 | 朗读时按钮变成停止方块，语音停下后变回喇叭；第二次按下会停止朗读，关闭卡片也会停止朗读，下一次卡片不会被上一次的朗读盖过 |
| 19 | 窗口藏在托盘里时按 `Ctrl+Alt+G`，再在窗口最小化时按一次 | 两次窗口都会切到最前，之后 `Ctrl+Alt+C` 照常可用 |
| 20 | 清空 `Ctrl+Alt+Q` 字段后重启，再重新录制一个已被其它程序占用的组合 | 字段为空时不会注册任何快捷键，另外两个照常可用；被拒绝的那个只在它自己的字段下报告，不影响另外两个 |
| 21 | 按 `Ctrl+Alt+Q` 框选一段文字，然后再按一次并用 `Esc` 取消 | 第一种情况下识别出的文字在弹窗里翻译；第二种情况下不发出任何请求，也不扣额度 |
| 23 | 选中一段较短的文字，编辑灰色原文后按 `Enter`，然后在编辑状态下按 `Esc` | 改过的文字会被翻译，卡片显示新译文——光标在字段里时卡片会先让出自己那个 `Ctrl+Enter`，所以这个键是去翻译，而不是把译文替换回后面的程序；字段里按 `Esc` 会把译文对应的原文放回去，且不关闭卡片 |
| 30 | 在文本框里选中一段文字，翻译它，然后按 `Ctrl+Enter` | 选区原位被译文替换，译文下方的按钮显示「已替换原文」，并按设置把剪贴板恢复成原来的内容 |
| 31 | 从历史记录里重新打开一条旧译文，然后按 `Ctrl+Enter` | 卡片上没有替换按钮，这个键对卡片也不起作用——最前面的程序照旧收到它自己的 Ctrl+Enter |
| 32 | 固定卡片，从它的标题栏打开设置，再在未固定的情况下重复一次 | 设置窗口出现时固定住的卡片还在原地；未固定的那张已经消失 |
| 33 | 只用键盘走一遍设置窗口：在侧栏里按 Tab 和上下方向键，在每个页面里按 Tab 走完所有控件，用 Enter 和空格操作它们，再打开一次「删除引擎」那个确认框并用 Tab、Shift+Tab 和 `Esc` 操作 | 每一个控件都能走到、都用得上，焦点环在每一个上面都看得见；确认框在回答之前一直把键盘握在手里，关掉之后焦点回到原来那个控件；而且被一次保存重绘过的控件——语言选择、历史记录的某一行、备用服务里的箭头——仍然拿着键盘，不会把焦点送回页面顶部 |
| 34 | 点进卡片灰色的原文，然后只用键盘走一遍卡片：Tab 走到底部的引擎菜单，方向键在其中移动，分别用 `Esc` 和 Tab 关掉它 | 键盘交到卡片手上，控件按绘制顺序被逐个走到，引擎菜单用方向键打开、用 `Esc` 或 Tab 关闭，关掉后焦点回到它自己那个按钮上 |
| 35 | 打开 Windows 的对比度主题（设置 → 辅助功能 → 对比度主题），两个窗口各看一眼，然后关掉 | 两个窗口都改用系统配色，没有任何文字是靠半透明表面读出来的，聚焦控件的焦点环和开关的开/关状态依然看得出来；关掉之后原来的浅色/深色配色照旧回来 |
| 36 | 在资源页下载第二种语言并勾上它，对那种语言的文字截一次图，然后删掉这个包 | 下载只取新的一对文件（引擎不会重新下载）；截图同时交给两种语言识别，结果用图像里那种文字正确识别；删掉之后这一项自动取消勾选，同时至少还保留着一种 |
| 37 | 在资源页把每一类行都看一遍 | 每个可下载的文件都写明来源与许可证，来源区块能展开并写出 RapidOCR、PaddleOCR 与 Apache-2.0，安装目录里 `glossy.exe` 旁边有 `THIRD_PARTY_NOTICES.md` |
| 38 | 在文字识别引擎已安装的情况下按截图快捷键，再对一种尚未下载语言包的语种按一次 | 松开矩形的那一刻卡片就出现在光标下——写着即将使用的引擎，或者说正在准备文字识别——读完之后卡片停下来显示识别到的文字（可复制），按下它的**翻译**按钮才出现译文 |
| 39 | 在卡片的引擎菜单里切到另一个服务，然后打开设置，在别的页面改一个无关选项再关闭 | 引擎仍然是卡片选的那个；两个窗口与设置文件一致，不会自己变回百度 |
| 40 | 在一台还需要下载识别引擎的机器上，点资源页的**下载引擎**，然后盯着语言那一行看它下载 | 运行时和检测模型到达期间，进度条和数字出现在引擎那一段下面；语言那一行只数它自己的文件——10 MB 的一门语言不会显示成 33 MB 的引擎；失败时消息出现在它所属的那一行 |
| 41 | 把历史记录文件设为只读（`attrib +r "%APPDATA%\com.glossy.translator\history.json"`），翻译一次，然后打开**文件与日志** | 应用照常工作，失败信息写在 `glossy.log` 里；页面显示路径和新的文件大小，**打开所在文件夹**会用资源管理器打开并选中 `glossy.log`，**清空**之后文件为空、大小显示 0.0 / 256 KB |
| 42 | 往 `glossy.log` 里粘贴文本让它超过 256 KB，然后再制造一次失败 | `glossy.log.1` 是旧的那份，`glossy.log` 从新的一行重新开始，不会留下第三个文件 |
| 43 | 卡片还在读取时，再连按两次划词快捷键，然后从托盘图标打开窗口 | 卡片显示最新一次选中的内容，不会在它后面再堆一张；托盘图标仍能打开窗口——钩子和卡片都从这一次挤压中活了下来 |
| 44 | 在没有签名密钥的构建上，于「更新」页点击那个发布页地址 | 页面在默认浏览器中打开，而当前窗口原地不动——它不会导航离开设置页；在可以自动更新的构建上，这一行根本不显示 |
| 45 | 在「语言」页把「翻译服务」从百度改成有道，再改成 Google，再改回百度，最后改成离线 | 下面的列表跟着上面的选择走，始终是另外几项各出现一次——选有道时是「百度翻译、Google」，选 Google 时是「百度翻译、有道翻译」，而选离线时是「百度翻译、有道翻译、Google」，因为本机模型只是读者自己做的选择，从来不是应用替他做的替换——不会出现同一家两次，也不会漏掉任何一家；设置文件里保存的也是同一份列表 |
| 46 | 在一个上游无法应答的服务上翻译一次（例如百度额度已用尽），然后断开网络再翻译一次 | 页脚写的是回答的那一家，它下面那行写的是没答的那一家以及原因——「百度翻译 未能应答——它的额度已用尽」，中转自己连不上时则是「有道翻译 未能应答——连不上 Glossy 的中转服务器」，绝不会反过来——同一行也在 `glossy.log` 里，而 `settings.json` 里的 `service` 仍然是所选的那一家：选择没有自己变过 |
| 47 | 卡片在屏幕上时，按标题栏里的相机按钮，然后在别的程序里框选一段文字 | 屏幕定住之前卡片已经消失；框选范围内的文字翻译进同一张卡片（当日额度相应减少）；若在遮罩里按 `Esc` 取消，则不会发出请求，也不会留下卡片 |
| 48 | 把鼠标停在卡片里的相机按钮、它旁边的设置按钮，以及本窗口里的截图按钮上；然后录制一个新的截图快捷键再各停一次；最后清空那个字段再停一次 | 每个提示都同时写出功能名和做同一件事的组合键；组合键就是刚录制的那个；字段被清空后提示里就不再带组合键；「翻译」页那张卡片里的标记与悬浮卡片里的标记一样大，而不是图片文件的原始大小 |
| 49 | 把识别语言挨个勾上（日文、繁体中文、拉丁文、西里尔文、韩文），每一次都对写有那种文字的图截一张；然后只勾「中文与英文」再截同一张日文图 | 勾上几种就同时用几种：日文图在勾了日语时读出假名和汉字，只勾中文与英文时假名全丢、只剩猜出来的汉字——所以语言要自己勾；另外每多勾一种，截图识别只慢约 0.3 秒 |
| 50 | 在别的程序里复制一段文字，然后从托盘菜单点**翻译剪贴板**；再把剪贴板清空点一次；最后录制一个新的截图快捷键再打开一次菜单 | 卡片在指针处翻译刚复制的文字；剪贴板为空时卡片说明没有可翻译的文字，而不是点了没反应；**截图翻译**那一行显示的是刚录制的快捷键，不需要重启 |
| 51 | 在隔离测试环境模拟验证成功、拒绝和超时 | 验证成功后显示开发者功能，退出后隐藏。超时不计次，累计五次明确拒绝后重启也不显示入口 |
| 56 | 在「配色」页用方向键走一遍配色卡片，每张都按 `Space` 选中，并且每张都把模式在浅色与深色之间切一次 | 每张卡片都能用方向键选中且焦点环可见；选中后两个窗口立刻重绘——侧边栏、面板、演示卡片里的按钮和文字——而卡片自己的预览不动，因为每张预览的是它自己而不是当前窗口；标题栏和边框跟着配色走，选回 WinUI 时两者都交还给系统 |
| 57 | 在「配色」页逐个点强调色色块，再点最后一个并选一个不属于前八个的颜色，最后点 `跟随配色方案` | 选中的色块带外圈，下面那行会写出它是什么；一选就立刻重绘，包括在演示框里选中的文字和光标；最后一个会打开系统取色器，颜色以 `#rrggbb` 存进 `accent`；点 `跟随配色方案` 会回到配色自带的强调色，并把 `accent` 存成空 |
| 58 | 在高对比主题打开的情况下选一套配色和一个自定义强调色，看看两个窗口，然后关掉高对比 | 高对比方案压过两者——配色颜色和自定义强调色都不生效——关掉之后两者都原样回来 |
| 59 | 点击标题栏里的状态，在别的程序里选中一段文字，再点一次并重新选中，最后关掉设置窗口再打开 | 点一下就立刻暂停捕获——文字变成"已暂停"、圆点变灰，「常规」页的总开关也跟着变——暂停期间的选中不翻译也不扣额度；再点一次恢复，两处开关始终一致，窗口关掉再打开也还是这个状态 |
| 60 | 在浏览器或微信里拖选多张图片，然后再拖选一段文字 | 在没有文字的地方按住拖动不碰键盘：图片的选中状态留着，也没有任何内容被复制；拖选那段文字照常翻译，双击取词也照常——这个判断只对那些自身带文字的控件给出结论 |
| 61 | 用一份 `"guideSeen": false` 的设置文件启动，看自动打开的引导，用侧边步骤和方向键走完四步，按 Esc 关闭，再到**常规**页点**再看一次引导** | 引导开在第一步、键盘落在它里面；每一步显示各自的动画和两行说明，计数器跟着走，最后一步的**下一步**变成**开始使用**；Esc 关掉后设置文件里已是 `"guideSeen": true`；**常规**页的按钮会从第一步重新播放，之后再打开窗口也不会自动弹出 |
| 62 | 引导开着时按暂停，切换界面语言，再打开高对比主题和一套配色 | 暂停后每个场景都停在原地，按钮变成播放；文案、步骤和计数器随新语言变化，不需要重开窗口；在高对比和配色下场景依然清楚，因为里面每个颜色都是 token |
| 63 | 在**常规**页填好百度的 APP ID 与密钥，然后打开**语言**页和**文本翻译**页的**翻译渠道**下拉框 | 两个下拉框里都出现「百度翻译 — 自填密钥」，两个列表始终一致；选中它之后，单词和句子都由这个账号翻译而不是走 Glossy 的服务器（额度提示行保持为空，卡片页脚写的是「百度翻译（自填密钥）」） |
| 64 | 在选中 `api-baidu` 的情况下清空密钥字段，然后打开设置文件 | 字段清空的同时它从两个下拉框里消失，选择回落到 `cloud-baidu`，两个语言列表跟着变；`settings.json` 里的 `apiBaidu.apiKey` 是 `dpapi:` 加密块，而不是密钥本身 |
| 65 | 在兼容 OpenAI 的那组字段里先填错的密钥，再填对的，最后填一个不存在的模型名 | 密钥不对时，在状态码之后会带上该服务自己的原因；密钥正确时一次请求就能拿到单词的译文、音标和释义；模型不存在时如实报告，而不是报成「返回内容无法解析」 |

### 工具链说明（Windows，GNU 工具链）

本项目使用 GNU Rust 目标（`x86_64-pc-windows-gnu`）构建，它不需要安装
Visual Studio，但有三个小怪癖：

- `windows` crate 会让导入表增长到旧版 MinGW binutils 无法接受的程度。
  因此 `src-tauri/Cargo.toml` 声明了 `[lib] crate-type = ["rlib"]`，应用 crate 只作为二进制文件链接。
- `cargo test` 在测试执行器中也同样需要生成的资源归档（图标、版本信息和
  common-controls v6 清单），否则执行器会在 `main` 之前以 `0xC0000139` 启动失败。`src-tauri/build.rs` 为 `libresource.a` 添加了一条普通的
  `cargo:rustc-link-arg`，以覆盖每个测试目标。构建脚本无法区分二进制目标和测试目标，
  因此二进制目标会收到两次该归档，GNU ld 会打印 `.rsrc merge failure: multiple non-default
  manifests` 警告；生成的 `.exe` 仍然携带清单并能运行。
- GNU 目标以动态方式链接 `WebView2Loader.dll`（MSVC 会把它直接链进可执行文件），
  因此安装包必须一并携带这个 DLL。`src-tauri/build.rs` 从锁定版本的 `webview2-com-sys`
  依赖包中把对应架构的 DLL 复制到 `src-tauri/resources/`，`bundle.resources` 让它在安装好的
  程序目录里落在 `glossy.exe` 旁边，`scripts/release.ps1` 在缺少它时会拒绝发版。
  `tauri-build` 自己复制到 `target/<profile>/` 的那一份只够从构建目录直接运行。

```powershell
cd src-tauri
cargo test   # 326 tests; see "Checks" above for lint and format runs
```

### 内容安全策略

`src-tauri/tauri.conf.json` 里的 `app.security.csp` 不再是 `null`，而是一份显式白名单：

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
font-src 'self'; connect-src 'self' ipc: http://ipc.localhost; media-src 'none';
object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none';
form-action 'none'
```

窗口不加载任何远程内容 —— 没有 CDN、没有远程字体、没有远程图片 —— 所以试图联网的
页面会被拒绝。其中两项是为框架而不是为应用准备的：`connect-src` 里的 `ipc:` 和
`http://ipc.localhost` 是窗口在 Windows 上与 Rust 侧通信的方式，`script-src` 与
`style-src` 需要的哈希由 Tauri 自己补上。`img-src` 允许 `data:`，这样要内联一个图标
时不必改动策略。翻译请求不受影响：它们从 Rust 发出，而不是从窗口发出。
