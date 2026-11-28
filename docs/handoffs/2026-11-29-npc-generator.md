# 2026-11-29 交接：8807 手机 UI 同步与 9000 NPC 生成器

## 交付状态与接手边界

用户要求的两步工作均已完成：先把实际 9000 的手机 UI 同步到 8807，再仅在 9000 增加 NPC 生成器及终端添加 NPC 好友能力。8807 没有加入 NPC 生成器、狼人杀或好友代邀请功能。本次补写交接只修改文档，不重新部署。

接手先读本文件，再读 [稳定 UI 交接](2026-11-28-stable-mobile-ui.md)、[备份兼容约定](../BACKUP_COMPATIBILITY.md) 和 [协作流程](../SHARED_WORKFLOW.md)。旧文档中的“双端共同更新”和旧 release 均为历史记录；不得直接运行默认双实例更新脚本。

- 用户称呼：大小姐；助手：Vesper。当前任务没有使用子代理。
- 仓库：`CYH1104/stellar-resonance`，交付分支为远程 `main`。
- 当前工作树：`C:\Users\chan\.codex\worktrees\terminal-audit-fixes\stellar-resonance`；本地分支 `codex/mobile-ui-sync-20261128`。
- 本次整理前已用 `git ls-remote origin refs/heads/main` 核对：远程 main 与本地 HEAD 同为 `6beff914d90e667c44c3d07fbf74d291ec5b0a8a`，工作区干净。这是文档整理前基线，后续文档提交应以 Git 为准。
- `D:/QQ/QQ文件/agent-hub/hub.mjs` 不存在，开工 status/read 命令均失败，无法确认 hub 持棒人或写回工具接力；本文件为当前人工交接记录，不能声称 hub 已交接成功。用户此前明确朋友已停止并授权接续。
- 仓库当前缺少 `docs/HANDOFF_TEMPLATE.md`，沿用现有交接结构，补齐完成内容、验证、后续工作与发布/回退说明。
- 独立酒馆插件属于另外的仓库与任务；本轮未处理其后续推送状态，也未把插件放回星际项目。

## 版本与发布证据

以下运行状态来自部署后的核验收据，公网核验时间为 **2026-11-29 01:48:14（Asia/Shanghai）**。本次写文档重读了收据，没有再次登录服务器。PID、实例身份及资源哈希仅代表该次核验，接手部署前必须重新读取两端 `/api/health` 和资源基线。

| 项目 | 9000 测试版 | 8807 稳定版 |
| --- | --- | --- |
| 本轮结果 | NPC 生成器及终端好友已发布 | 手机 UI 已热更新；NPC 发布期间保持不变 |
| release | `1ee7a80923905ab8` | `3186c22b4b14d340` |
| PID | `2359868` | `2239222` |
| instance | `36e38fb6841dd178898b5db1c2e5c08c` | `b734858b9bafebcef004a88aa804676e` |
| 代码来源 | `f28b5cbbaa263dcc6f1a9135d6f82e0e9f2f2df0` | 原稳定快照加 `0784b75c4c4589a85c95877ba620496fdc63e1fc` 的 UI 热更新 |
| 公网 JS/CSS 核验 | 全部 43 个 | 累计全部 100 个 |
| 进程变化 | 重启测试服务 `stellar-resonance-test` | UI 热更新未重启；NPC 发布也未重启 |

稳定 UI 分支为 `codex/stable-mobile-ui-20261128`。它是当时的稳定构建来源，不代表应把整个分支或最新 main 再部署到 8807。前端热更新不改变 release ID，因此仅看 8807 release 无法判断 UI 是否已经更新。

关键提交：

- `04aca4d48d80e626bd3682bff44cbba55da94e12`：将测试版手机 UI 整合到 main。
- `b2bba2a73711583618db1995944a9fbda59281a2`：NPC 生成器、世界书、终端好友和备份支持。
- `f28b5cbbaa263dcc6f1a9135d6f82e0e9f2f2df0`：改名后自动终端请求使用最新 NPC 资料；这是 9000 已部署源码。
- `6beff914d90e667c44c3d07fbf74d291ec5b0a8a`：补记发布成功的文档提交。GitHub main 比运行源码多文档提交，不表示线上遗漏功能。

入口与模板指纹：

```text
9000 index SHA256
5f5ae8076a01d48e3c161d21468e37c9c56e660e8c7d829aa2c6a944b2d92ac2
9000 构建后 terminal 模板 SHA256
64b96d63cb33dd829ee6ee387133bb084675e2d60f79193aa9c235fa2aac5ee6
8807 index SHA256
d69019f8baf0be78af32bd87a44e34fb57746f0959d7a17f59995d2288d90051
```

## 用户使用路径与行为

