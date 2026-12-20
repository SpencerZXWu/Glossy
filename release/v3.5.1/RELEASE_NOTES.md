# 3.5.1 钇 Yttrium

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

- 生词本新增“导出…”与“导入…”，使用系统文件窗口选择位置。
- 导出 JSON 完整保留原文、译文、音标、释义、例句及收藏时间，与当前搜索及隐藏译文开关无关。
- 导入合并去重，相同原文和目标语言保留已有条目，不覆盖原译文。兼容 Glossy 导出文件和旧版 vocabulary.json 数组。
- 显示新增、已存在、因容量不足未导入的数量。沿用 2000 条生词本容量，单文件上限 32 MB。
- 导入先校验和保存文件，再更新内存中的收藏。保存采用临时文件与整体替换，避免失败时截断原文件。
- 导入导出均在本地完成，不调用翻译服务。
- 安装包未签名。系统文件对话框尚未手动实测。

<a id="en"></a>

## English

- Export and import the wordbook through system file dialogs.
- JSON backups preserve source text, translations, phonetics, definitions, examples and saved timestamps, regardless of the current search or self-test setting.
- Import merges entries without replacing existing source-text and target-language pairs. Glossy backups and legacy vocabulary.json arrays are supported.
- Report added entries, duplicates and entries skipped because the wordbook is full. The existing 2,000-entry capacity remains, with a 32 MB limit per file.
- Validate and save imports before updating in-memory entries. Temporary files and whole-file replacement protect existing data when writing fails.
- Files stay on your device. No translation requests are made during import or export.
- Installers are unsigned. System file dialogs have not been manually tested.
