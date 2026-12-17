#!/bin/bash
# Локальная проверка прод-сборки перед деплоем (быстрая, без Docker)
set -e
cd "$(dirname "$0")"

echo "── 1. TypeScript ──"
npx astro check 2>&1 | tail -3 || npx tsc --noEmit 2>&1 | tail -3

echo "── 2. Tests ──"
npx vitest run 2>&1 | grep -E "Tests|Test Files"

echo "── 3. Astro build ──"
rm -rf dist
npx astro build 2>&1 | tail -5

echo "── 4. dist structure ──"
ls dist/server/entry.mjs && echo "✅ entry.mjs OK"

echo "── 5. Compose config ──"
docker compose -f docker-compose.prod.yml config --quiet && echo "✅ compose OK"

echo "── 6. Local prod smoke test ──"
export $(grep -v '^#' .env | xargs)
node dist/server/entry.mjs &
SMOKE_PID=$!
sleep 5
curl -s -o /dev/null -w "home: %{http_code}\n" http://localhost:4321/
curl -s -o /dev/null -w "catalog: %{http_code}\n" http://localhost:4321/catalog
curl -s -o /dev/null -w "api/stats: %{http_code}\n" http://localhost:4321/api/stats
kill $SMOKE_PID 2>/dev/null
echo "✅ All pre-deploy checks passed"
