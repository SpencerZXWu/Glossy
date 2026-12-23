# 自备密钥服务配置

DeepL 现有 Free/Pro 为旧版 API 套餐，新账号以控制台显示的 Developer/Growth 等套餐及接口说明为准。普通翻译器订阅不等于 API 订阅。开启自动备用时，自配置失败仍可能切换到内置服务；只使用自己的密钥时需关闭自动备用或只保留自配置备用。

4.2.1 增加 DeepL、微软 Translator 和彩云小译原生翻译接口。DeepL 默认使用 API Free 地址，API Pro 请改为 https://api.deepl.com/v2。微软填写资源密钥，区域资源同时填写对应区域。彩云使用应用 Token，翻译方向需包含简体中文。

每家自配置都有独立启用开关，新填写配置需主动勾选启用。关闭后保留凭据，但不再出现在服务选择和备用队列中。为兼容旧配置，旧版已填写且未显式关闭的服务保留启用。关闭正在使用的自配置时，应用切换到可用内置服务并清除旧演示结果，避免重新提交旧原文。

原生接口格式参考 [DeepL 翻译接口](https://developers.deepl.com/api-reference/translate/request-translation)、[微软 Translator](https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate)。彩云沿用项目已接入的 Token 接口格式。仍需真实账号验证密钥、资源及配额是否可用。

在“翻译服务”下的“使用自己的 API 密钥”中，百度、DeepSeek、千问、智谱、Moonshot、硅基流动和通用 OpenAI 兼容接口可单独展开收起。点击“前往配置平台”打开对应官方页面。

新增兼容服务分别保存接口地址、标准 API 密钥和模型 ID。模型需在对应账号中可用，不预设容易过期的模型名称。国内接口地址已预填，其他地域、业务空间或专属部署请修改地址。千问推荐使用业务空间专属域名，旧的 DashScope 地址目前仍被官方支持。

填写密钥与模型后，服务出现在翻译及备用列表。密钥写入本机设置文件时使用当前 Windows 用户的加密保护，沿用既有导入解密流程。新服务的请求直接发往填写的地址，平台按用户自己的账号计费。通用 API 原有额外 JSON 参数仍保留。当前新增服务不改动 Glossy 云端代理。

备用服务调整后显示平滑换位及短暂高亮，保存同一顺序不会打断动画。系统减少动态效果或关闭交互动效时保留位置调整，关闭移动动画。

接口依据官方兼容文档接入，尚未使用真实密钥进行计费调用验证。

- [DeepSeek API 文档](https://api-docs.deepseek.com/)
- [千问 OpenAI 兼容接口](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)
- [智谱 OpenAI 兼容接口](https://docs.bigmodel.cn/cn/guide/develop/openai/introduction)
- [Moonshot Chat Completions](https://platform.moonshot.cn/docs/api/chat)
- [硅基流动 Chat Completions](https://docs.siliconflow.cn/docs/api/chat-completions-post)
