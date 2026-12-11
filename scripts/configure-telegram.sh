#!/usr/bin/env bash
# Configure Gemini et Telegram Webhook sur le serveur.
# Les quatre secrets sont lus depuis stdin, jamais depuis les arguments.

set -euo pipefail

. "$(dirname "$(readlink -f "$0")")/lib/common.sh"

[[ $EUID -eq 0 ]] || die "à exécuter en root (sudo)" 2
[[ -w "$APP_ENV_FILE" ]] || die "$APP_ENV_FILE absent : lancez d'abord install.sh"
[[ ! -t 0 ]] || die "les secrets doivent être transmis sur stdin"

IFS= read -r GEMINI_API_KEY || die "GEMINI_API_KEY absente"
IFS= read -r TELEGRAM_BOT_TOKEN || die "TELEGRAM_BOT_TOKEN absent"
IFS= read -r TELEGRAM_CHAT_ID || die "TELEGRAM_CHAT_ID absent"
IFS= read -r TELEGRAM_WEBHOOK_SECRET || die "TELEGRAM_WEBHOOK_SECRET absent"

[[ -n "$GEMINI_API_KEY" ]] || die "GEMINI_API_KEY vide"
[[ "$TELEGRAM_BOT_TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]] || die "TELEGRAM_BOT_TOKEN invalide"
[[ "$TELEGRAM_CHAT_ID" =~ ^-?[0-9]+$ ]] || die "TELEGRAM_CHAT_ID invalide"
[[ "$TELEGRAM_WEBHOOK_SECRET" =~ ^[A-Za-z0-9_-]{1,256}$ ]] || die "TELEGRAM_WEBHOOK_SECRET invalide"

set_env() {
    local key="$1" value="$2" tmp
    tmp="$(mktemp)"
    grep -vE "^${key}=" "$APP_ENV_FILE" > "$tmp" || true
    printf '%s=%s\n' "$key" "$value" >> "$tmp"
    cat "$tmp" > "$APP_ENV_FILE"
    rm -f "$tmp"
}

set_env GEMINI_API_KEY "$GEMINI_API_KEY"
set_env TELEGRAM_BOT_TOKEN "$TELEGRAM_BOT_TOKEN"
set_env TELEGRAM_CHAT_ID "$TELEGRAM_CHAT_ID"
set_env TELEGRAM_WEBHOOK_SECRET "$TELEGRAM_WEBHOOK_SECRET"
set_env TELEGRAM_POLLING_ENABLED "false"

unset GEMINI_API_KEY TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID TELEGRAM_WEBHOOK_SECRET

systemctl restart "$SERVICE_NAME"

healthy=0
for _ in $(seq 1 30); do
    if curl -fsS --max-time 3 http://127.0.0.1:5001/health >/dev/null 2>&1; then
        healthy=1
        break
    fi
    sleep 2
done

[[ "$healthy" == 1 ]] || die "Le backend ne répond pas après le redémarrage." 1

log "Backend redémarré et contrôle de santé réussi."
log "Configuration Gemini et Telegram enregistrée dans $APP_ENV_FILE."
log "Polling Telegram désactivé."
