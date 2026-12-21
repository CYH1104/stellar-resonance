> 当前部署和清理规则见 [部署与清理协议](DEPLOYMENT_RETENTION.md)：日常更新 9000，明确授权后才同步 8807。

> **2026-11-26 最新授权：**斗地主与日麻已先从现有测试快照提升至8807（release `23098fec2118ff0f`）。狼人杀仅在9000发布；后续不得用默认双实例更新。规则见 [六人狼人杀](WEREWOLF.md)，验证与发布状态以 [本轮交接](handoffs/2026-11-26-werewolf.md) 为准。以下记录保留为历史。

> 2026-11-21 当前授权：9000 测试版单独修复发布，8807 稳定版不动。此前双端共同发布描述不适用于本轮。见 [审计交接](handoffs/2026-11-21-terminal-audit-fixes.md) 与 [终端 API 切换补充](handoffs/2026-11-21-terminal-api-switch.md)。

# 双方交接与服务器更新约定

自定义状态面板与 SR_STATE 字段更新约定见 [自定义状态面板协议](CUSTOM_STATUS_PANELS.md)。修改状态输出 schema 或展示方式时同步更新该文档和更新日志。

发布用户可见的改动时，同步在 `src/data/updateLog.ts` 添加对应通道的记录，按北京时间填写到分钟（`YYYY-MM-DD HH:mm`）。弹窗按时间降序显示，同日只填日期的记录会排在带时分的记录之后。发布后核对“更多 → 更新日志”的本次更新和历史顺序。

2026-11-13 历史记录（发布入口已由当前协议替代）：8807 与 9000 按最新 main 共同发布，两端均开放手机终端能力，账号和存档继续隔离。`scripts/update-server.sh` 默认执行双端更新；不自动启用定时器。详见 [双端发布与回退](PAIRED_RELEASE.md)。旧文档中的“8807 关闭手机、9000 单独更新”已被本次要求取代，8088 不受影响。

以后只使用仓库 `CYH1104/stellar-resonance` 的 `main` 分支。`main` 是双方认可的最新完整代码，也是服务器唯一更新来源；不再按版本创建交接分支，也不再查找“时间最新的分支”。旧 preview/archive 分支仅保留历史。

本次以伙伴提交 `3858b8d` 为基础，已包含 API 设置导入导出、逐条补记、记忆索引及运行日志；保留学院界面、单次主 API 生成、独立管理页和浏览器存档。补齐了记忆来源跳转与隐藏楼层的兼容。

## 给伙伴看的分工规则

1. 开始工作前先告诉对方，由一个人负责当前一轮修改。对方上传到 main 后，先备份自己尚未交付的文件，再覆盖更新；以对方最新完整代码为基础继续改。
2. 覆盖更新不用 `git pull`、merge 或 rebase。不把双方各自过时的文件拼在一起；没交付的改动只放备份，不自动重新套回。
3. 完成后测试、提交并正常推送 main。不要强制推送远程 main。若推送被拒绝，说明对方已经上传：先交接并备份，按下面命令覆盖最新代码，再重新做本轮需要的修改。
4. 上传代码前检查 diff，禁止提交 Key、管理口令、账号数据库、服务器私有角色/世界书或浏览器导出存档。所有隐藏楼层仍保存在存档中，限制渲染不等于删除。

双方本地 Git 工作区都可以使用以下命令（先备份未交付内容；会丢弃已跟踪文件的本地修改）：

```bash
git fetch --prune origin +refs/heads/main:refs/remotes/origin/main
git reset --hard origin/main
git checkout -B main origin/main
git remote set-branches --add origin main
git branch --set-upstream-to=origin/main main
pnpm install --frozen-lockfile
```

这组命令适用于 Windows Git Bash 和 Linux；不执行 `git clean`。本机没有 Git 时可下载 main 的 ZIP 覆盖代码，但仍应先备份；不要用旧文件夹整包上传覆盖新版本。

提交本轮改动（明确选择文件，检查后再推送）：

```bash
git add <本轮修改的文件>
git diff --cached
git commit -m "说明本轮改动"
git push origin HEAD:main
```

## 服务器更新

使用 [部署与清理协议](DEPLOYMENT_RETENTION.md) 的入口，在服务器的受信任工作树中执行。先加载现有 Node 24 和 pnpm 环境，并确认现有线上版本没有未集成到 main 的修复。

```bash
cd /home/ubuntu/stellar-resonance
bash scripts/update-server.sh http://43.138.251.91:9000
```

服务器继续使用已配置的 Git 凭据，不在命令或文档中放访问令牌。发布从 GitHub 提交独立构建，无需把工作树覆盖为 main。私有数据不进入构建目录；应用发布也不能代替一致的数据库备份。

账号、管理页内容在服务器，剧情存档和 API 设置在当前浏览器。浏览器存储按协议、IP/域名及端口隔离：继续使用相同地址，不清理网站数据；更换地址前先导出备份。向量检索在伙伴最新版中固定开启，需要保存向量 API 配置。

## 部署检查

```bash
git branch --show-current
git log -1 --oneline
curl --noproxy '*' --fail http://127.0.0.1:9000/api/health
```

游戏地址：`http://43.138.251.91:8807/terminal`；管理页：`http://43.138.251.91:8807/editor/`。8808 为本机管理服务，无需对公网开放。
