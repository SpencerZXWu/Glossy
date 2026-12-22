# 4.2.0 锆 Zirconium

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

- “翻译全部”改为强调色主按钮，跟随配色，修正首次打开的状态文字语言。

- 片段收集新增限时复制收集，默认关闭，主动开启后收集其他应用中新复制的文字。
- 可选 1、5、15 分钟，支持暂停、继续和结束。暂停时计时继续，到期自动结束。
- 过滤 Glossy 自身写入、划词取词临时复制、文件、无文字图片及来源不确定的内容。
- 收集内容只追加到本地片段列表，不自动提交翻译。仍需检查合并预览后点击“翻译全部”。
- 收集状态在侧栏显示标记，暂停时显示空心标记。缓冲区满时停止，保留已接受内容。
- 会话和片段仅保留在内存，退出后清空，不会自动恢复。
- 原生跨应用收集及隐藏窗口行为尚未人工实测。250 毫秒轮询可能漏掉快速连续复制的中间内容。安装包未签名。

<a id="en"></a>

## English

- Translate all now uses the theme accent color. Initial session status labels follow the interface language.

- Add timed clipboard collection to the passage workspace, disabled by default and started explicitly.
- Choose 1, 5 or 15 minutes. Pause, resume or end the session. Pausing does not extend its deadline.
- Skip Glossy writes, temporary selection copies, file copies, images without text and uncertain clipboard sources.
- Append accepted text locally without automatic translation. Review the combined text and use Translate all to submit it.
- Show session state in the sidebar. Stop when the pending buffer is full, preserving accepted passages.
- Sessions and passages remain in memory until exit and do not restart automatically.
- Native cross-application collection and hidden-window behavior have not been manually tested. Polling every 250 ms may miss intermediate copies made rapidly. Installers are unsigned.
