#!/bin/bash
# deploy.sh — деплой AllTelegramBots каталога на VPS
#
# Usage:
#   ./deploy.sh              # полный деплой (сборка + запуск)
#   ./deploy.sh --quick      # быстрый (rsync + up, без rebuild)
#   ./deploy.sh --check      # только статус
#
# По мотивам Claude/Skills/deploy.sh, стек: HestiaCP + Docker Compose

set -e
cd "$(dirname "$0")"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; NC='\033[0m'

# Параметры сервера берём из .deploy.env (в git не попадает, см. .deploy.env.example)
ENV_FILE="$(cd "$(dirname "$0")" && pwd)/.deploy.env"
if [ -f "$ENV_FILE" ]; then
  # shellcheck disable=SC1090
  source "$ENV_FILE"
else
  echo -e "${RED}❌ .deploy.env not found. Скопируйте .deploy.env.example и заполните.${NC}" >&2
  exit 1
fi
SERVER="${DEPLOY_SERVER:?DEPLOY_SERVER not set in .deploy.env}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/id_ed25519}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:?DEPLOY_REMOTE_DIR not set in .deploy.env}"
COMPOSE="docker compose -f docker-compose.prod.yml"

QUICK=false; CHECK=false
for arg in "$@"; do
  case $arg in
    --quick|-q) QUICK=true; shift ;;
    --check|-c) CHECK=true; shift ;;
  esac
done

banner() { echo -e "${BLUE}═════════════════════════════════════════════════${NC}"; echo -e "${BLUE}$1${NC}"; echo -e "${BLUE}═════════════════════════════════════════════════${NC}"; }

check_status() {
  echo -e "${YELLOW}📊 Remote status...${NC}"
  ssh -i "$SSH_KEY" -o ConnectTimeout=10 "$SERVER" "cd $REMOTE_DIR && $COMPOSE ps 2>/dev/null; echo '--- health ---'; curl -s -o /dev/null -w 'web health: %{http_code}\n' http://127.0.0.1:3001/api/stats; echo '--- mem ---'; free -m | head -2"
}

if [ "$CHECK" = true ]; then check_status; exit 0; fi

# ── Pre-flight ────────────────────────────────────────
echo -e "${YELLOW}🔍 Pre-flight checks...${NC}"
[ -f docker-compose.prod.yml ] || { echo -e "${RED}❌ docker-compose.prod.yml not found${NC}"; exit 1; }
[ -f .env ] || { echo -e "${RED}❌ .env not found${NC}"; exit 1; }
[ -f "$SSH_KEY" ] || { echo -e "${RED}❌ SSH key not found: $SSH_KEY${NC}"; exit 1; }
grep -q "TELEGRAM_BOT_TOKEN=." .env || echo -e "${YELLOW}⚠️  TELEGRAM_BOT_TOKEN пуст — виджет входа не будет работать${NC}"
echo -e "${GREEN}✅ checks passed${NC}"

# ── Step 1: remote dirs ──────────────────────────────
banner "Step 1/5: 📁 Remote directories"
ssh -i "$SSH_KEY" "$SERVER" "mkdir -p $REMOTE_DIR"
echo -e "${GREEN}✅ done${NC}"

# ── Step 2: sync ─────────────────────────────────────
banner "Step 2/5: 📤 Sync files"
rsync -avz --progress -e "ssh -i $SSH_KEY" \
  --exclude '.git' --exclude 'node_modules' --exclude '.env' --exclude '*.log' \
  --exclude '.DS_Store' --exclude 'dist' --exclude '.astro' \
  ./ "$SERVER:$REMOTE_DIR/"
echo -e "${GREEN}✅ synced${NC}"

# ── Step 3: env ──────────────────────────────────────
banner "Step 3/5: 🔐 Copy .env"
scp -i "$SSH_KEY" -q .env "$SERVER:$REMOTE_DIR/.env"
ssh -i "$SSH_KEY" "$SERVER" "chmod 600 $REMOTE_DIR/.env"
echo -e "${GREEN}✅ .env copied (600)${NC}"

# ── Step 4: build & up ───────────────────────────────
banner "Step 4/5: 🐳 Build & start"
if [ "$QUICK" = true ]; then
  echo -e "${YELLOW}⏭️  build skipped (quick)${NC}"
else
  ssh -i "$SSH_KEY" "$SERVER" "cd $REMOTE_DIR && $COMPOSE build 2>&1 | tail -5"
fi
ssh -i "$SSH_KEY" "$SERVER" "cd $REMOTE_DIR && $COMPOSE up -d 2>&1 | tail -10"
echo -e "${GREEN}✅ containers started${NC}"

# ── Step 5: health ───────────────────────────────────
banner "Step 5/5: 🏥 Health check"
sleep 8
check_status
echo ""
echo -e "${GREEN}🎉 Deploy complete. Site: https://alltelegrambots.com${NC}"
echo -e "${YELLOW}Проверьте: домен должен проксироваться HestiaCP на 127.0.0.1:3001${NC}"
