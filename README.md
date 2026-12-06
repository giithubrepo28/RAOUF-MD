# RAOUF-MD

A modular WhatsApp bot project built with Node.js. The project is developed offline-first so its core can be tested before connecting a WhatsApp account.

## Requirements and commands

- Node.js 20 or newer
- `npm start` — start the offline development core
- `npm test` — run automated tests
- `npm run check` — syntax-check project modules
- `npm run sync` — safely pull the tracked branch, run syntax checks and tests, then push existing local commits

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
- `src/services/media/youtube-provider.js` resolves public YouTube videos (watch, Shorts, embed, music, youtu.be links) and search queries to verified video info with a 15-second provider timeout. It never downloads media bytes.
- `src/services/media-providers.js` builds the default registry with the YouTube provider wired in; `index.js` attaches the registry to every command context.
- `src/plugins/download.js` adds `.download` / `.dl`; it resolves YouTube links and search words and reports unsupported providers clearly instead of pretending to download media.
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

## Media downloads (.download)

- `.download <YouTube link>` resolves a public YouTube video (watch, Shorts, embed, music, or youtu.be link) and replies with its title, channel, duration, view count, and canonical watch link.
- `.download <search words>` searches YouTube and resolves the top matching video. Search words are limited to 100 characters.
- Only `youtube.com`, `www.youtube.com`, `youtu.be`, and `music.youtube.com` are supported. Other websites, playlists, channels, and private/local URLs are rejected with a clear message.
- No media files are downloaded or sent: the bot only resolves public video metadata through the free `yt-search` library (no API key, no paid service). YouTube may change its pages and break resolution until the library is updated.
- Every provider call has a 15-second timeout so a hung request cannot block the bot.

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
- [x] Live YouTube link/search resolution for `.download` — public video title, channel, duration, views, and watch link; no media files are downloaded
- [ ] Sticker creation and conversion
- [x] Safe arithmetic calculator command (`.calc` / `.calculate`) with bounded parsing and no `eval`
- [ ] Additional utility and information commands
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
Never commit WhatsApp session files, API keys, passwords, or private tokens. Use environment variables for secrets. Use only authorized APIs and respect provider terms, rate limits, privacy, and copyright. WhatsApp connection and pairing remain disabled until the final integration phase.

## One-command GitHub sync

From the repository folder in VS Code, open **Terminal → New Terminal** and run:

```bash
npm run sync
```

The command checks that the current branch has an upstream and that the working tree is clean, pulls with fast-forward-only behavior, runs `npm run check` and `npm test`, and pushes already-committed local commits only if every check passes. It does not create commits or push uncommitted files. If you have edits, commit or stash them first; if the branch has no upstream, follow the command's printed `git push -u origin <branch>` instruction. A rejected push or failed test stops the workflow without forcing changes.
