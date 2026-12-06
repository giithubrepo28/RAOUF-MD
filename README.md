# RAOUF-MD

A modular WhatsApp bot project built with Node.js. The project is developed offline-first so its core can be tested before connecting a WhatsApp account.

## Requirements and commands

- Node.js 20 or newer
- `npm start` — start the offline development core
- `npm test` — run automated tests
- `npm run check` — syntax-check project modules

## Continuous integration

GitHub Actions runs `npm test` and `npm run check` on Node.js 20 and 22 for pushes and pull requests targeting `main` or `integration/**`. A pull request is not considered validated until both matrix jobs pass.

## Architecture

- `src/core/command-handler.js` parses commands, checks permissions and cooldowns, and optionally enforces bot-command mutes.
- `src/core/plugin-loader.js` validates plugin definitions and prevents duplicate command names and aliases.
- `src/core/permissions.js` provides user/admin/owner role checks. Elevated roles must come from trusted adapter-side metadata.
- `src/core/cooldown.js` provides bounded per-sender cooldown storage.
- `src/core/moderation.js` provides anti-link detection and a bounded spam guard.
- `src/services/group-moderation.js` combines group settings with anti-link and anti-spam decisions and records automatic warnings.
- `src/services/warning-store.js` persists bounded per-member warning histories.
- `src/services/group-admin-actions.js` stores bot-managed ban/mute lists and delegates participant removal to an injected WhatsApp adapter.
- `src/services/whatsapp-group-adapter.js` connects moderation actions to the active Baileys socket and verifies that the bot is a group admin before removing a member.
- `src/plugins/group-admin.js` provides admin-only `.kick`, `.ban`, `.unban`, `.mute`, and `.unmute` commands. Targets are accepted only from trusted `mentionedUserId` metadata.
- `src/plugins/` contains built-in commands; no remote or arbitrary plugin code is executed.
- `src/services/ai-client.js` provides optional OpenAI-compatible chat-completions integration.
- `src/services/media-provider-registry.js` validates public HTTPS URLs and routes only exact configured hosts to explicitly registered provider adapters.
- `src/plugins/download.js` adds `.download` / `.dl`; it reports unsupported providers clearly instead of pretending to download media.
- `src/services/sticker.js` converts images to 512x512 WebP stickers (`.sticker`) and stickers back to PNG (`.toimg`) with sharp; URL input goes through the same SSRF-safe validation as the media registry (public HTTPS only, 5 MB cap, 15s timeout).
- `src/services/reminder.js` provides bounded in-memory reminders (`.remind`, max 5 per sender per chat, max 24h); the bridge delivers them while connected, and they are lost on restart.
- `src/services/quotes.js` holds the built-in quote list for `.quote`; `src/plugins/dice.js` adds `.dice` rolls.
- `src/core/permissions.js` provides user/admin/owner role checks and owner-number matching (`BOT_OWNER_NUMBER`). Elevated roles must come from trusted adapter-side metadata.
- `src/services/health-server.js` is a minimal HTTP health endpoint, started only when `PORT` is set (for hosts like Render that require the process to bind a port).
- `src/storage/` provides JSON persistence and user/group settings.

## Group admin command behavior and limitations

- `.kick @member` uses the live Baileys adapter to remove the exact mentioned member. The bot must be a group admin, and the target must be a current non-admin participant.
- `.ban @member` adds the member to a persistent bot-managed ban list, attempts immediate removal, and automatically attempts removal again when WhatsApp reports that the banned member joined the group.
- `.unban @member` removes the member from the bot-managed ban list.
- `.mute @member` adds the member to a persistent bot-command restriction list. The offline command handler checks this list for ordinary users in groups. This is not a WhatsApp-wide mute and does not stop the person sending messages in WhatsApp.
- `.unmute @member` removes the bot-command restriction.
- All commands require admin permission, group context, and a trusted mentioned member ID. Self-targeting and targeting another admin/owner are rejected by the command plugin.
- Live WhatsApp messaging and participant removal are available only when the Baileys client is explicitly enabled and the bot is a group admin. Bot-managed mute only blocks bot commands; it does not stop ordinary WhatsApp messages.

Group settings are managed with `.groupsettings`, `.groupsettings antilink on|off`, and `.groupsettings antispam on|off`. Warning commands are `.warn @member reason`, `.warnings @member`, and `.resetwarn @member`.

## Stickers

`.sticker` turns a replied image (or an image link) into a 512x512 WebP sticker; `.toimg` turns a replied sticker (or image link) back into a PNG image.

```text
.sticker https://example.com/photo.jpg
.toimg
```

- Images are resized with sharp (`fit: contain` on a transparent 512x512 canvas).
- URL input must be a public HTTPS image link (same SSRF guards as `.download`): private/local hosts are rejected, non-image content is rejected, input is capped at 5 MB, and fetching times out after 15 seconds.
- Replying to an image needs the live WhatsApp connection: the client downloads the quoted image through Baileys and passes the bytes to the command. In offline mode only links work.

## Owner configuration

Set the owner's phone number(s) so owner-only commands actually enforce ownership:

```bash
BOT_OWNER_NUMBER=923001234567,923001234568
```

