#!/usr/bin/env bash
# 準備要部署的網站：先取回上次的盤中價、新聞、ETF 成分股，再更新
# 用法（在 tw-stock-ocean 資料夾）：bash scripts/build_site.sh
set -u
OWNER="${GITHUB_REPOSITORY%%/*}"; REPO="${GITHUB_REPOSITORY##*/}"
BASE="https://${OWNER}.github.io/${REPO}"
for f in live.json news.json holdings.json; do
  curl -fsSL --max-time 30 "$BASE/$f?_=$(date +%s)" -o "site/$f" 2>/dev/null && echo "取回 $f" || rm -f "site/$f"
done
node scripts/intraday.mjs || echo "盤中抓價失敗，沿用上次"
node scripts/news.mjs || echo "新聞更新失敗，沿用上次"
node scripts/holdings.mjs || echo "成分股更新失敗，沿用上次"
ls -la site
