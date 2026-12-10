#!/bin/bash
# Подключает бота к уже выложенному серверу: токен берётся из буфера обмена, в файлы, историю и аргументы команд не попадает.
# Запуск:  скопируй токен в BotFather, затем  bash server/setup-bot.sh
set -euo pipefail
cd "$(dirname "$0")"
URL="https://aura02-coffee.aura02-coffee-server.workers.dev"
BOT="aura02_game_bot"
export WRANGLER_HIDE_BANNER=true

# Токен берём из буфера обмена: ничего вставлять в терминал не нужно. Вокруг токена могут быть пробелы или текст BotFather.
RE='[0-9]{6,}:[A-Za-z0-9_-]{30,}'
TOKEN=$(pbpaste 2>/dev/null | grep -oE "$RE" | head -1 || true)
if [[ -z "$TOKEN" ]]; then
  echo "В буфере обмена нет токена. Скопируй токен @$BOT в BotFather и запусти команду ещё раз."
  exit 1
fi
echo "✓ Токен найден в буфере обмена"
# адрес с токеном передаём curl через stdin, чтобы его не было в списке процессов
API="${TG_API:-https://api.telegram.org}" # TG_API — только для локальной проверки скрипта
tg() { local m=$1; shift; { printf 'url = "%s/bot%s/%s"\n' "$API" "$TOKEN" "$m"; for x in "$@"; do printf 'data = "%s"\n' "$x"; done; } | curl -sS --max-time 20 -K -; }

ME=$(tg getMe)
[[ "$ME" == *"\"username\":\"$BOT\""* ]] || { echo "Токен неверный или от другого бота (нужен @$BOT)."; exit 1; }
echo "✓ Токен подходит"

SECRET=$(openssl rand -hex 32)
printf '%s' "$TOKEN" | npx --yes wrangler secret put BOT_TOKEN
printf '%s' "$SECRET" | npx --yes wrangler secret put WEBHOOK_SECRET

RES=$(tg setWebhook "url=$URL/telegram" "secret_token=$SECRET" "allowed_updates=[%22message%22]")
[[ "$RES" == *'"ok":true'* ]] || { echo "Telegram не принял вебхук: $RES"; exit 1; }
pbcopy </dev/null # токен больше не нужен — чистим буфер
echo "✓ Готово: бот подключён к серверу"
