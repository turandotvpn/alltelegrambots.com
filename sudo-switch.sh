#!/bin/bash
# Переключение alltelegrambots.com на Docker-контейнер (порт 3001).
# Заход под root — sudo не нужен.
# Запуск локально: ./sudo-switch.sh

set -e
# Параметры сервера берём из .deploy.env (в git не попадает, см. .deploy.env.example)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$SCRIPT_DIR/.deploy.env" ]; then
  # shellcheck disable=SC1090
  source "$SCRIPT_DIR/.deploy.env"
else
  echo "❌ .deploy.env not found. Скопируйте .deploy.env.example и заполните." >&2
  exit 1
fi
SERVER="${DEPLOY_SERVER_ROOT:?DEPLOY_SERVER_ROOT not set in .deploy.env}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/id_ed25519}"
TPL_DIR="/usr/local/hestia/data/templates/web/nginx"
DOMAIN="alltelegrambots.com"
WEB_USER="sakhtv"
STPL_DIR="$(cd "$(dirname "$0")" && pwd)/hestia"

echo "── 1. Копирование шаблонов ──"
scp -i "$SSH_KEY" "$STPL_DIR/alltelegrambots.stpl" "$STPL_DIR/alltelegrambots.tpl" "$SERVER:/tmp/"

ssh -i "$SSH_KEY" "$SERVER" "cp /tmp/alltelegrambots.stpl /tmp/alltelegrambots.tpl $TPL_DIR/ && chown root:root $TPL_DIR/alltelegrambots.*"

echo "── 2. Применение шаблона к домену ──"
ssh -i "$SSH_KEY" "$SERVER" "/usr/local/hestia/bin/v-change-web-domain-tpl $WEB_USER $DOMAIN alltelegrambots"

echo "── 3. Рестарт nginx ──"
ssh -i "$SSH_KEY" "$SERVER" "/usr/local/hestia/bin/v-restart-web"

echo "── 4. Проверка ──"
sleep 2
curl -s -o /dev/null -w "https://$DOMAIN -> %{http_code}\n" "https://$DOMAIN/"
curl -s "https://$DOMAIN/api/stats" | head -c 150
echo ""
echo "✅ Готово"
