#!/usr/bin/env bash
# Default deployment is test/9000. Stable requires the explicit paired entry point.
set -Eeuo pipefail
STAGE='检查环境'
trap 'status=$?; printf "更新失败：%s（退出码 %s）。\n" "$STAGE" "$status" >&2; exit "$status"' ERR
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
ORIGIN="${1:-http://43.138.251.91:9000}"
if [[ "${TERMINAL_INSTANCE:-test}" != test || "${TERMINAL_CHANNEL:-test}" != test || "${SERVICE_NAME:-stellar-resonance-test}" != stellar-resonance-test ]]; then
  echo '此入口只发布 9000（test）；明确授权同步稳定版后才使用 update-both-server.sh。' >&2
  exit 1
fi
export TERMINAL_INSTANCE=test TERMINAL_CHANNEL=test SERVICE_NAME=stellar-resonance-test
for tool in git node pnpm; do command -v "$tool" >/dev/null; done
node --input-type=module -e '
  const [major,minor]=process.versions.node.split(".").map(Number);
  if(major<24||(major===24&&minor<12))throw Error("需要 Node.js 24.12 或更新版");
  const u=new URL(process.argv[1]);
  if(u.protocol!=="http:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash||u.port!=="9000")throw Error("此入口仅接受 9000 的完整 HTTP 地址，不带路径");
' "$ORIGIN"
test "$(git rev-parse --show-toplevel)" = "$ROOT"
source "$ROOT/scripts/release-build.sh"
STATE_DIR='server/.local/instances/test'
mkdir -p "$STATE_DIR"
exec 200>"$STATE_DIR/update.lock"
flock -n 200 || { echo '9000 的另一次更新正在执行。' >&2; exit 1; }
exec 201>server/.local/update-tree.lock
flock -w 1800 201
test ! -e "$STATE_DIR/pending-release.json" && test ! -L "$STATE_DIR/pending-release.json" || { echo '9000 有未完成发布，请先核对状态。' >&2; exit 1; }
STAGE='获取 main 最新代码'
git fetch origin +refs/heads/main:refs/remotes/origin/main
TARGET="$(git rev-parse refs/remotes/origin/main)"
printf '9000 目标提交：%s\n' "$TARGET"
STAGE='从 GitHub 提交独立构建'
prepare_managed_build "$ROOT" "$TARGET"
STAGE='准备 9000 固定快照'
PREVIOUS_RELEASE="$(node scripts/release-snapshot.mjs --instance test --channel test --current)"
RELEASE_ID="$(node scripts/release-snapshot.mjs --instance test --channel test --prepare --source "$BUILD_DIR")"
STAGE='重启 9000 并检查运行版本'
node scripts/release-deploy.mjs --instance test --channel test --state-dir "$STATE_DIR" \
  --target "$RELEASE_ID" --previous "$PREVIOUS_RELEASE" --origin "$ORIGIN" --port 9000
STAGE='记录 9000 已部署提交'
printf '%s\n' "$TARGET" > "$STATE_DIR/last-deployed-main.tmp"
mv -- "$STATE_DIR/last-deployed-main.tmp" "$STATE_DIR/last-deployed-main"
node scripts/release-snapshot.mjs --instance test --channel test --retain "$RELEASE_ID" --previous "$PREVIOUS_RELEASE" || echo '发布成功，但快照清理失败。' >&2
finish_managed_build "$ROOT" "$TARGET" "$BUILD_DIR" || echo '发布成功，但临时构建目录未完全清理。' >&2
printf '9000 更新完成：%s（快照 %s）\n游戏地址：%s/terminal\n' "$TARGET" "$RELEASE_ID" "${ORIGIN%/}"
