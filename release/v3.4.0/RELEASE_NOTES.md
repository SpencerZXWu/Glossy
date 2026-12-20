# 3.4.0 钇 Yttrium

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

- 降低历史记录上限时保留最近的记录。翻译期间关闭历史记录后，返回的译文不再写入历史。删除记录、清空历史或调整上限时清空翻译缓存。
- 同步文本翻译页和设置页的服务选择。翻译按钮优先读取输入框选区，无选区时翻译全文，取消选择或修改文本后清除旧选区提示。
- 修正历史记录和生词本的复制、删除与清空反馈，修正诊断信息复制失败时的提示。
- 划词判断说明移至常规与划词页，修复关于页窄窗口溢出，统一刷新图标和中英文操作说明。
- 主译文与上下文译文增加有界内存缓存，成功结果最多复用两分钟，重启后清空。
- 相同请求合并，服务、语言、模型、参数和配置隔离。取消不会锁住后续请求，失败允许重试。
- 文本翻译页和弹窗增加重新翻译按钮，可绕过当前主译文缓存。

缓存最多保留 64 项，退出应用后清空。重新翻译只刷新主译文，词典、上下文和汇率独立处理。

<a id="en"></a>

## English

- Reuse successful translations for up to two minutes and combine identical requests in progress. The in-memory cache holds up to 64 entries and keeps offline and online requests separate.
- Use the refresh button in the main window or popup to translate again. Dictionary entries, context and exchange rates refresh separately.
- Lowering the history limit now keeps the newest entries. Disabling history while waiting for a translation prevents that result from being saved. Removing history entries or changing the limit clears the translation cache.
- Keep both translation service selectors in sync, ignore selections outside the input and clear stale selection hints.
- Correct copy and deletion feedback, move the selection hint to its settings page and keep the About artwork inside narrow windows.