- Digits only, comma-separated, at most 10 numbers. `BOT_OWNER_JID` (exact JID, for example `923001234567@s.whatsapp.net`) is an alternative.
- The owner role is granted in every chat, including private chats, and a mentioned owner cannot be targeted by group-admin commands (`.kick`, `.ban`, ...).
- `.owner` shows whether an owner is configured; it never prints the numbers.

## Utility commands

- `.quote` — a random motivational quote; `.quote 3` shows quote number 3 (1–12).
- `.dice` — roll a die; `.dice 20` rolls 1d20, `.dice 2d6` rolls two six-sided dice (up to 10 dice, up to 100 sides).
- `.remind 10m <text>` — set a reminder (time as `10s`, `5m`, `2h`, or `1d`, max 24h). `.remind list` shows your reminders, `.remind cancel <number>` removes one, `.reminders` is a shortcut for the list. At most 5 reminders per sender per chat. Reminders are in-memory only: they are lost on restart and are delivered only while the bot is connected.

## Deployment

### Termux (recommended — free, always on while the phone is on)

```bash
pkg install nodejs git
git clone https://github.com/giithubrepo28/RAOUF-MD.git
cd RAOUF-MD
npm ci --no-audit --no-fund
BOT_WHATSAPP_ENABLED=true BOT_OWNER_NUMBER=923001234567 npm start
```

Keep the phone charged and disable battery optimization for Termux so Android does not kill the bot. The session in `auth_info/` persists on the phone.

### Docker

```bash
docker build -t raouf-md .
docker run -v raouf-auth:/app/auth_info -e BOT_WHATSAPP_ENABLED=true -e BOT_OWNER_NUMBER=923001234567 raouf-md
```

Mount `auth_info/` as a volume so the QR scan survives container restarts. The image is Node 20 on Debian slim with production dependencies only.

### Render (free-tier fallback)

`render.yaml` deploys the bot as a free web service (`npm ci`, then `npm start`). Render sets `PORT` automatically and the bot answers it with a minimal health endpoint. Free-tier limits apply: the service sleeps after 15 minutes idle and has no persistent disk, so the WhatsApp session is lost on restart and the QR code must be scanned again. Set `BOT_OWNER_NUMBER` in the Render dashboard (it is marked `sync: false` so it is not stored in the repo).

## Optional AI setup

Configure `AI_API_URL`, `AI_API_KEY`, and `AI_MODEL` in a private environment. The example values are placeholders, not a working service. Use an authorized provider; usage may incur charges and free access is not guaranteed. Never commit API keys.

## Current status

- [x] Offline project foundation, command handler, and plugin loader
- [x] Menu, Ping, Owner, Info, Runtime, and optional AI command
- [x] Role-based permissions and cooldown foundation
- [x] JSON persistence and group settings
- [x] Anti-link and anti-spam decision foundations
- [x] Persistent warning system and automatic moderation warnings
- [x] Admin kick/ban/unban/mute/unmute command framework with live Baileys participant-removal adapter
- [x] Automatic removal attempts for banned members on group participant-add events
- [x] Safe media provider registry, HTTPS URL validation, exact-host routing, and `.download` command foundation
- [ ] Live authorized media download provider adapters (YouTube link/search resolution is on the separate `integration/live-media-downloads` branch, PR #8)
- [x] Sticker creation and conversion
- [x] Additional utility and information commands
- [x] Owner-number configuration (`BOT_OWNER_NUMBER`) wired into role checks
- [x] Deployment config: Dockerfile, .dockerignore, render.yaml
- [x] WhatsApp message bridge foundation with inbound command routing, group/private identity, quoted replies, QR/update callbacks, and injectable role resolution
- [x] Opt-in Baileys connection client with multi-file session storage, terminal QR rendering, credential persistence, and reconnect handling
- [x] Live kick and immediate ban-removal actions wired to the Baileys socket


## Live WhatsApp connection (Baileys)

The live connection is opt-in. Install dependencies first:

```bash
npm install
```

On Windows PowerShell:

```powershell
$env:BOT_WHATSAPP_ENABLED = "true"
npm start
```

On macOS/Linux:

```bash
BOT_WHATSAPP_ENABLED=true npm start
```

When the QR appears, open WhatsApp on your phone, go to **Linked devices**, and scan it. The local session is stored in `auth_info/` by default (ignored by Git). To choose another private folder, set `BOT_WHATSAPP_AUTH_DIR`. Never upload that folder or share its contents.

Optional: set `BOT_OWNER_JID` to the owner's exact WhatsApp JID (for example, `923001234567@s.whatsapp.net`) to grant the owner role. Group admin roles are read from WhatsApp group metadata. Keep the bot's linked session private and use it only for permitted, non-spam automation.

Without `BOT_WHATSAPP_ENABLED=true`, `npm start` remains in offline development mode. This project uses the community-maintained Baileys WhatsApp Web library; it is not an official WhatsApp API integration. WhatsApp may change its web protocol, and the library may stop working until updated.

## Security

Never commit WhatsApp session files, API keys, passwords, or private tokens. Use environment variables for secrets. Use only authorized APIs and respect provider terms, rate limits, privacy, and copyright. WhatsApp connection is opt-in and must be enabled explicitly. Protect the local authentication folder as a credential.
