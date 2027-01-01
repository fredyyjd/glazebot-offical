# Multi-Server Discord Ticket Bot

A Discord.js v14 ticket bot designed for many servers. **No GUILD_ID is required.**

## Features

- `/setup` interactive wizard
- Panel title and description
- Buttons or dropdown mode
- 1 required ticket option + up to 10 optional options
- Each option supports name, emoji, colour and optional category ID
- Transcript staff role
- 1–5 open tickets per user
- Automatically creates/reuses a private `ticket-transcripts` channel
- HTML transcripts when tickets close
- Private ticket channels
- Per-server configuration
- Every bot embed has the footer `dc in bio`
- Global `/setup` registration from the bot itself
- Railway-ready configuration

## GitHub / Railway layout

IMPORTANT: Upload the **contents** of this folder to the root of your GitHub repository. `package.json` must be visible on the repository's main page.

Correct:

```text
package.json
src/
railway.json
.env.example
.gitignore
README.md
```

Incorrect:

```text
discord-ticket-bot/
  package.json
  src/
```

inside another `discord-ticket-bot` folder in the repository.

## Environment variables

Only these are required:

```text
DISCORD_TOKEN=your_bot_token
CLIENT_ID=your_application_id
```

There is intentionally **no required GUILD_ID** because this bot is for multiple servers.

## Local run

Node.js 20+ is recommended.

```bash
npm install
npm start
```

The bot registers `/setup` globally when it logs in. Global slash-command registration can take a little while to appear after the first deployment.

## VPS (Ubuntu/Debian)

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/fredyyjd/glazebot-offical /opt/glazebot
sudo bash /opt/glazebot/multi-server-discord-ticket-bot-FIXED/install.sh
```

The installer asks for the app ID and bot token, writes `/var/lib/glazebot/.env`, and keeps the bot running with systemd. To update, run `sudo git -C /opt/glazebot pull` and then `install.sh` again.

## Railway

1. Create a Railway project.
2. Deploy the GitHub repository.
3. Add `DISCORD_TOKEN` and `CLIENT_ID` under Variables.
4. Railway uses `npm start` automatically via `railway.json`.
5. Wait for the deployment to become healthy.
6. Invite the bot with the required permissions.

Required Discord permissions include View Channels, Send Messages, Read Message History, Embed Links, Manage Channels, Manage Messages and Attach Files.

## Discord bot invite

Use OAuth2 URL Generator with:

- `bot`
- `applications.commands`

Give the bot the permissions listed above. The bot's highest role should be above the transcript staff role.
