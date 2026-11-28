# NPC 生成器（仅9000）

用户确认先完成8807界面同步，然后仅在9000增加NPC生成器。8807界面发布已完成，见稳定手机UI交接。本功能使用现有人设表单，手填或使用人设API补全空白，保存到本机NPC世界书；不存在时创建，自动绑定当前存档与新存档默认世界书。

## 实现

- 人设页增加NPC生成器标签，已有玩家人设保持独立。NPC草稿复用editor-drafts中的npc-generator条目，无新增数据库。
- NPC结构资料存放世界书extra.extensions.academy_npc，version=1，以独立npc UUID标识；同名角色不会覆盖，编辑已有角色更新原条目。
- 终端姓名搜索及本地NPC列表可以添加好友，沿用模型接受/拒绝和现有私聊流程。存储失败时不发模型请求。
- 终端和聚会只发送参与NPC资料；服务端在常规上下文中移除原始npcProfiles，只向目标角色参考区加入所需人设，拒绝冒充内置角色。
- 改名后终端和聚会采用新资料，保留关系、好感与稳定ID。重复导入的相同NPC优先使用启用条目；冲突资料拒绝导入。
- 完整备份现在显式保存空editorDrafts集合，避免恢复到空草稿状态时残留后来创建的草稿；旧文件缺少该字段时仍保留本机资料。

## 验证

- 70项前端测试通过：完整下载/上传/拉取/追加导入/ID重绑/覆盖恢复/写入失败/跨页面冲突、人设、世界书与配置提交。
- 14项服务端测试通过：NPC接受拒绝、参与者资料隔离、内置角色不可覆盖。
- 生产构建和类型检查；移动端与桌面浏览器验证手填、AI补空白、保存刷新、终端好友添加，截图已检查。AI使用合成响应，没有消耗真实API，没有真机测试。
- 开工时agent-hub脚本不存在，无法通过该工具交接；用户已授权接续。当前改动只在本工作树完成。

## 发布

已发布9000，源码提交 f28b5cbbaa263dcc6f1a9135d6f82e0e9f2f2df0（NPC主体 b2bba2a73711583618db1995944a9fbda59281a2）。

- test release：1ee7a80923905ab8；PID：2359868；账号验证仍启用。
- 旧9000 release：4033f10ea0bb3612，保留供回退。
- 备份目录：/home/ubuntu/.stellar-resonance-backups/npc-generator-20261129-HOVq4U。
- 隔离构建：/home/ubuntu/.stellar-npc-generator-20261129-r4；未对服务器朋友工作目录执行拉取、reset或merge，发布前后其已跟踪源码哈希一致。
- 8807 release仍为3186c22b4b14d340，PID仍为2239222，实例身份、全部dist资源、模板、源码、current指针及部署标记完全不变。
- Linux生产构建及581项服务端回归通过；自动终端改名补充回归34项、类型检查通过。手机/桌面浏览器4组流程无pageerror。
- 发布后HTTP验证：9000全部43个JS/CSS与8807全部100个JS/CSS哈希一致；公网检查结果见本地public-verification.json。
- 本地收据：.integration/npc-generator-20261129/receipt.json、after.json、public-verification.json。

归档首次被Windows换行转换检查拦下；改用core.autocrlf=false/core.eol=lf归档，546个运行源码逐一匹配提交。依赖锁仅两个相同lucide块的排序不同，逐块验证后采用9000现有固定依赖。首次Linux测试因缺失.integration临时目录未通过，补目录后全581项通过。上线后模板守卫使用了构建前哈希，sync-terminal构建脚本重新嵌入内容导致换行字节变化；从同一提交独立重建模板，确认与线上SHA256 64b96d63cb33dd829ee6ee387133bb084675e2d60f79193aa9c235fa2aac5ee6 完全一致，随后完整资源与源码检查通过。初始deploy-exit=1保留作审计，最终成功以post-verify、after.json和公网核验为准。

## 下一步

用户可在人设 → NPC生成器中手填/AI补全，保存到NPC世界书后，在终端添加好友 → 姓名／关系添加中选择或搜索NPC。真实API内容质量与手机真机表现待用户使用反馈；8807未加入NPC功能。后续发布继续核对main及两个实例的当前版本。
