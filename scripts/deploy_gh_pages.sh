#!/usr/bin/env bash
# GitHub Pages 배포: app/dist 를 gh-pages 브랜치에 올린다 (중간 발표 때와 같은 방식, Actions 사용 안 함).
# 사용: bash scripts/deploy_gh_pages.sh  (저장소 루트에서, origin = github.com/sdgunno1/ai-dev-agent-final)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="$(git -C "$ROOT" remote get-url origin)"
(cd "$ROOT/app" && npm ci && npm run build)
TMP="$(mktemp -d)"
if git ls-remote --exit-code --heads "$REMOTE" gh-pages >/dev/null 2>&1; then
  git clone --branch gh-pages --single-branch "$REMOTE" "$TMP"
else
  git init "$TMP" && git -C "$TMP" checkout -b gh-pages && git -C "$TMP" remote add origin "$REMOTE"
fi
find "$TMP" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
# dist 안의 .git 은 복사하지 않는다
(cd "$ROOT/app/dist" && tar --exclude=./.git -cf - .) | (cd "$TMP" && tar -xf -)
touch "$TMP/.nojekyll"
git -C "$TMP" add -A
git -C "$TMP" commit -m "Deploy $(git -C "$ROOT" rev-parse --short HEAD)" || echo "변경 없음"
git -C "$TMP" push origin gh-pages
echo "배포 완료: https://sdgunno1.github.io/ai-dev-agent-final/ (반영까지 1~2분)"
