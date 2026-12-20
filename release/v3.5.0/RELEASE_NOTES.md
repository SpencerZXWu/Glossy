# 3.5.0 钇 Yttrium

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

- 文本翻译页和 OCR 确认页新增本地文本整理，支持修改前后预览、逐处选择合并、应用和还原。
- 保守建议合并连续长段落中的换行，保留空行、编号、列表、缩进及常见代码结构。
- 英文跨行连字符和多余空格清理默认关闭，可按需启用并检查。
- 原文变化后要求重新确认预览，应用后继续编辑时阻止还原覆盖新内容。
- 整理操作不发起翻译请求。当前依据识别后的纯文本判断，尚未使用 OCR 文字框坐标。
- 安装包未签名。

<a id="en"></a>

## English

- Organize text locally in the text translation page and OCR confirmation popup. Compare the original and preview, review individual joins, apply changes and restore the source.
- Suggest joins conservatively for consistently wrapped paragraphs, preserving blank lines, numbered items, lists, indentation and common code structures.
- Line-end hyphen removal and extra-space cleanup are disabled by default.
- Source edits require a fresh preview before applying. Restore protects edits made after applying.
- Cleanup does not submit a translation request. Detection uses recognized plain text without OCR bounding-box geometry.
- Installers are unsigned.
