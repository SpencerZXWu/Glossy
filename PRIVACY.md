# Glossy · Privacy

<a id="en"></a>

## English

Glossy Pro cloud activation sends the activation code and a random device credential to the relay. The shared store uses hashed identifiers for device bindings and keeps balances, usage and up to 30 ledger entries. Baidu LLM translation sends your text and supplied context via the relay. Requesting a document character count uploads the file and its name to Baidu via the relay before translation is confirmed. Comparison sends text to each selected online service. Local glossary lookup runs on this computer.

With history enabled, successful LLM and comparison translations are stored locally with the source text. Document history keeps the file name and job ID, but no file content. Windows protects the query ticket and download URL for the current login. The shared credit ledger matches document activity using a random job ID and stores no filenames or download links. Opening a link passes it to your default browser, which may retain its own history.

Timed copy collection is off by default. When explicitly enabled for 1, 5 or 15 minutes, Glossy samples clipboard text from other applications and appends accepted copies to the local collection. Pausing does not extend the deadline. Text stays in memory and is not automatically translated or uploaded. Unknown sources and internal copies are skipped.

Collected passages and their undo history stay in process memory until the app exits. Appending, reordering and organizing passages do not submit them for translation. Translate all submits the combined text to the selected service.

Glossy keeps up to 64 translation entries in memory. Successful results can be reused for two minutes. Expired entries may remain until replaced or the app exits. Deleting a history item, clearing history or changing its limit clears this cache. History and vocabulary are stored separately.

Glossy requires no account and collects no analytics or telemetry. Your translation mode determines where text is processed.

**Where the text goes** — the target you picked in the settings:

- **Google Translate** (`translate.googleapis.com`) — a public endpoint run by Google.
- **The built-in engines** — the project's relay, with source code
  in [`server/`](./server/README.md), which forwards text to the chosen translation service. Depending on configuration, providers include Baidu, Youdao, Tencent, Glossy AI, DeepSeek, Microsoft Translator, Caiyun, Qwen MT, Volcengine and NiuTrans. It counts the characters a day per installation and per
  address and stores nothing else: the text is not logged and not kept. **The app's own version
  number goes with each request**, so the relay can tell a build it no longer serves and can
  pass back a one-line announcement; the version is all it learns about the copy of Glossy on
  this machine. The installation is
  identified by an id derived from this computer and this Windows account (a hash of the two,
  so neither is sent), which is what keeps the daily allowance the same one after installing
  the app again.
- **A service of your own** (`api-baidu`, `api-openai`) — only if you filled its credentials
  in on the General page, and then the text goes from this machine **straight to that
  service**: Baidu's `fanyi-api.baidu.com` with your own APP ID and key, or the address you
  typed for the OpenAI compatible entry. The project's relay is not in the path, receives
  nothing, and cannot count anything. That service sees the text under its own privacy
  policy, as the account holder's request.
- **Offline translation (3.1.1 and later)** uses a model downloaded in Resources. The source and its surrounding sentence are not sent to translation or dictionary servers. Glossy skips online dictionary and exchange-rate lookups. A missing pack or model error stops translation without an online retry. Switching providers does not resubmit the previous offline text. Earlier versions could perform online lookups and retries. Update before translating sensitive text.

**Local OCR** processes the screenshot on this computer. The image is never uploaded. Review is the default. With automatic screenshot translation enabled, the recognized text goes directly to the selected service. Copy-only captures stay local.

**Online translation** can send a word to the relay and public dictionary services for definitions, or translate its surrounding sentence when that option is enabled. Exchange-rate requests use a currency code. Online fallback can send text to other configured services.

**Update checks** are off by default. Turned on in the settings, the app asks GitHub for
`releases/latest` of this repository.

