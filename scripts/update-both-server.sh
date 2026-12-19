#!/usr/bin/env bash
# Fetch and build once, then publish the same immutable release to both ports.
set -Eeuo pipefail
STAGE='检查环境'
trap 'status=$?; printf "双端更新失败：%s（退出码 %s）。\n" "$STAGE" "$status" >&2; exit "$status"' ERR
update_both() {
  local ROOT ORIGIN STABLE_ORIGIN TEST_ORIGIN TARGET BUILD_DIR
  ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
  cd "$ROOT"
  source "$ROOT/scripts/release-build.sh"
  ORIGIN="${1:-http://43.138.251.91:8807}"
  command -v git >/dev/null; command -v node >/dev/null; command -v pnpm >/dev/null
  read -r STABLE_ORIGIN TEST_ORIGIN < <(node --input-type=module -e '
    const [major,minor]=process.versions.node.split(".").map(Number);
    if(major<24||(major===24&&minor<12))throw Error("需要 Node.js 24.12 或更新版");
    const u=new URL(process.argv[1]);
    if(u.protocol!=="http:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash||![8807,9000].includes(Number(u.port)))throw Error("请输入 8807 或 9000 的完整 HTTP 地址，不带路径");
    u.port="8807";const a=u.origin;u.port="9000";console.log(a,u.origin);
  ' "$ORIGIN")
  test -n "$STABLE_ORIGIN"; test -n "$TEST_ORIGIN"
  test "$(git rev-parse --show-toplevel)" = "$ROOT"
  mkdir -p server/.local/instances/test
  # Lock both identities and the shared build tree, including explicit single-instance operations.
  exec 200>server/.local/update.lock
  flock -n 200 || { echo '8807 的另一次更新正在执行。'; exit 1; }
  exec 202>server/.local/instances/test/update.lock
  flock -n 202 || { echo '9000 的另一次更新正在执行。'; exit 1; }
  exec 201>server/.local/update-tree.lock
  flock -w 1800 201
  for state in server/.local server/.local/instances/test; do
    if [[ -e "$state/pending-release.json" || -L "$state/pending-release.json" ]]; then
      echo "实例有未完成发布，请先核对：$state" >&2; exit 1
    fi
  done
  STAGE='获取 main 最新代码'
  git fetch origin +refs/heads/main:refs/remotes/origin/main
  TARGET="$(git rev-parse refs/remotes/origin/main)"
  printf '双端目标提交：%s\n' "$TARGET"
  STAGE='从 GitHub 提交独立构建'
  prepare_managed_build "$ROOT" "$TARGET"
  STAGE='双端发布与回滚检查'
  node scripts/release-pair.mjs --stable-origin "$STABLE_ORIGIN" --test-origin "$TEST_ORIGIN" --commit "$TARGET" --source "$BUILD_DIR"
  finish_managed_build "$ROOT" "$TARGET" "$BUILD_DIR" || echo '发布成功，但临时构建目录未完全清理。' >&2
  printf '双端更新完成：8807 与 9000 为同一版本，手机功能均可用。\n'
}
update_both "$@"; exit 0
