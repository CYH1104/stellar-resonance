# Sourced by the two server update entry points; both hold update-tree.lock.
prepare_managed_build() {
  local root="$1" commit="$2" base
  base="$root/server/.local/release-builds"
  if [[ ! "$commit" =~ ^[0-9a-f]{40}$ ]]; then return 1; fi
  if git ls-tree -r --name-only "$commit" | LC_ALL=C grep -E '^(server/(private|\.local)(/|$)|server\.config\.json$|\.env($|\.))' >/dev/null; then
    echo '目标提交包含私有配置或数据路径，已停止。' >&2
    return 1
  fi
  mkdir -p -- "$base"
  if [[ "$(realpath -e -- "$base")" != "$base" ]]; then
    echo '构建目录包含链接，已停止。' >&2
    return 1
  fi
  BUILD_DIR="$(mktemp -d -- "$base/build-${commit:0:12}-XXXXXXXX")"
  printf '%s\n' "$commit" > "$BUILD_DIR/.stellar-build-commit"
  printf '临时构建目录：%s（失败时保留）\n' "$BUILD_DIR" >&2
  git archive "$commit" | tar -xf - -C "$BUILD_DIR"
  if [[ "$(cat -- "$BUILD_DIR/.stellar-build-commit")" != "$commit" || -L "$BUILD_DIR/.stellar-build-commit" ]]; then
    echo '构建提交占用了内部标记，已停止。' >&2; return 1
  fi
  (
    cd "$BUILD_DIR"
    pnpm install --frozen-lockfile --config.node-linker=isolated --config.virtual-store-dir=node_modules/.pnpm
    pnpm build
  )
}

finish_managed_build() {
  local root="$1" commit="$2" dir="$3" base name
  base="$root/server/.local/release-builds"
  name="${dir##*/}"
  if [[ "$dir" != "$base/$name" || ! "$name" =~ ^build-${commit:0:12}-[a-zA-Z0-9]{8}$ ||
    "$(realpath -e -- "$dir")" != "$dir" || ! -f "$dir/.stellar-build-commit" ||
    -L "$dir/.stellar-build-commit" || "$(cat -- "$dir/.stellar-build-commit")" != "$commit" ]]; then
    printf '跳过临时目录清理，路径或标记无法验证：%s\n' "$dir" >&2
    return 1
  fi
  rm -r --one-file-system -- "$dir"
}
