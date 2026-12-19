# 3.3.2 钇 Yttrium

- 重启按钮与划词开关统一使用透明胶囊样式，文本翻译页服务选择栏高度调整为 32px，文字水平和垂直居中。

- 备用服务排序按用户排列保存，离线翻译可加入队列。主动选择离线翻译时不自动调用在线服务。
- 单位和货币详情支持展开、收起，列出全部支持的单位及识别别名。
- 点击刷新获取供应商最新可用汇率，按 1 人民币显示支持货币的兑换值及来源、数据日期和获取时间。不是实时成交行情，不在后台轮询。
- 「划词已开启」左侧增加整个应用的重启按钮，重启前保存设置。
- 移除文本选区接口误判引起的划词拦截，按实际复制结果判断，文件拖放、纯图片和没有新复制内容时不显示图标。


## English

- Match the restart button to the selection toggle pill. Keep the translation service selector at 32px with centered text.

- Preserve user fallback order and allow offline fallback. Explicit offline mode stays local.
- Add collapsible lists of every supported unit and alias, and manually refreshed reference exchange rates per CNY with provenance and timestamps.
- Add an app restart button that saves settings first.
- Use copied clipboard text rather than rejecting selections based on UI Automation false negatives. Keep file-drop rejection and skip copies without text or fresh clipboard data.
