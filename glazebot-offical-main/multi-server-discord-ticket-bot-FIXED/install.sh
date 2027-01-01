#!/usr/bin/env bash
# Installs Glaze Bot as a service on an Ubuntu/Debian VPS. Safe to run again.
set -euo pipefail

CODE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR=/var/lib/glazebot   # .env and the database live here, outside the code
SERVICE=glazebot

[ "$(id -u)" -eq 0 ] || { echo "Run this with sudo."; exit 1; }

node_ok() {
  command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]
}
if ! node_ok; then
  echo "Installing Node.js 22..."
  apt-get update
  apt-get install -y curl ca-certificates
  curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh
  apt-get install -y nodejs
  hash -r
fi

echo "Installing bot packages..."
(cd "$CODE_DIR" && npm install --omit=dev --no-audit --no-fund)

id "$SERVICE" >/dev/null 2>&1 || useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin "$SERVICE"
install -d -o "$SERVICE" -g "$SERVICE" -m 700 "$DATA_DIR"

if [ ! -f "$DATA_DIR/.env" ]; then
  CLIENT_ID=""
  DISCORD_TOKEN=""
  until [[ "$CLIENT_ID" =~ ^[0-9]{17,20}$ ]]; do
    read -rp "App ID (numbers only): " CLIENT_ID
  done
  while [ -z "$DISCORD_TOKEN" ]; do
    read -rsp "Bot token (hidden while you paste): " DISCORD_TOKEN
    echo
  done
  (umask 077; printf 'DISCORD_TOKEN=%s\nCLIENT_ID=%s\n' "$DISCORD_TOKEN" "$CLIENT_ID" > "$DATA_DIR/.env")
  chown "$SERVICE:$SERVICE" "$DATA_DIR/.env"
  echo "Saved $DATA_DIR/.env"
else
  echo "Keeping the existing $DATA_DIR/.env"
fi

cat > "/etc/systemd/system/$SERVICE.service" <<UNIT
[Unit]
Description=Glaze Bot
After=network-online.target
Wants=network-online.target

[Service]
User=$SERVICE
WorkingDirectory=$DATA_DIR
ExecStart=$(command -v node) "$CODE_DIR/src/index.js"
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "$SERVICE"
systemctl restart "$SERVICE"
echo "Started. See the logs with: journalctl -u $SERVICE -f"
