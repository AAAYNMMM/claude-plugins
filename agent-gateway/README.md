# agent-gateway (Claude 多模型聚合翻译网关插件)

一个符合 Claude Code / Desktop 插件规范的本地多上游模型聚合翻译网关。

把 **WorkBuddy 模型** 接入 **Claude Code** 与 **Claude 桌面端**，以独立配置条目的形式出现在 Claude 的配置列表中，切换配置即切换代理。

## 安装

```bash
claude plugin install agent-gateway --marketplace AAAYNMMM/claude-plugins -y
```

## 架构特性

- **独立配置条目，不改写用户配置**：
  - **启用网关**：在 Claude 配置列表中新登记一个名为 `Gateway` 的条目，指向本机回环网关，并把 `appliedId` 切到它。用户原本的配置条目从头到尾不被修改——不需要备份，也不存在"还原"这一步。
  - **停用网关**：把 `appliedId` 切回用户原来的配置条目，`Gateway` 条目保留在列表中可随时切回。网关服务随即停止。
- **配置切换即开关**：
  - `watch` 守护模式常驻监听 Claude 配置库，选中 `Gateway` 时自动拉起网关，切离时自动停用，约 2 秒内生效。
  - 无需打开终端，也无需运行任何脚本——在 Claude 的设置里切换配置就是网关的开关。
- **模块化底座（Micro-kernel Modules）**：
  - `modules/workbuddy`：WorkBuddy 桥接模块，包含凭据刷新、OpenAI shim 以及**附属余额/积分查询**小模块。
  - `modules/antigravity`：反重力代理模块，提供 Gemini 3.8 Flash、Gemini 3.8 Pro 等核心模型的 Anthropic Messages API 实时转换与流式输出。
  - `modules/passthrough`：直连透传模块，原生转发至 DeepSeek 官方 Anthropic 兼容端点。
- **模型槽位**：注入的模型别名使用 `claude-fable-*` 槽位池（`claude-fable-5` / `5-1` / `5-2` 及顺位分配的版本号槽位），走桌面端 Fable 族的独立配额通道。
- **渠道校验归一化**：对已知的第三方 agent 指纹做源头改写，并对上游匹配的 system 段落（如 Claude 桌面端 2.1.341 的 task-list 段落）做同义替换，规避误判为非官方客户端的 400/11128。

## 命令行

```bash
node dist/server.js on            # 启用网关并切到 Gateway 条目
node dist/server.js off           # 切回原配置并停止网关
node dist/server.js watch         # 常驻守护：配置切换即开关
node dist/server.js watch-detach  # 拉起守护后立即返回（供 SessionStart 钩子）
node dist/server.js status        # 各模块运行状况与余额
node dist/server.js models        # 当前模型路由表
```

也可以双击仓库内的 `.bat`：`开启网关并接入Claude.bat`、`关闭网关并还原Claude.bat`、`查看网关与算力状态.bat`。
