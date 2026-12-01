# 2026-12-01：终端气泡回复与表情面板

## 交付结果

大小姐批准按 QQ 参考图修复气泡回复、重做表情选择和管理。本轮代码提交为 `6cb53beb74a011821e936b23293d32ab1a392329`，已正常推送 GitHub main。只对 9000 做前端热更新，8807 未更新，两端均未重启。

- 右键消息气泡、触屏长按、Shift+F10 可打开回复菜单。菜单使用原生模态 dialog 的浏览器顶层，避免被学院页面遮住。
- 表情网格第一格为 `＋` 管理入口。正常选择面板没有删除按钮；管理面板使用紧凑的移除按钮，保留导入文本和保存失败后的重试。
- 宽图、竖图和 GIF 等比完整显示。长按、右键或 Shift+Enter 可看大图，长按释放不会误选或误发送。
- 面板底部为默认表情、收藏、GIF 分类，支持搜索；短屏和横屏下保留可点击的分类及发送区域。
- 本轮未新增持久化字段、存储键或备份格式，没有导入、覆盖或修改真实用户存档。

## 接手发布前必须核对

**GitHub main 与 9000 当前完整源码仍有既存差异。禁止仅依据 main 最新提交就整包替换 9000。**

发布前核实，9000 已含尚未同步 main 的 NPC 世界书逐条勾选、开场生成副 API／生成要求、API 流式输出设置等功能。直接用 main 的完整产物会使这些功能退回。因此本轮以实际运行快照为底，只替换下列六个界面文件，并用该完整前端构建新资源。其它线上源码、后端、原始模板、发布指针及部署标记均保持不变。既存差异没有被擅自加入本次 Git 提交。

1. `src/components/PersonalTerminal.vue`
2. `src/components/TerminalChatOverlay.vue`
3. `src/components/TerminalStickerPicker.vue`
4. `src/components/TerminalStickerTile.vue`
5. `src/styles/terminal-chat.css`
6. `src/styles/terminal-stickers.css`

构建前按字节核对其它源码，并确认线上原有 `PersonalTerminal.vue` 和 `terminal-chat.css` 与本次 Git 父提交相同。保留旧资源文件，防止已打开的页面加载旧分块时失败；新资源先安装，入口文件最后原子替换。

| 运行证据 | 9000 | 8807 |
| --- | --- | --- |
| 后端 release | `33e12bba9519444c` | `4b98be8d0b65efe4` |
| PID（更新前后相同） | `3376522` | `3264241` |
| 本次 UI 构建标识 | `ba8b6bf20476ee5f` | 无更新 |
| 公网 JS/CSS 与登录资源哈希核验 | 65 个 | 46 个 |

前端热更新不改变 `/api/health` 的 release 或 PID。判断本轮是否上线，应同时查 UI 收据、入口／资源哈希；不要将 release 未变化误认为没有更新。

本地工作目录：`G:/workspace/stellar-terminal-chat-20261201`。原工作树 `C:/Users/chan/.codex/worktrees/terminal-audit-fixes/stellar-resonance` 保持原样。

## 验证及限制

- Git main 版本：类型检查、生产构建通过；Linux 服务端 596/596、前端 1366/1366 通过。
- 实际发布组合：类型检查、生产构建、Linux 服务端 596/596 通过。
- 实际发布组合首次运行 main 的前端用例为 1364 通过、2 失败。两条失败均在 `tests/api-workspace.test.ts` 的开场生成场景：旧用例只准备主 API，而现有 9000 明确使用副 API。用未改动的线上源码作为对照，两条同样失败。
- 仅在隔离构建目录为上述两条用例添加并选择合成副 API，保留原有全部断言，之后 1366/1366 通过。这项测试配置调整未修改产品代码、仓库用例或在线数据。详细记录见 `fixture-adjustment.json` 和原始／调整后日志。
- 使用实际待发布前端源码，浏览器检查 320×568、320×740、390×844、844×390、900×900、1440×900 全部通过。覆盖真实鼠标右键、浏览器触屏事件、键盘、群聊／私聊引用、长按无误发、滑动取消、完整图片、分类搜索、200 张表情、保存失败回退与重试。
- 浏览器场景使用合成内存存档，未登录或改写用户存档；手机检查为 Chromium 触屏模拟，未做实体手机验收。
- 回归页面包含实际学院外壳的 `z-index:2147483600`。旧回复菜单虽然生成了 DOM，却被该外壳挡住；只在没有外壳的单独预览页测试会漏掉故障。
- Windows 服务端测试因发布目录重命名 `EPERM` 未全通过；最终发布判断使用隔离 Linux 全套结果。生产构建保留现有大分块提示。

浏览器运行方式及范围见 `tests/browser/terminal-chat/README.md`。

## 收据、备份与回退

以下为本次已观察到的路径，后续应再次核实；不要将历史 PID、指纹或快照当作现状。

- 本地完整收据：`G:/workspace/stellar-terminal-chat-20261201/.integration/final-receipts.json`
- 本地公网核验：`G:/workspace/stellar-terminal-chat-20261201/.integration/public-receipt.json`
- 本地浏览器核验：`G:/workspace/stellar-terminal-chat-20261201/.integration/terminal-chat-live/receipt.json`
- 服务器隔离构建：`/home/ubuntu/.stellar-chat-panel-20261201-r3`
- 热更新收据：`/home/ubuntu/stellar-resonance/server/.local/ui-deployments/test/ba8b6bf20476ee5f.json`
- 发布前备份：`/home/ubuntu/.stellar-resonance-backups/terminal-chat-panel-20261201-hot-032702-994522`

备份包含完整旧 dist、被覆盖的原有前端源码及源清单／测试日志。新增加的四个源码文件在旧快照中不存在。热更新脚本在失败时恢复被修改的文件并重新核对原基线；本轮发布成功，未执行回退。以后若需回退，先核对当前界面是否又被更新，再依据本次文件清单恢复，不能清空或覆盖其它人的新改动。

服务器根工作树本轮开始时已有多处未提交改动。发布前后按文件哈希和 Git 状态核验一致；未执行 pull/reset 或默认双实例更新脚本。临时 SSH 凭据每次连接结束均删除，未写入仓库。

本机仓库要求的 agent-hub 路径 `D:/QQ/QQ文件/agent-hub/hub.mjs` 不存在，状态读取与工具交接不可用。本文件记录完成内容、验证与后续发布注意事项，不代表 hub 已交接成功。
