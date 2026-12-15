[English](#en) · [中文](#zh-cn)

<a id="en"></a>

## English

### Fixed

- Fixed a missing shortcut script that prevented the popup from showing translations from any provider.
- Windows now retries the selection listener and renews silent mouse hooks. Window hit tests run outside the hook callback.
- Shortcut recording rejects duplicate bindings. Composing text and holding a key no longer submit repeated translations.
- Older quota responses cannot overwrite a newer reading.

### Changed

- Local OCR is unlimited. The separately deployed Node relay requires shared counters in production and disables legacy cloud OCR by default. See [deployment notes](https://github.com/SpencerZXWu/Glossy/blob/v2.4.1/server/OPERATIONS.md).

<a id="zh-cn"></a>

## 中文

### 修复

- 补齐弹窗缺失的快捷键脚本，修复各翻译渠道返回结果后弹窗报错的问题。
- Windows 划词监听增加自动重试，鼠标钩子长时间无响应时自动重新注册。窗口命中检查移到独立线程。
- 拒绝重复快捷键，避免输入法组词和长按按键时重复提交。
- 修复较早发出的用量查询覆盖最新结果的问题。

### 服务端变化

- 本地截图识别不限次数。新版服务端需单独部署，默认关闭旧版云 OCR 接口。生产环境要求共享计数，Redis 不可用时暂停付费请求。默认每日翻译字符上限为每安装 10,000、每 IP 15,000、全站 15,000。实际额度以线上配置为准。

本地构建未签名。安装或解压前可用 SHA256SUMS.txt 校验文件。

---

These local builds are unsigned. See [PRIVACY.md](https://github.com/SpencerZXWu/Glossy/blob/main/PRIVACY.md).
