# 3.3.1 钇 Yttrium

- 新增云端翻译服务支持备用排序和故障切换。离线翻译继续只使用本机模型。备用服务仅在当前服务失败时依次调用，在线调用按各服务规则消耗额度。
- 强调色改为带名称的选择卡片，统一自定义颜色入口样式。
- 单位换算下方增加支持范围、示例、目标制式、汇率与离线限制说明。
- 分离测试与发布缓存，排除增量缓存和安装包。

本版本为设置修复，尚未加入翻译缓存功能。

## English

- Allow newly added cloud providers in the ordered fallback list. Offline translation remains local. Online fallbacks are called only after a failure and consume provider quota.
- Use named accent cards and a consistent custom colour control.
- Explain supported unit categories, examples, target systems, exchange rates and offline limitations below the conversion switch.
- Separate test and release caches and exclude incremental files and bundles.

Translation caching is not part of this settings fix.
