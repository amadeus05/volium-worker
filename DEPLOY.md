# Деплой Cloudflare Worker (Volium)

Все команды из папки воркера:

```bash
cd apps/worker
```

На Windows удобно Git Bash. Node.js 20+, npm, аккаунт [Cloudflare](https://dash.cloudflare.com). Рендерер уже должен быть в проде (у нас `https://volium-render-api.onrender.com`), секрет тот же, что `RENDERER_SECRET` на Render.

---

## 1. Cloudflare: логин (нужен, если сессии ещё нет)

Сначала проверь, не залогинен ли ты уже:

```bash
npx wrangler whoami
```

**Если видишь email и Account ID** — логиниться не надо, иди к шагу 2.

**Если ошибка / Not logged in:**

```bash
npx wrangler login
```

Откроется браузер Cloudflare → Allow. Потом снова `npx wrangler whoami`.

**Если залогинен не в тот аккаунт:**

```bash
npx wrangler logout
npx wrangler login
npx wrangler whoami
```

`wrangler` хранит OAuth-токен на машине. Это не GitHub и не Render.

---

## 2. Зависимости

```bash
npm install
```

---

## 3. База D1

Создать удалённую базу (один раз на аккаунт/бота):

```bash
npx wrangler d1 create volium
```

В выводе будет `database_id` (UUID). Вставь его в `wrangler.toml` вместо `replace-me`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "volium"
database_id = "СЮДА-UUID"
```

Накатить схему **на remote**:

```bash
npx wrangler d1 migrations apply volium --remote
```

Локально (не прод, только `wrangler dev`):

```bash
npx wrangler d1 migrations apply volium --local
```

---

## 4. Секреты (не в git)

В `wrangler.toml` `[vars]` — публичное: `RENDERER_BASE_URL`, `LLM_MODEL`, `TELEGRAM_LOG_CHAT_ID` (чат, куда бот шлёт служебные логи).

В Cloudflare Secrets (прод):

| Секрет | Откуда |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | сам придумай длинную строку (латиница/цифры). Её же отдашь Telegram в `setWebhook` |
| `RENDERER_SECRET` | тот же Bearer, что на Render |
| `LLM_API_KEY` | Google AI Studio |

Интерактивно (вставишь значение, Enter, оно не эхоится):

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put RENDERER_SECRET
npx wrangler secret put LLM_API_KEY
```

Либо из `.dev.vars` (файл в `.gitignore`, в git не класть):

```bash
# Git Bash
set -a && source .dev.vars && set +a
printf '%s' "$TELEGRAM_BOT_TOKEN" | npx wrangler secret put TELEGRAM_BOT_TOKEN
printf '%s' "$TELEGRAM_WEBHOOK_SECRET" | npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
printf '%s' "$RENDERER_SECRET" | npx wrangler secret put RENDERER_SECRET
printf '%s' "$LLM_API_KEY" | npx wrangler secret put LLM_API_KEY
```

Если `TELEGRAM_WEBHOOK_SECRET` пустой — сгенерируй и запиши в `.dev.vars`:

```bash
openssl rand -hex 24
```

Список секретов:

```bash
npx wrangler secret list
```

---

## 5. Деплой воркера

**Первый раз на аккаунте** нужен поддомен `*.workers.dev`. Если `wrangler deploy` пишет *register a workers.dev subdomain* — открой Workers в дашборде один раз:

https://dash.cloudflare.com/?to=/:account/workers/workers-and-pages

Либо API (поддомен один на весь аккаунт, потом не меняется просто так):

```bash
# после wrangler login, Account ID из `npx wrangler whoami`
# oauth токен wrangler лежит локально; проще кликнуть дашборд выше
```

В `wrangler.toml` проверь:

- `RENDERER_BASE_URL` — боевой рендерер, без `/` на конце
- `LLM_MODEL` — например `gemini-3.6-flash`
- `database_id` — не `replace-me`

```bash
npx wrangler deploy
```

В конце будет URL вида:

```text
https://volium-bot.<поддомен-аккаунта>.workers.dev
```

Вебхук: тот же хост + `/telegram/webhook`.

В `wrangler.toml` можно явно: `workers_dev = true`.

---

## 6. Вебхук Telegram

Подставь токен бота, URL воркера и тот же `TELEGRAM_WEBHOOK_SECRET`, что в секретах:

```bash
set -a && source .dev.vars && set +a
WORKER_URL="https://volium-bot.ТВОЙ-САБДОМЕН.workers.dev"

curl -sS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"${WORKER_URL}/telegram/webhook\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\"}"
```

Проверка:

```bash
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo"
```

Жди `"url"` на воркер и `"pending_update_count"` без ошибки.

В Telegram боту: `/start`. Должен ответить, что подписал на BTCUSDT 1h.

---

## 7. Проверки после деплоя

Health вебхука без секрета — 403:

```bash
curl -sS -o /dev/null -w "%{http_code}" "$WORKER_URL/telegram/webhook"
```

Пак графиков (Bearer = `RENDERER_SECRET`):

```bash
curl -sS -H "Authorization: Bearer ${RENDERER_SECRET}" \
  "$WORKER_URL/internal/charts?symbol=BTCUSDT"
```

Крон в `wrangler.toml`: `*/5 * * * *`. Если есть активная подписка — раз в 5 минут Binance → 3 PNG → Gemini → Telegram.

---

## 8. Локально (опционально)

`.dev.vars` рядом с `wrangler.toml` (как `.dev.vars.example`):

```text
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
TELEGRAM_LOG_CHAT_ID=
RENDERER_SECRET=
LLM_API_KEY=
```

Рендерер на localhost:

```text
RENDERER_BASE_URL=http://localhost:8000
```

в `.dev.vars` перебивает `[vars]` из toml.

```bash
npx wrangler d1 migrations apply volium --local
npx wrangler dev
```

Вебхук Telegram на localhost сам не придёт — нужен туннель (cloudflared) или `getUpdates`.

---

## 9. Повторить деплой после правок кода

```bash
cd apps/worker
npx wrangler deploy
```

Секреты и D1 заново не создаёшь. Миграции — только если появился новый файл в `migrations/`:

```bash
npx wrangler d1 migrations apply volium --remote
```

---

## Если что-то упало

| Симптом | Что смотреть |
| --- | --- |
| `whoami` просит login | шаг 1 |
| D1 `replace-me` | забыл вставить `database_id` |
| Telegram `/start` молчит | `getWebhookInfo`, секрет вебхука = секрету воркера |
| `forbidden` на вебхуке | `X-Telegram-Bot-Api-Secret-Token` ≠ `TELEGRAM_WEBHOOK_SECRET` |
| Картинки `localhost` | на Render `PUBLIC_BASE_URL` / `RENDER_EXTERNAL_URL` |
| 403 на `/render` | `RENDERER_SECRET` воркера ≠ секрету Render |
| Cron есть, в чат тихо | нет строки в `subscriptions` (не жал `/start` после вебхука) |
