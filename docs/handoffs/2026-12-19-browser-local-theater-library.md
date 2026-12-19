# 浏览器本地小剧场模板库

## 目的

小剧场模板库改为浏览器本地数据。模板保存在 IndexedDB stellar-resonance-theater-library-v1 的 entries 对象仓库中，同一浏览器内的不同账号和存档可以共用。模板不再进入账号偏好、存档快照、完整备份、云端上传或云端恢复覆盖路径。

## 实现

- src/storage/theaterLibrary.ts 负责本地 IndexedDB 读写、大小和数量限制、严格校验、导出与导入。
- src/domain/theaterLibrary.ts 负责模板结构清理，以及当前小剧场设置和本地模板之间的转换。
- src/components/TheaterSettings.vue 提供加入本地库、从本地库加入当前存档、删除、导出和导入 JSON 的操作。
- src/domain/contracts.ts、src/domain/story.ts 移除账号和存档中的 theaterLibrary 字段。
- src/data/updateLog.ts 增加测试环境更新记录。

导入是按模板 ID 合并：已有本地模板保持不变，导入文件中的新 ID 才会写入。单次导入会先完整解析和校验，写入使用一个 IndexedDB 事务；失败时不会用部分结果覆盖已有库。库最多保存 100 个模板，单次导出或导入 JSON 不超过 5 MiB，单个模板最多 500 条规则。

## 兼容性检查

已确认现有备份和云端路径只读账号偏好、存档快照或 backupArchive 允许字段，未包含浏览器本地模板仓库。当前改动没有修改 server/，可以按前端热更新流程部署。

## 验证

- pnpm check：通过。
- pnpm build：通过；Vite 仍提示有大于 500 kB 的既有构建块。
- pnpm test：未通过，失败集中在既有 king/werewolf/terminal/API 集成测试，未使用真实玩家存档或真实模型调用。
- pnpm test:server：未通过，包含既有路由/API 集成失败；tests/channel-instance.test.mjs 还因本地 .integration 目录不存在而失败。
- git -c core.whitespace=cr-at-eol diff --check：通过。

## 发布记录

- 目标：只更新 9000 测试实例，不能更新 8807 稳定实例。
- 9000 预发布健康快照：http://43.138.251.91:9000/api/health，版本 0.20.5，实例 test，进程 3136592，release 5dd2f31dba0a3704。
- 8807 预发布健康快照：http://43.138.251.91:8807/api/health，实例 stable，进程 674216，release 0961582e1baffb70。
- 远程部署目录：/home/ubuntu/stellar-resonance。
- 发布命令必须设置 STELLAR_SINGLE_INSTANCE_UPDATE=1、TERMINAL_INSTANCE=test、TERMINAL_CHANNEL=test、SERVICE_NAME=stellar-resonance-test、PORT=9000、EDITOR_PORT=9001 和 PUBLIC_ORIGIN=http://43.138.251.91:9000。

agent-hub 路径 D:/QQ/QQ文件/agent-hub/hub.mjs 在本机不可用，因此没有完成该外部审计会话；本文件保留了实现、验证和发布边界，便于后续接手。

