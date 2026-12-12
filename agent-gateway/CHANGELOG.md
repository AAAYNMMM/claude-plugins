# 更新日志

## 0.2.1

### 修复

- **长上下文（1M）不生效**：Claude 桌面端不认裸的上下文数字，而是按模型声明能力。现在会把上游返回的 `contextWindow` 一路带到路由，并在 `inferenceModels` 的每个条目上写入 `supports1m`（上下文 > 200K 即为 true），配合 `modelPrefer1mContext: true` 让桌面端真正分配长上下文。
  - 依据 `app.asar` 的 `l1o()`：`prefer1mAll && e.supports1m ? { ...e, prefer1m: true } : e`。只写数字不会生效。
- **设置页反复提示「忽略无法识别的设置」**：`contextWindowByModel` 是更新版本才有的字段，当前桌面端会把它当未知设置忽略并提示。不再写入该字段，消除提示。

### 变更

- `RouteConfig` 与 `ModuleModelInfo` 增加 `contextWindow` / `maxTokens`，供能力标记使用。

## 0.2.0

### 新增

- **「Gateway」独立配置条目**：网关不再改写用户当前正在使用的 Claude 桌面端配置，而是在配置列表中新增一个名为 `Gateway` 的独立条目。切到它即启用网关，切回原配置即停用，用户配置从头到尾不被触碰。
- **配置切换即开关**：新增 `watch` 守护模式，常驻监听 Claude 配置库。选中 `Gateway` 时自动拉起网关，切离时自动停用，约 2 秒内生效。`watch-detach` 供 SessionStart 钩子拉起守护后立即返回，不阻塞会话启动。
- **Fable 模型槽位池**：模型别名由 `claude-sonnet-*` 改为 `claude-fable-*`（`claude-fable-5` / `5-1` / `5-2` 及顺位分配的版本号槽位）。Fable 是桌面端真实支持的独立模型族，走独立配额通道，避开 Sonnet 系列的限流与拦截。

### 修复

- **渠道校验（400 / 11128）**：Claude 桌面端 2.1.341（`cc_entrypoint=claude-desktop-3p`）在 system 提示中新增了 task-list 段落，上游按任意位置的精确子串匹配将其判为非官方客户端。`CHANNEL_GATE_PHRASES` 新增两条改写（完整句尾与截断两种形态），前置中性头无法覆盖中段命中，源头改写是唯一有效手段。
- **停用后无法再启用**：`off` 不再把插件状态置为禁用——此前禁用后切到 `Gateway` 也起不来。新的判定是「插件禁用且配置未选中 Gateway」才退出。

### 变更

- WorkBuddy 桥接模块同步至 `dsh-connect-workbuddy` 5.38.13（新增 `credit-timing` / `host-environment` / `private-data` 三个依赖文件，`native/turing-sdk` 无变化）。
