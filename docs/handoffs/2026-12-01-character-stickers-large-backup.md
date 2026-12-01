# 2026-12-01 角色表情包、大备份与存档读取保护

本轮从 Git main 007f29b4f7e2daaecc581e05fd8ce907467b9ada 继续，工作目录为 G:/workspace/stellar-terminal-chat-20261201。用户要求角色依人设使用表情包，检查记忆兼容与丢档风险，解决约 22,490 KB GitHub 完整备份遭 Contents API 422 拒绝的问题。本文件记录实现、验证和发布结果；**已于 2026-12-01 发布到 9000 测试实例，8807 保持原样**。产品提交为 d35fb6e06a058cc00adf9ff4c07ff644aa7881d3，完整测试快照为 28cd16784852fbee。

## 实现

- 角色使用既有收藏库，同一次模型请求依据权威人设选择 never / rare / occasional / frequent。每位角色每次请求只有一次机会，门槛为 0 / 8% / 22% / 55%；有机会不代表必须发送，场景仍需适合。缺失/未知习惯等级不放行表情包。连续使用、未知收藏和重复气泡由服务器过滤，每位角色每次最多一张。
- 只向模型发送名称，由客户端从已有收藏解析 URL。stickerStyle 在校验前删除，最终仍保存既有 sticker 字段；不会增加持久化的人设概率配置。手动群/私聊、欢迎、独立 main-auto 请求均接入，旧补齐处理入口支持图片落库。正文终端批次仍使用兼容文字标记。
- GitHub >1 MiB 的备份先 gzip，再分成不超过 4 MiB 的 blob，清单记录全量与各分块长度、SHA-256；另检查 Git blob SHA。上传只在全部对象就绪后进行一次 force:false 的分支提交。中断/阶段失败保持旧备份可见，分支竞争提示冲突，最终响应丢失只读回验证。压缩前上限 256 MiB，非无限容量。Gitee 和小文件路径不变。
- 新传输封装 stellar-cloud-bundle-v1 内仍是原来的 cloud v1/v2。新客户端下载所有分块、校验、解压、parseCloudSave 完成后才提供恢复内容。旧客户端和直接下载的清单不能直接导入，需升级后拉取；本地下载保持普通完整 JSON。
- 记录读取增加目录字段、身份图和孤立记录校验；已初始化但为空也拒绝。一次读取失败后阻止后续全部写入，并在事务真正提交前复核。启动错误不会被 API 初始化提示掩盖。可复现风险是缺目录或孤立记录被当作正常快照后，在下次保存时被删除；**没有证据证明这就是用户上次事件的原因**。

## 验证

- 主分支代码全套前端 213 文件、1385 项通过；最后服务器过滤的保守等级/容错调整另跑 5 项通过，导入后缀修正后类型检查通过。
- 主分支生产构建与类型检查通过；保留现有 >500 kB 分块提示。冻结锁文件安装和供应链策略检查通过。
- 服务端最终 596 项中 591 通过、5 项按 Windows 环境跳过、0 失败。最终命令 node --test --test-concurrency=4 tests/*.test.mjs。期间新增共享模块缺 .ts 后缀的导入错误已修复；在 Vite 预览运行时出现隔离发布目录 EPERM，关闭本轮预览后全套复测通过。未修改发布实现来绕过测试。
- 六种视口：320×568、320×740、390×844、844×390、900×900、1440×900。实际组件验证回复菜单、触屏、管理/搜索/预览、保存失败回退、玩家发送及角色返回带文字的图片。使用合成内存存档，无真实账号/付费模型调用。
- 浏览器压缩测试关闭 crypto.subtle，24 MiB 合成数据压缩至 18,954,274 字节、5 分块；完整往返相等，1 次非强制更新，损坏分块拒绝。单元测试另验证实际云端格式、未知版本、阶段失败、取消、竞争和响应丢失。**没有向真实 GitHub 备份仓库写入或验证真实平台上传**。
- 使用本机保留的真实备份只读检查当前严格解析器；发布后又用与线上一致的源码副本复核，解析成功且源文件未变。未导入、恢复或改写用户浏览器数据。这不能证明当前用户页面已正确显示存档；私人路径、哈希及数据规模仅保留于本地诊断收据。

## 发布与线上验证

用户明确授权服务器访问和仅发布 9000。发布前重新核对当前快照、运行进程、源码哈希和根工作树，确认与之前保存的实际线上基线一致。9000 包含尚未同步 main 的 NPC 世界书条目选取、副 API 开场生成与流式设置等功能，部署以实际线上源码为基础，仅应用本轮 18 个文件的差异。保留其余文件；未运行默认双实例更新或根工作树 pull/reset/build。

- 在全新的隔离目录安装冻结依赖、类型检查、生产构建并准备完整 test 快照。实际发布组合的 Linux 前端 213 文件 / 1385 项、服务端 596 项全部通过，无跳过。两条旧开场测试仅增加合成副 API 配置以符合现有线上行为，保留全部原始断言；该差异在前轮未修改的线上源码上已经复现。
- 合并候选再跑六种视口的真实组件浏览器验收和 24 MiB / 5 分块备份往返验收，均通过。发布源码和本地最终副本共 564 个运行源码/资源文件按换行规范化后一致，浏览器使用的 466 个前端文件一致。
- 完整发布前保留旧快照、实例状态、私有文件及 SQLite 一致性备份。等待 9000 连接空闲后仅重启 test 服务，经健康与资源校验通过才确认发布并清除 pending。旧快照和恢复资料仍留在服务器私有备份目录，具体路径保留在忽略的部署收据。
- 新快照：28cd16784852fbee；原测试快照：33e12bba9519444c。45 个线上 JS/CSS 资源校验一致；8807 的快照、进程与文件完全未变，服务器原工作树文件和 Git 状态完全未变，测试实例私有文件与数据库逻辑内容未变。
- 全新隔离浏览器完成公网健康与登录页检查，确认发布版本、测试通道、账号保护，页面无脚本异常。未登录真实用户账号、未调用付费模型、未修改浏览器存档。角色发送和备份 UI 验收使用合成数据；真实 GitHub 备份仓库上传仍待用户实际使用确认。
- 发布启动 SSH 调用曾回执超时；未重发发布命令。只读检查确认服务器已完成发布，deploy-exit=0，部署收据、健康状态和后续公网验证均成功。

本机 agent-hub 的要求路径不存在，未能通过 hub 交接。此文件记录完成内容、验证与下一步，不代表工具交接成功。

## 本地收据

- .integration/stickers-vitest-final.log
- .integration/stickers-server-final-r4.log
- .integration/stickers-build-final.log
- .integration/stickers-browser/receipt.json
- .integration/stickers-browser/cloud-backup-receipt.json
- .integration/stickers-browser/actor-sticker-390.png
- .integration/original-backup-read-audit.json
- .integration/stickers-live-candidate-merge.json
- .integration/stickers-live-candidate-build.log
- .integration/stickers-live-candidate-tests.log
- .integration/stickers-baseline.json
- .integration/stickers-progress.json（完整部署收据与测试摘要）
- .integration/stickers-candidate-evidence.json
- .integration/stickers-candidate-match.json
- .integration/stickers-live-browser/receipt.json
- .integration/stickers-live-browser/cloud-backup-receipt.json
- .integration/stickers-public-smoke.json
- .integration/stickers-deployed-backup-read-audit.json

以上均为本机忽略文件；原始存档、私有资料、凭据、构建产物不进入 Git 提交。
