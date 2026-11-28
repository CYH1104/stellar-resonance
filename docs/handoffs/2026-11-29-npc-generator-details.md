# NPC 生成器：参考选项与详细人设（2026-11-29）

## 当前交付状态

本轮实现、生产构建及本地验收完成，**尚未发布到 9000**。本轮没有连接服务器，没有修改 8807。上一轮 NPC 生成器的发布证据见 [基础功能交接](2026-11-29-npc-generator.md)，其中 release、PID 和资源哈希属于历史记录，不能用作本轮当前基线。

- 工作树：`C:\Users\chan\.codex\worktrees\terminal-audit-fixes\stellar-resonance`，分支 `codex/mobile-ui-sync-20261128`。
- 开工及提交前远程 main 均核对为 `d7eefb9a9181c7772bd4508c5254262dcffe6a2b`，与本地起点一致；本轮提交 SHA 以 Git 为准。
- 仍遵守仅向 9000 测试实例发布的范围；禁止运行默认双实例更新。涉及服务端，需完整隔离构建与部署。
- agent-hub 的 `D:/QQ/QQ文件/agent-hub/hub.mjs` 不存在，开工状态/读取失败，工具接力未完成；本文件记录完成内容、验证与后续事项。原交接记录用户已确认朋友停止并授权接续。

## 用户需求与入口

大小姐要求 NPC 生成器增加 user 人设下拉选择、是否参考世界书和是否参考预设；采用用户文档 `G:\Users\chan\Downloads\写卡可挑选使用.docx` 的人物塑造要求，生成详细完整的表单内容，并将没有专用字段的背景故事等扩展信息写入「其他」。

进入 **人设 → NPC 生成器 → AI 帮我写 NPC**：

1. 「参考 user 人设」包括“不参考”以及人设库已有档案、未隐藏且去重后的存档人设。同名档案分别保留，显示身份和序号；仅发送所选档案。
2. 「参考世界书」默认开启，使用内置世界观与当前绑定世界书中已启用的非空条目；关闭时不注入内置世界观和这些条目。这里提供编写角色所需的整份参考，不执行对话中的关键词触发扫描。
3. 「参考预设」默认关闭；开启时使用当前预设集合的有效启用条目，遵守停用分组和 marker 的现有筛选规则。只作为写作资料，不能改写 NPC 的 JSON 输出协议。
4. 描述角色后生成，原有手填字段、备注和信息素保留，补齐空白；结果需用户检查并点击「保存到 NPC 世界书」。参考选项随草稿自动保存、刷新恢复。已删除的参考档案会要求重选，不悄悄切换到另一人设。

## 人设生成与校验

- NPC 使用独立提示词，移除旧玩家人设提示词的 700 字符简写约束；玩家原流程保持原有行为。
- 目标约 4500—7000 中文字，最终 JSON 序列化上限仍为 16000 字符。该目标指导模型写作，不保证每次实际达到相同字数。
- 检查所有表单字段与信息素；其他必须包含基本信息（年龄、身高）、分年龄成长经历及现状、家庭背景、社交关系、社会地位、四种衣着、生活习惯、工作行为、情绪表现、人生目标、缺点弱点、喜好厌恶、三类技能、关系发展与边界，并检查各子项。
- 精神体姓名、外貌、性格、能力分别填写；配对偏好可明确选择“未指定”。不适用项说明原因，尚未经历的人生阶段明确标注，不把未来写成已发生事实。
- 用户 Word 文档的非空段落已提取至 `server/npc-writing-guide.mjs`，包括好感/信任/真心区分、渐进关系、尊重与边界、具体行为及避免套路描写。参考 user 不等于复制玩家，也不自动建立恋人关系。
- `mergeNpcPersonaDraft` 补充其他的缺失章节和子项，保留已填内容，重复生成不重复追加完整章节。原始人设文本如果存在继续保留。
- 缺项或超限会拒绝回填并保留原草稿，表单内持续显示具体问题。全局 HTTP 提示也保留 NPC 缺项明细，不将本地 NPC 校验错误误判成上游提供商代码。
- 单次生成沿用现有人设 API；不自动追加付费修复调用。参考资料上限为 JSON 序列化后 180000 字符，超限明确提示。