1. 在 **人设 → NPC 生成器** 打开与人设一致的表单，手动填写，或在 **AI 帮我写 NPC** 中描述角色。
2. AI 沿用人设 API，只补空白字段；用户手填的姓名、性格等内容保留。生成结果先放回表单供检查，不额外自动发起修复调用。
3. 点击 **保存到 NPC 世界书**，创建或更新本机世界书中的角色；没有 NPC 世界书时自动创建，并绑定当前存档及新存档默认世界书。
4. 在终端 **添加好友 → 姓名／关系添加** 中选择本地 NPC 或按姓名搜索。好友申请沿用所选终端 API，NPC 可以接受或拒绝，接受后进入现有私聊流程。
5. 可从 NPC 列表选中已有角色继续编辑，或创建另一个角色。相同名字不自动覆盖；改名仍保留角色 ID、好友关系和好感。

草稿自动保存不等于已写入世界书，正式添加/更新 NPC 需点击保存按钮。保存失败会显示错误；好友流程持久化失败时不会发送模型请求，并恢复之前状态。

## 实现入口

| 文件 | 职责 |
| --- | --- |
| `src/components/NpcGenerator.vue` | NPC 列表、共用表单、AI 补空白、草稿与正式保存 |
| `src/components/PersonaLibrary.vue`、`PersonaFields.vue` | 人设页入口及可复用字段 |
| `src/domain/npcProfile.ts`、`npcWorldbooks.ts` | 版本校验、稳定 ID、世界书存取、终端角色投影与参与者资料筛选 |
| `src/components/PersonalTerminal.vue`、`src/app/usePersonalTerminal.ts` | 本地 NPC 展示、姓名搜索、好友请求、私聊 |
| `src/app/useWorkspace.ts`、`usePartyGames.ts` | NPC 名称更新与自动终端/聚会调用上下文 |
| `server/local-npc-context.mjs`、`terminal-character-context.mjs` | 服务端校验及目标角色参考资料 |
| `server/personal-terminal.mjs`、`party-game.mjs` | 请求接入及专用游戏 schema 兼容 |
| `src/domain/worldbooks.ts`、`backupArchive.ts` | 世界书清洗及完整备份兼容 |
| `tests/npc-generator.test.ts`、`npc-context.test.mjs`、`backup-archive.test.ts` | 新功能、上下文边界与备份回归 |

部分既有文件由 CRLF 统一为 LF，原始 diff 行数较多；审查时可辅助使用 `git diff --ignore-space-at-eol`，仍需核对真实逻辑改动。

## 数据、备份与模型上下文

复用现有存储，没有新增 IndexedDB 数据库或 localStorage 配置：

```text
世界书条目 extra 中的 JSON：
extensions.academy_npc = { version: 1, id: "npc-UUID", persona: {...} }

现有编辑器草稿：
editorDrafts["npc-generator"] = JSON.stringify({ version: 1, id, wish, persona })
```

- 完整本地下载、云端上传/拉取、追加导入、覆盖与覆盖前恢复副本包含 NPC 世界书、草稿、联系人及终端好友记录。
- 追加导入重绑世界书/存档关联，保留 NPC 自身稳定 ID。未知版本、冲突 NPC 身份在写入前拒绝；重复记录优先选启用条目。
- 完整采集显式包含空 `editorDrafts: {}`，恢复到无草稿状态时清除后来创建的草稿；旧备份缺少该字段时仍保留本机资料。
- 云备份继续排除本地图片及 API/仓库密钥，保留图片 URL；运行日志、模型原始输出不进入备份。完整约定见 [BACKUP_COMPATIBILITY.md](../BACKUP_COMPATIBILITY.md)。
- 仅发送参与本次请求的 NPC 人设，服务端从常规上下文移除原始 `npcProfiles`，再把所需资料放入目标角色参考区；本地 NPC 不得覆盖服务端内置角色身份。
- 斗地主、日麻、十一点/十点半及大话骰的专用 schema 分别处理附带资料，避免严格校验把 NPC 元数据当非法字段。
- AI 描述限 2800 字，姓名限 80 字，人设 JSON 序列化长度限 16000。不能绕过校验写入更大资料。

## 已完成验证及边界

这些是功能交付时已完成的验证，本次文档整理核对日志与收据，没有重跑全部测试。

| 验证 | 结果及覆盖 |
| --- | --- |
| 前端定向测试 | 6 个文件、70 项通过，覆盖 NPC、人设、世界书、实际备份各入口、ID 重绑、恢复副本、写入失败与跨页面修改冲突 |
| 自动终端补充回归 | 4 个文件、34 项通过；与上一组有重叠，不累计为 104 项独立测试 |
| 服务端定向测试 | 14 项通过，覆盖接受/拒绝、资料隔离及内置角色保护 |
| 隔离 Linux 服务端全量回归 | 581/581 通过 |
| 构建 | 生产构建及 Vue/TypeScript 类型检查通过；仍有大于 500 kB 的 bundle 提示，不代表本轮做过新的性能优化 |
| 浏览器流程 | Edge/Playwright 4 步通过，AI 补空白保留手填、世界书/草稿保存、刷新恢复、所选终端 API 好友接受；无 pageerror |
| 视觉检查 | 390×844 手机模拟视口及 1440 宽桌面截图已检查 |
| 发布验收 | 9000 全部 43 个与 8807 全部 100 个 JS/CSS 哈希核验通过；8807 资源、模板、源码、进程、实例身份、current 指针和部署标记在 NPC 发布前后一致 |

