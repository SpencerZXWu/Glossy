# 公共服务费用控制与上线步骤

2026-12-14 的线上健康检查返回 `counters.shared=false`。旧版本按实例计数，无法用单实例限额保证总用量。客户端更新不会修改服务端。

## 先停止新增支出

如果无法继续承担费用，先在云端暂停公开函数的 HTTP 入口，并检查旧版本和其他公开入口。保留配置以便恢复。该操作会中断公共翻译、词典、汇率与云 OCR。自有密钥直连及已安装的离线功能可继续使用。计费平台可能仍有在途请求和固定费用。

## 广州 Web 函数沿用实例计数

仅在接受实例回收清零、扩容后每个实例各有一份额度时使用。此模式不能保证全站费用上限。先检查供应商侧的额度、自动充值和超额扣款设置。需要跨实例限额时按下一节部署。

1. 下载现有函数代码并单独备份环境配置。保留百度、有道、IP_SALT 等已有变量，设置 ALLOW_LOCAL_QUOTA=1、CLOUD_CHOICES=deepseek,caiyun，以及 DEEPSEEK_API_KEY 和 CAIYUN_TOKEN。无需配置 REDIS_HOST。
2. 在仓库根目录运行 `npm.cmd --prefix server run build:scf`。在现有 Web 函数的在线编辑器中仅替换 index.mjs 为 server/dist/scf/index.mjs 的完整内容，保留启动脚本、端口和运行时。保存并部署。
3. 检查 /v1/health 返回 configured=true、paused=false、counters.shared=false，vendors 应包含 baidu、youdao、deepseek、caiyun。检查 /v1/services 的 selectable 只有 deepseek 和 caiyun。用旧客户端验证原有翻译。若原有功能异常，恢复备份的代码和环境配置。
4. 只关闭两个新增渠道时设置 CLOUD_CHOICES=none。删除这个变量会恢复旧自动路由。未配置共享存储时，单独删除 ALLOW_LOCAL_QUOTA 会导致公共翻译返回 503。

## 广州 Web 函数切换至共享计数

2026-12-16 的控制台截图显示，`glossy-cloud` 未设置 `REDIS_HOST`，未接入 VPC。请求最大并发值 1 只限制单实例同时处理的请求数。不同实例的临时文件互不可见，不能用扩大临时磁盘或调整时区解决。