**What is stored locally**, in `%APPDATA%\com.glossy.translator\`: `settings.json` (settings
and the credentials you filled in yourself, each of those encrypted with Windows `DPAPI` for
this Windows login before it is written), `history.json`,
a small `rates.json` cache, and `glossy.log` — the failures the app ran into, capped at
256 KB, with the file before it kept as `glossy.log.1`. Nothing in that folder is uploaded;
deleting it removes the settings, the history and the log. A key encrypted for another
Windows login — a settings file copied from another machine, or from an older install — cannot
be unlocked here and is dropped rather than kept. `Export…` writes the same protected shape
into `Documents\glossy-settings.json`, so the exported file never carries a usable key. A
settings file written by an older version may still hold a key that version asked for: it is
dropped, unused, the next time the settings are saved.

The services above receive what they are sent under their own privacy policies.

<a id="zh-cn"></a>

## 中文

激活 Glossy Pro 云端额度时，客户端向中转服务发送激活码和随机设备凭据。共享数据库用哈希标识记录设备绑定，保存余额、用量和最近 30 笔额度明细。百度大模型翻译会经中转服务发送原文及填写的上下文。点击统计字数时，文件和文件名就会经中转服务上传至百度，确认后才开始翻译。多服务对比会向所选的各在线服务发送原文。术语库匹配在本机完成。

开启历史记录后，大模型和多服务对比的原文与成功译文会保存在本机。文档历史保留文件名和任务编号，不保存文件内容。查询凭证和下载链接由 Windows 按当前登录用户加密。云端额度明细通过随机任务编号关联文档，不保存文件名或下载链接。打开译文链接时，默认浏览器可能另行保留访问记录。

限时复制收集默认关闭。主动开启 1、5 或 15 分钟会话后，Glossy 检查其他应用的剪贴板文字，将通过来源过滤的内容追加到本地片段列表。暂停不延长截止时间，内容仅存于内存，不自动翻译或上传。来源不确定及应用内部复制会跳过。

片段收集内容与撤销记录仅在应用运行期间保留于内存，退出后清空。追加、排序和整理不会提交翻译，点击“翻译全部”才将合并文本提交给所选服务。

Glossy 在内存中最多缓存 64 条翻译记录，成功的译文可在两分钟内复用。过期内容可能保留至被替换或退出应用。删除历史条目、清空历史或更改历史上限都会清空翻译缓存。历史记录和生词本单独保存。

Glossy 无需账号，不收集使用统计或遥测数据。翻译文本的处理位置取决于所选服务。

**文本发给谁** —— 取决于你在设置里选的渠道：

- **Google 翻译**（`translate.googleapis.com`）—— Google 提供的公共端点。
- **内置引擎** —— 项目自己的中转服务，源码在 [`server/`](./server/README.md)，按选择和部署配置把文本发送给百度、有道、腾讯、Glossy AI、DeepSeek、微软翻译、彩云小译、千问翻译、火山翻译或小牛翻译。它只按"每台设备 / 每个地址 / 每天"
  统计字符数，其余什么都不存：文本不写日志、不落盘。**每次请求还会带上应用自己的版本号**，
  中转服务据此判断某个版本是否还能继续提供服务，也可以回一句公告；除版本号外，它不会知道这台
  机器上这份 Glossy 的任何信息。设备用一个由本机与当前 Windows 账户推导出的
  安装 ID 标识（两者哈希后的值，二者本身都不会被发送），这样重新安装应用后每日额度仍然是同一份额度。
- **你自己的服务**（`api-baidu`、`api-openai`）—— 只有在「常规」页填过它的凭据时才会用到，此时文本
  从本机**直接发往那个服务**：你自己的 APP ID 与密钥对应的百度 `fanyi-api.baidu.com`，或者你为兼容
  OpenAI 的渠道填写的地址。项目自己的中转服务完全不在链路上，收不到任何东西，也无从统计。那个服务
  按自己的隐私政策处理收到的文本，看到的是账号持有者本人的请求。
- **离线翻译（3.1.1 起）**使用「离线资源」下载的本机模型。离线翻译不会将原文或所在句子发送给翻译或词典服务器，也不会查询在线词典和汇率。模型缺失或运行失败时直接报错，切换服务不会自动重发离线原文。旧版可能联网查词或重试，请先升级再翻译敏感内容。

**本地 OCR** 在电脑上处理选取的屏幕区域，截图不会上传。默认先校对再翻译。开启「截图识别后直接翻译」时，识别出的文字会直接交给所选服务，使用在线服务时会联网发送。截图复制仍仅在本机处理。

**在线翻译**可能将单词发给中转服务和公开词典查询释义。开启例句上下文时，还可能翻译单词所在的句子。汇率查询只需要货币代码。启用在线服务回退时，其他已配置的服务也可能收到原文。

**更新检查**默认关闭。在设置里打开后，应用会向 GitHub 查询本仓库的 `releases/latest`。

**本地存储**在 `%APPDATA%\com.glossy.translator\`：`settings.json`（各项设置，以及你自己填写的凭据——
每一条在落盘前都用 Windows `DPAPI` 按当前 Windows 登录加密）、`history.json`、一个小的 `rates.json`
缓存，以及 `glossy.log`——应用遇到过的失败，上限 256 KB，写满后旧的那份保留为 `glossy.log.1`。
该目录的内容不会上传；删掉它就等于删掉了设置、历史和这份日志。为另一个 Windows 登录加密过的密钥——
从别的机器或别的安装复制过来的设置文件——在这里解不开，会被丢弃而不是留着。`导出…` 写进
`Documents\glossy-settings.json` 的也是同样的加密形状，所以导出的文件永远不会带走一把能用的密钥。
旧版本写出的设置文件里可能还留着一个当时索要的密钥：它会在下次保存设置时被丢弃，且不会被使用。

上述服务按照它们各自的隐私政策处理收到的内容。