## 文件与数据

主要入口：`src/components/NpcGenerator.vue`、`PersonaLibrary.vue`、`PersonaFields.vue`；参考选择、合并及完整性规则在 `src/domain/npcGeneration.ts`；服务端提示词及结果校验在 `server/npc-persona.mjs`，经 `server/ai.mjs`、`server/app.mjs` 的 `/api/persona` 接入。

草稿仍使用 `editorDrafts['npc-generator']`、version=1，新增可选 `references:{userPersonaId,worldbooks,preset}`。旧草稿无字段时按默认选择读取；未知字段或类型写入前拒绝。完整本地下载、云端上传、导入、云端拉取覆盖、覆盖前恢复副本均包含它。追加导入时 `session/<id>` 参考随存档 ID 重绑；来源缺失则清除选择。普通人设档案使用自身稳定 ID。

NPC 正式资料仍保存于世界书 `extra.extensions.academy_npc`（version=1），无新数据库或独立 localStorage。未升级旧客户端会拒绝带新 references 字段的草稿，不能宣称旧客户端支持新备份，也不能删字段强行导入。详见 [备份兼容](../BACKUP_COMPATIBILITY.md)。

## 验证结果

- 最终全量前端：204 个测试文件、1306 项通过。针对本次功能、HTTP 错误、NPC 和备份的最终定向回归 60 项通过。
- Windows 全量服务端：584 项，579 通过、5 跳过、0 失败。未执行 Linux 服务端回归。
- `npm run build`（含 Vue/TypeScript 检查）通过；存在已有的 500 kB chunk 体积提示。
- 真实生产构建的隔离 Edge 浏览器验收：同名 user 逐个选择、仅发送选中人设、两组反向参考开关、全部表单回填、手填值保留、世界书保存、刷新恢复、重复生成不重复追加、缺项错误可见且不额外重试均通过。
- 320、390、1440 三种宽度无 NPC 容器横向溢出；截图检查并修正勾选项排列。浏览器 pageerror 为空。
- 所有模型调用均为合成 mock，没有调用真实付费模型，尚未验收真实模型的文笔和长篇生成稳定性。

本机日志：`G:\workspace\npc-details-vitest-complete.log`、`npc-details-server-final.log`、`npc-details-targeted-final.log`、`npc-details-build-final.log`。浏览器脚本、报告和截图：`.integration/npc-details-20261129/`（忽略，不提交，使用合成资料）。

本机依赖链接产生重复 Vue 实例；默认全量测试先遇到内存耗尽，限并发后一个导航 SSR 测试仍失败。最终使用隔离配置 `.integration/npc-details-20261129/vitest.config.mjs`（maxWorkers=2、去重 Vue、内联 @lucide/vue、独立缓存）全部通过，未修改生产依赖或项目测试配置。复验命令：

```text
node node_modules/vitest/vitest.mjs run --config .integration/npc-details-20261129/vitest.config.mjs
node --test --test-concurrency=2 tests/*.test.mjs
npm run build
node .integration/npc-details-20261129/browser.mjs
```

## 发布阻塞与下一步

自动审批拒绝了旧 SSH 辅助脚本的服务器基线检查：该脚本从历史 Codex 会话日志提取 SSH 私钥，当前授权不足。已经向用户明确说明；不能改换脚本或工具绕过。**需要用户知情明确授权凭据恢复与服务器连接后，才能继续服务器操作。**本轮未获取当前服务端 release、PID 或资源基线。

授权后执行：重新核对远程 main、9000/8807 健康与完整资源基线；保护服务器协作者未提交工作，在独立目录完整构建并验证服务端；仅发布并重启 9000；验证健康、NPC 操作及公开资源，同时确认 8807 进程、入口和资源未变。不得在协作者原目录 pull/reset 或执行默认双实例部署。按已有隔离发布机制保留旧 release 以便回退，仅回退 9000，不回滚用户数据库。