1. 先检查广州地域有无可复用的持久化 Redis。没有可用存储时，先不要覆盖线上入口。新版默认在没有共享计数时拒绝公共翻译并返回 503。
2. 在测试函数的网络配置中保留公网访问，选择能访问 Redis 内网地址的 VPC 和子网。按需允许函数访问 Redis 端口，避免公开 Redis。核对翻译上游仍可访问。参见[腾讯云网络模式 2](https://cloud.tencent.com/document/product/583/123457)。
3. 保留原环境变量，尤其是 IP_SALT。在测试函数中配置下文所列 Redis 变量。先在可访问该私网的环境运行 Redis 检查，再切换生产。
4. 在项目根目录执行 `./scripts/quota-check.ps1 -Endpoint <测试函数地址>`。默认测试标识只用于检查共享状态和读数一致性。另用同一安装标识翻译一段未缓存的新文本，确认用量增加后，完全退出再启动应用，在同一 UTC 日内核对用量没有回退。重复读到 0 不能证明扣减成功。

## 部署 2.4.1

1. 记录旧函数版本、配置和流量指向。在 server 下执行 `npm run build:scf`，把 `dist/scf/index.mjs` 用作 Node 函数入口。先将 `CLOUD_PAUSED=1`，保持旧入口停止。不要在旧代码上依赖这个新开关。
2. 如只维护桌面版，可一直暂停公共服务，无需采购 Redis。需要重开时，在可访问翻译上游的私网配置持久化 Redis。设置 REDIS_HOST、REDIS_PORT、REDIS_PASSWORD 和所需的 REDIS_USER。使用单节点或兼容双键 Lua 的服务，避免内存淘汰计数键。不要将密钥放进仓库。运行 `npm run check:redis` 验证认证、读写和锁。
3. 显式检查下表所有变量。旧部署中已设置的正数将覆盖默认值。新计数库不会导入旧实例的临时文件，建议在北京时间 08:00 日切时切换，首日扣除已用预算。切换不会恢复旧月度记录。
4. 检查 `/v1/health` 的 `paused=true` 和 `counters.shared=true`。在预发布环境取消暂停，用测试上游做并发请求和故障测试。确认跨实例用量一致，Redis 不可用返回 503，超限返回 429，拒绝请求没有上游调用。健康检查的 PING 只说明 Redis 可达。
5. 通过后再将生产流量全部指向新版并设置 `CLOUD_PAUSED=0`。不要配置 `ENABLE_LEGACY_OCR=1`。默认拒绝旧版云识图，桌面端下载引擎后本地识别不限次。监测 /v1/stats 的 today.budget、today.ocrAttempts、错误率和各上游实际账单。出现异常先暂停入口，再回滚代码。不要重新开放按实例计数的旧版。

| 变量 | 默认值 | 用途 |
| --- | ---: | --- |
| DAILY_CHARS_PER_CLIENT | 10000 | 每安装每天 |
| DAILY_CHARS_PER_IP | 15000 | 每网络地址每天 |
| DAILY_CHARS_TOTAL | 15000 | 全站每天预扣字符，含失败请求 |
| DAILY_PAID_REQUESTS | 0 | 不限制每日请求总次数，继续限制字符数和每分钟请求数 |
| ENABLE_LEGACY_OCR | 未设置 | 关闭旧云 OCR，截图不上传 |

前三项字符上限设为零或无效值会回到默认值。日、月均按 UTC 切换。本地单进程调试可显式设置 `ALLOW_LOCAL_QUOTA=1` 及 `HOST=127.0.0.1`。依赖全站限额的部署必须关闭本地计数。Cloudflare Worker 使用 Durable Objects，两种部署之间不会自动共享预算。

用户失败退款只减少个人、IP、成功用量等计数。运营预算保留已经发出的尝试。上游重试、切换供应商、模型输出和函数运行都有独立成本，字符数无法保证实际账单。需要在供应商侧同时限制消费，避免自动超额付费。停用未使用的上游凭据。

## 免费运营

桌面端免费使用，不接入会员或支付。大批量文本可引导用户使用个人密钥直连。按天查看公共预算消耗和耗尽时间。全站 15000 字符由所有用户共享，每安装的 10000 字符是上限，不保证每个人都能用满。优先寻找能直接提供 API 额度的合作方，约定公开署名和额度上限，不向合作方提供用户选区、截图或安装标识。

## 客户端可选云端翻译

在测试函数上完成共享计数检查后，再启用服务。保留原来的百度和有道配置。所有凭据只保存在服务端。

- 腾讯翻译需要设置 `CLOUD_CHOICES=tencent`、`TENCENT_MT=1`，并提供有机器翻译权限的 `TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`。无需启用云端 OCR。
- Glossy AI 翻译需要设置 `CLOUD_CHOICES=llm` 和 `LLM_API_KEY`。在服务端核对 `LLM_ENDPOINT`（完整 Chat Completions 地址）和 `LLM_MODEL`，确保密钥与目标服务一致。
- 同时开放时用 `CLOUD_CHOICES=tencent,llm`。临时关闭两项用 `CLOUD_CHOICES=none`。删除变量会恢复旧版自动路由，已配置的 AI 或腾讯服务可能参与普通请求。
- 设置该变量后，两项独立调用，共用既有额度。用户选择后会保存为常用服务，后续翻译也会使用它。开启前先核对供应商计费与额度。
- 访问 `GET /v1/services` 检查 `selectable` 列表。此请求不会调用翻译供应商。客户端缓存 10 分钟，重启后重新读取。旧版客户端不显示新增服务。
