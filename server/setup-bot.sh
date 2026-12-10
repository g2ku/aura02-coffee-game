#!/bin/bash
# Подключает бота к уже выложенному серверу: токен вводится скрыто, в файлы, историю и аргументы команд не попадает.
# Запуск:  bash server/setup-bot.sh
set -euo pipefail
cd "$(dirname "$0")"
URL="https://aura02-coffee.aura02-coffee-server.workers.dev"
BOT="aura02_game_bot"
export WRANGLER_HIDE_BANNER=true

read -rsp "Вставь токен бота @$BOT из BotFather (он не отобразится) и нажми Enter: " TOKEN; echo
[[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || { echo "Это не похоже на токен. Запусти ещё раз."; exit 1; }
# адрес с токеном передаём curl через stdin, чтобы его не было в списке процессов
tg() { printf 'url = "https://api.telegram.org/bot%s/%s"\n' "$TOKEN" "$1" | curl -sS --max-time 20 -K - "${@:2}"; }

ME=$(tg getMe)
[[ "$ME" == *"\"username\":\"$BOT\""* ]] || { echo "Токен неверный или от другого бота (нужен @$BOT)."; exit 1; }
echo "✓ Токен подходит"

SECRET=$(openssl rand -hex 32)
printf '%s' "$TOKEN" | npx --yes wrangler secret put BOT_TOKEN
printf '%s' "$SECRET" | npx --yes wrangler secret put WEBHOOK_SECRET

BODY=$(printf '{"url":"%s/telegram","secret_token":"%s","allowed_updates":["message"]}' "$URL" "$SECRET")
RES=$(tg setWebhook -H "content-type: application/json" --data-binary @<(printf '%s' "$BODY"))
[[ "$RES" == *'"ok":true'* ]] || { echo "Telegram не принял вебхук: $RES"; exit 1; }
echo "✓ Готово: бот подключён к серверу"
