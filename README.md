<p align="center">
  <img src="assets/icon.png" width="100" height="100" alt="Glossy">
</p>

# Glossy

[![CI](https://github.com/SpencerZXWu/Glossy/actions/workflows/ci.yml/badge.svg)](https://github.com/SpencerZXWu/Glossy/actions/workflows/ci.yml)
![Total Downloads](https://img.shields.io/github/downloads/SpencerZXWu/Glossy/total)

[官网与使用指南](https://spencerzxwu.github.io/Glossy/) · [下载](#download_cn) · [Download](#download_en)

[English](#en) · [反馈问题](https://github.com/SpencerZXWu/Glossy/issues) · [爱发电](https://afdian.com/a/Glossy)

<a id="zh-cn"></a>

Glossy 是一款免费开源的 Windows 翻译工具。选中文字，点击选区下方的图标，即可在原文旁查看翻译结果。选不中的文字可以先用本地 OCR 提取。

[![观看 Glossy 使用演示](assets/glossy-demo.png)](https://spencerzxwu.github.io/Glossy/glossy-demo.mp4)

[▶ 观看 30 秒使用演示](https://spencerzxwu.github.io/Glossy/glossy-demo.mp4)

> **使用离线翻译的用户请升级到 3.1.1 或更高版本。** 旧版可能在本地翻译后联网查词，或在本地模型失败时回退到在线翻译。

## 免费核心功能

| 功能 | 怎么用 | 数据去向 |
| --- | --- | --- |
| 本地 OCR | 在「离线资源」下载识别引擎和语言包，按 Ctrl + Alt + Q 框选屏幕区域 | 截图只在本机识别。继续翻译时，文字按所选服务处理 |
| 在线翻译 | 在「翻译服务」选择百度、有道、DeepSeek 或彩云小译。可划词，也可在「文本翻译」输入文字后按 Enter | 原文发往在线服务。公共服务有使用额度，彩云小译的翻译方向需包含中文 |
| 离线翻译 | 在「离线资源」下载英译中或中译英模型，再选择「离线 — 本机翻译」 | 原文仅交给本机模型，不查在线词典。模型缺失或翻译失败时直接提示错误，不自动联网 |

离线包只需在首次下载时联网。**下载模型后还需切换翻译服务**。切回在线服务不会自动提交上一次的离线原文。可在「历史记录」管理本机保存的记录。详见[隐私说明](./PRIVACY.md#zh-cn)。

## Glossy Pro 可选扩展

先安装 5.5.0 或更高版本，确认侧栏有「Glossy Pro」。[在爱发电购买永久扩展包](https://afdian.com/item/c739b0a8035411f288c152540083324c) · [安装与激活指南](./docs/PRO.md) · [换机与充值](https://spencerzxwu.github.io/Glossy/pro.html#credits)

Pro 提供专业术语库、应用专属配置、多服务对比、大模型翻译和文档翻译。本地扩展功能永久使用。首次激活赠送 10 万字符文本和 5 万字符文档额度，两台设备共享，每日上限分别为 1 万和 2 万字符。总额度不会按月恢复。普通赞助不发放扩展包或激活码。

<a id="download_cn"></a>

## 安装

适用于 Windows 11 x64，需要 WebView2。请从 [GitHub Releases](https://github.com/SpencerZXWu/Glossy/releases/latest) 获取正式版本。

| 下载 | 适用场景 |
| --- | --- |
| [EXE 安装包](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/Glossy_5.5.1_x64-setup.exe) | 推荐个人用户，按向导安装 |
| [MSI 安装包](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/Glossy_5.5.1_x64_en-US.msi) | 安装脚本或批量部署 |
| [便携版 ZIP](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/Glossy_5.5.1_x64_portable.zip) | 完整解压后运行 glossy.exe，保留同目录的 WebView2Loader.dll |

当前安装包未签名，Windows 可能提示未知发布者。请核对[校验文件](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/SHA256SUMS.txt)。升级前从系统托盘退出 Glossy。

## 使用方法

5.5.0 改进了浅色文字和深色面板的识别。关闭鼠标划词后，仍可使用快捷键或托盘菜单。可选的[本机调用接口](./docs/LOCAL-API.md)默认关闭。

- **划词**。双击单词或拖动选中文字，点击 Glossy 图标。默认忽略不足两个字符的选区。取消拖动和双击两项后，划词翻译自动关闭，快捷键仍可使用。重新打开总开关会同时勾选两项。
- **截图**。按 Ctrl + Alt + Q 框选文字。默认可先校对，再按 Enter 或自定义确认键翻译。开启「截图识别后直接翻译」后，在线服务将直接收到识别文字。只想复制文字时，按 Ctrl + Alt + W 框选。
- **输入**。在「文本翻译」中按 Enter 翻译，Shift + Enter 换行。Ctrl + Alt + C 翻译选区，未选中时翻译剪贴板。
- **片段收集**。从不同页面复制文字，在「片段收集」主动追加、编辑、排序并预览，准备好后点击「翻译全部」。支持本地整理和最近 20 次撤销，片段退出后清空，单次翻译上限 1800 字符。详见[收集指南](https://spencerzxwu.github.io/Glossy/guide.html#collection)。
- **限时复制收集**。在「片段收集」主动开启 1、5 或 15 分钟会话，支持暂停、继续和到期结束。收集到的文字只追加到本地列表，不自动翻译。详见[复制收集指南](https://spencerzxwu.github.io/Glossy/guide.html#copy-session)。
- **自己的 API 密钥**。在「翻译服务」展开对应服务商，填写并启用配置。支持 DeepL、微软、彩云、百度及多家兼容 AI 接口。关闭后保留凭据，从可选服务和备用队列移除。[配置指南](https://spencerzxwu.github.io/Glossy/guide.html#api)。
- **阅读窗口**。点击译文底部的阅读按钮，在独立窗口查看原文、译文和对照。底部箭头浏览本机历史，切换不重新翻译。详见[阅读指南](https://spencerzxwu.github.io/Glossy/guide.html#reading-window)。
- **设置**。关闭窗口后，Glossy 在系统托盘运行。按 Ctrl + Alt + G 打开设置，可在「快捷键」中修改组合键。

[常见问题](https://spencerzxwu.github.io/Glossy/#faq) · [更新记录](./CHANGELOG.md) · [开发与构建](./docs/DEVELOPMENT.md#开发)

<a id="en"></a>

## English

[Glossy Pro](https://afdian.com/item/c739b0a8035411f288c152540083324c) is an optional extension for Glossy 5.5.0 or later. Local features are permanent. The included cloud allowances are granted once and shared across two devices. [Installation guide (Chinese)](./docs/PRO.md)

Glossy is a free, open-source translation tool for Windows 11 x64. Select text and click the Glossy icon to see the translation next to the original.

[▶ Watch the 30-second demo](https://spencerzxwu.github.io/Glossy/glossy-demo.mp4)

> **Update to 3.1.1 or later before using offline translation.** Earlier versions could query online dictionaries or retry online when the local model failed.

| Mode | Getting started |
| --- | --- |
| Local OCR | Download the recognition engine and languages in Resources. Press Ctrl + Alt + Q to select a screen region. Images stay on the computer. Press Enter to translate after review. Optional automatic translation sends recognized text directly to the selected service. Use Ctrl + Alt + W to copy only. |
| Online translation | Select Baidu, Youdao, DeepSeek or Caiyun Translate. Select text or type and press Enter. Online providers receive the text and public services have usage limits. |
| Offline translation | Download the English-to-Chinese or Chinese-to-English pack, then select Offline. Text stays on the device. No online dictionary or automatic online retry is used. |

<a id="download_en"></a>

### Download

[EXE installer](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/Glossy_5.5.1_x64-setup.exe) · [MSI installer](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/Glossy_5.5.1_x64_en-US.msi) · [Portable ZIP](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/Glossy_5.5.1_x64_portable.zip) · [SHA-256 checksums](https://github.com/SpencerZXWu/Glossy/releases/download/v5.5.1/SHA256SUMS.txt)

WebView2 is required. Exit Glossy from the tray before upgrading. For the portable version, extract the entire ZIP and keep WebView2Loader.dll next to glossy.exe. Press Ctrl + Alt + G to open Settings or Ctrl + Alt + C to translate the selection or clipboard.

Collect passages from different pages in the new workspace, reorder and organize them locally, then choose Translate all. Collection stays in memory until exit, with up to 20 undo steps and the existing 1,800-character translation limit.

[Development and build instructions](./docs/DEVELOPMENT.md#development) · [Privacy](./PRIVACY.md#en) · [Support Glossy](https://afdian.com/a/Glossy)

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org). That is what is meant to sit behind the Windows
installers of the [releases page](https://github.com/SpencerZXWu/Glossy/releases), so that
Windows shows a publisher instead of *unknown publisher*. Releases published before that
arrangement was in place are unsigned; with a certificate of one's own,
`scripts/release.ps1 -Sign` signs a local build, as [release/README.md](./release/README.md)
describes.

Roles: [@SpencerZXWu](https://github.com/SpencerZXWu) owns this repository and is its only
author, reviewer and approver — every commit and every release is reviewed and approved by
that maintainer, whose GitHub account requires multi-factor authentication. Only artifacts
built from a commit in this repository are ever signed.

What the app sends where is described in [PRIVACY.md](./PRIVACY.md).

## License

[MIT](./LICENSE) © 2026 Spencer Wu
