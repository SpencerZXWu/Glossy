# 3.2.0 钇 Yttrium

- OCR 识别后保持窗口位置，翻译前可切换服务并保留编辑内容。移除 Glossy 标志悬浮光框。

- OCR、API、CPU 等独立技术缩写优先使用本机术语映射，避免离线模型重复扩写。

- 根据识别框位置合并同行 OCR 片段，改善同一行文字被误拆成多行的问题。

- OCR 和划词保留原文换行与空行，原文和译文支持多行显示，离线翻译逐行处理。

- 新增静默 OCR。按 Ctrl+Alt+W 框选屏幕文字，识别后直接复制并通知，可在快捷键设置中修改或清空。
- 截图翻译页面新增「静默识别并复制」按钮。需要先下载 OCR 引擎和语言包。
- 离线翻译增加重复检测与按输入长度计算的生成上限，超长输入提示分段，不再显示未完成的超长译文。
- 减少离线解码中的数据复制。实际耗时取决于文本、模型与设备。
- 修复弹窗等待译文时主动切换翻译服务导致窗口关闭的问题。主动选择在线服务会将当前文字提交给该服务。

## English

- Keep the OCR result popup in place and allow changing providers before submitting edited text. Remove the hover glow around the Glossy mark.
- Group OCR fragments by screen position while preserving actual line breaks.
- Use exact local translations for common standalone technical abbreviations such as OCR, API and CPU.

- Preserve explicit OCR and selection line breaks, render multiline source and translations, and translate offline input one line at a time.

- Add local OCR-to-clipboard via Ctrl+Alt+W or the screenshot settings button. The shortcut can be changed or cleared. Download the OCR engine and language pack first.
- Detect repeating offline output and bound generation by input length. Ask users to split oversized input instead of silently truncating it.
- Reduce data copying during offline decoding.
- Keep the popup open when explicitly switching providers while translation is pending. Choosing an online provider sends the current text to that provider.
