# 4.1.0 锆 Zirconium

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

- 主窗口和翻译弹窗的译文底部新增阅读窗口入口。
- 独立窗口默认置顶，可取消置顶、移动及调整大小。
- 支持原文、译文、对照三种视图，复用当前结果，不重新请求翻译或词典。
- 底部右侧新增低强调的上一条、下一条箭头及位置提示，浏览本机历史时保持当前视图，边界禁用按钮，不重新翻译。
- 已有分段未完整覆盖当前原文和译文时显示全文，不强行按行配对。
- 打开另一条结果会更新同一个窗口。关闭时隐藏，退出应用后清空内存中的结果。
- 安装包未签名，原生置顶、关闭隐藏及多显示器行为尚未手动实测。

<a id="en"></a>

## English

- Open an independent reading window from the result footer in the main window or translation popup.
- The resizable window stays on top by default. You can turn this off or move the window.
- Switch between original, translation and comparison views using the existing result, without new translation or dictionary requests.
- Small arrows and a position indicator in the footer browse previous and next local history entries, preserving the selected view without new requests. Boundary buttons are disabled.
- Incomplete paragraph alignment falls back to full-text comparison.
- Opening another result updates the same window. Closing hides it; results remain in memory until the app exits.
- Installers are unsigned. Native pinning, close-to-hide and multiple-monitor behavior have not been manually tested.
