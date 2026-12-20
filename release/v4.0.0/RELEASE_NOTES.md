# 4.0.0 锆 Zirconium

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

- 工作区新增“片段收集”，可主动追加输入或剪贴板中的文字。
- 支持编辑、排序、移除、清空以及最近 20 次撤销，保留片段内换行与缩进。
- 按当前顺序以空行合并片段，提供全文预览，并复用本地文本整理。
- 点击“翻译全部”后才将合并文本提交给当前服务，保留离线保护。
- 未追加的输入会提示确认。超过原有单次 1800 字符上限时保留内容并阻止提交，不自动拆分请求。
- 片段仅在本次运行期间保留，退出应用后清空，不增加剪贴板持续监听或磁盘草稿。
- 大版本名称更新为锆 Zirconium，原子背景使用对应元素配置。
- 安装包未签名，尚未进行实际安装测试。

<a id="en"></a>

## English

- Collect passages in a dedicated workspace page by explicitly appending typed or clipboard text.
- Edit, reorder, remove and clear passages, with up to 20 undo operations. Internal line breaks and indentation are preserved.
- Review the combined text, separated by blank lines, and organize it locally before translating.
- Translate all submits the combined text to the selected service while preserving offline protection.
- Unappended input requires attention before submission. Text over the existing 1,800-character limit stays available for editing and is not submitted or automatically split.
- Passages remain in process memory until the app exits. No continuous clipboard monitoring or draft files are added.
- The major version is named Zirconium, with the corresponding atomic background.
- Installers are unsigned and have not been manually installed for testing.
