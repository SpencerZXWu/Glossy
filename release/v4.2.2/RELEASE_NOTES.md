[中文](#zh-cn) · [English](#en)

<a id="zh-cn"></a>

# 4.2.2 锆 Zirconium

基于正式版 4.2.1 的 issue 修正版。

- **#3 截图静止画面**：先捕获鼠标所在显示器，在静态截图解码完成后显示框选层，并从同一张截图裁切。去掉主动抢焦点，补上取消、超时和过期回调处理。独占全屏、受保护画面仍需实际环境验证。
- **#2 本机调用接口**：在「常规与划词」手动开启，桌面工具可携带访问令牌向 `http://127.0.0.1:60828/translate` 提交文字，在 Glossy 弹窗查看译文。仅支持离线翻译或已启用的自备 AI 服务，不使用公共云端额度、不自动切换备用服务、不查在线词典，也不通过 HTTP 返回译文。
- 接口默认关闭，限制为本机认证请求，每次最多 1800 字符、每秒一次、同一时间一个翻译任务。令牌由 Windows 当前用户加密保存，不随普通设置导出。

本版本不包含 5 系列术语库、会员、激活或付费功能草稿。服务器及云函数无需修改。

使用说明：[本机调用接口](https://github.com/SpencerZXWu/Glossy/blob/main/docs/LOCAL-API.md)。升级前请从托盘退出 Glossy。

<a id="en"></a>

# 4.2.2 Zirconium / 锆

An issue-focused patch based on the public 4.2.1 release.

- **#3 Frozen screenshot picker**: capture the current monitor first, decode the static image before showing the picker, and crop from the same image. Avoid actively taking foreground focus; handle cancellation, timeout and stale callbacks. Exclusive fullscreen and protected content still require testing in the target application.
- **#2 Local integration**: opt in under General, then send authenticated desktop requests to `http://127.0.0.1:60828/translate`. Results appear in Glossy, never in the HTTP response. Supports Offline and enabled personal AI APIs only, without public cloud credits, automatic fallback or dictionary enrichment.
- The interface is off by default, loopback-only and token-authenticated, with a limit of 1800 characters per request, one request per second and one translation in flight. Windows protects the token for the current user; regular settings exports do not include it.

No 5.x terminology, membership, activation or paid-feature drafts are included. No server or cloud-function changes are needed. Exit Glossy from the system tray before upgrading.