浏览器模型响应使用合成数据，未消耗真实付费 API；未做 iOS/Android 真机测试。好友拒绝路径由服务端测试覆盖，不能把浏览器的接受流程说成真实 API 双路径验收。

本地证据在 `.integration/` 下，未作为交接附件上传 GitHub，换机器后可能不存在：

- `.integration/npc-generator-20261129/`：`deployment-status.json`、`receipt.json`、`after.json`、`baseline.json`、`public-verification.json`、`manifest.json`、`remote-progress.json`。
- 同目录日志：`final-vitest.log`、`final-auto-tests.log`、`final-server-tests.log`、`final-build.log`、`final-typecheck.log`；Linux 全量结果保存在 `remote-progress.json` 的日志字段中。
- 同目录浏览器证据：`browser.mjs`、`browser-report.json`、`npc-mobile.png`、`npc-desktop.png`、`npc-friend.png`。
- `.integration/ui-sync-20261128/`：`receipt.json`、`public-verification.json`、`deployment-status.json`；稳定 UI 的 38 项回归和多视口结果见其专门交接。

## 发布异常已处理，勿误判或重复发布

1. 首次归档因 Windows LF/CRLF 转换在写线上前被拦截。使用 `git -c core.autocrlf=false -c core.eol=lf archive` 重新归档，546 个运行源码条目逐一匹配 Git blob。
2. 候选与根目录锁文件仅两个内容相同的 lucide 块顺序不同；逐块及其余内容核对后复用 9000 当前固定依赖，依赖 ID 为 `0fe2f16cc0e920fe`，未采用朋友脏目录的 node_modules。
3. 首次 Linux 回归缺少 `.integration` 临时目录，创建后全量重跑 581 项通过。
4. 9000 切换成功后，初次末尾校验拿构建前 HTML 指纹比较。`sync-terminal.mjs` 在构建中重新嵌入 CSS/JS 并改变混合换行字节；从相同源码提交独立重建后，与线上模板指纹完全一致，再完成源码、资源和 8807 保护检查。

原收据中的 `deploy-exit: 1` 保留为审计信息。最终成功应综合 `deployment-status.json` 的 `deployed: true`、`after.json` 及 `public-verification.json`，不能只看早期退出码决定重跑。`.integration/npc-generator-20261129/ssh.cjs` 的 prepare/publish 模式含本轮固定路径，不要原样重复执行。

## 备份与回退位置

服务器项目根目录为 `/home/ubuntu/stellar-resonance`。本轮保持朋友尚未交付的服务器工作目录，发布前后已跟踪源码哈希一致；没有在共享根目录执行 pull、reset 或 merge。此项仅验证已跟踪源码，不宣称审计了所有未跟踪文件。

- 9000 上一版本：`4033f10ea0bb3612`，保留作回退目标。
- NPC 发布备份：`/home/ubuntu/.stellar-resonance-backups/npc-generator-20261129-HOVq4U`。
- NPC 隔离构建目录：`/home/ubuntu/.stellar-npc-generator-20261129-r4`。
- 8807 UI 备份：`/home/ubuntu/.stellar-resonance-backups/stable-mobile-ui-20261128-t44ymh5d`。

如需回退，先核实当前两个实例及上述备份仍存在，再按 `scripts/release-deploy.mjs` 的实例部署流程只切换 test/9000，核验账号启用、健康响应、目标 release、静态资源与 8807 前后基线。不要仅手写 current 指针便宣布成功，也不要把用户浏览器资料或私有账号数据一并回滚。8807 若需回退本轮 UI，应使用 UI 发布前备份恢复相应前端资源与模板；它的 release ID 未变，不能靠切换同一个 ID 撤销热更新。

不在交接文档中保存或复述 SSH 私钥、API 密钥、账号数据库、用户私有存档；认证沿用已授权的本机安全配置。

## 剩余工作与接手顺序

本轮用户要求的实现与发布没有剩余步骤。以下是已知边界或待实际使用反馈，不是已经完成的能力：

- 真实 provider 的生成人设质量、好友接受/拒绝表现及真机卡顿/发热仍需实际使用验证。
- 生成器生成的结构化 NPC 条目支持添加好友；任意手写“NPC 世界书”纯文本不会自动解析为好友。
- 直接在世界书编辑器修改正文/标题，不会自动更新 `academy_npc.persona`；编辑生成器 NPC 应回到 NPC 生成器保存，防止显示文字与结构资料不一致。
- 狼人杀及游戏招募未在本轮新增完整 NPC 人设注入，只沿用既有安全角色投影；不能据此承诺所有小游戏都已验证完整人设表现。
- 本轮 UI 同步没有把测试版功能整体提升到 8807；未来是否同步 NPC 需大小姐另行明确。

接手时先对账远程 main 与本地/服务器未交付修改，并确认单写者；再读当前双端健康与资源信息。只做文档无需重启；若后续修改 `server/`，使用隔离构建和仅目标实例的完整发布流程。保留旧快照、发布前备份和验证收据，完成后更新本交接入口。
