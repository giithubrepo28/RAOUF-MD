# RAOUF-MD

A modular WhatsApp bot project built with Node.js, designed offline-first so its core can be developed and tested before connecting a WhatsApp account.

## Requirements and commands

- Node.js 20 or newer
- `npm start` — start the offline development core
- `npm test` — run automated tests
- `npm run check` — syntax-check project modules

## Architecture

- `src/core/command-handler.js` parses and dispatches commands, enforces basic input limits, and handles failures safely.
- `src/core/plugin-loader.js` validates plugin definitions, permission levels, cooldown values, and prevents duplicate command names and aliases.
- `src/core/permissions.js` provides reusable user/admin/owner role checks. Elevated roles must come from trusted adapter-side identity checks; message text must never be used to assign a role.
- `src/core/cooldown.js` provides bounded per-sender cooldown storage to reduce command spam. The WhatsApp adapter must pass a stable sender ID for per-user enforcement.
- `src/core/moderation.js` provides a testable anti-link decision and bounded per-sender spam guard; message deletion and moderation actions require the future WhatsApp adapter.
- `src/plugins/group-settings.js` exposes admin-only group settings for anti-link and anti-spam, backed by the JSON settings store.\n- `src/services/warning-store.js` persists bounded per-member warning histories per group; `src/plugins/warnings.js` adds admin-only `.warn`, `.warnings`, and `.resetwarn` commands. Targets are resolved only from trusted adapter mention metadata.\n- `src/services/group-moderation.js` combines saved group toggles with anti-link and anti-spam checks, then records automatic warnings and returns a moderation decision for the future adapter.
- `src/plugins/` contains one built-in command per file. The registry is explicit; the bot does not download or execute remote plugins.
- `src/services/ai-client.js` provides optional OpenAI-compatible chat-completions integration using Node's built-in fetch.
- `src/storage/json-store.js` provides dependency-free JSON persistence with atomic file replacement, serialized updates, validation, and defensive copies.
- `src/storage/settings-store.js` stores separate user and group preferences with a schema version.

## AI setup (optional)

Copy `.env.example` to a private `.env` file in your local environment and fill in `AI_API_URL`, `AI_API_KEY`, and `AI_MODEL` using credentials from a provider you are authorized to use. The example values are placeholders, not a working service. The AI client requires HTTPS except for localhost development, limits prompts to 4,000 characters, and times out requests after 30 seconds. Never commit `.env` or real API keys. AI usage may incur provider charges; free access is not guaranteed.

Use `.ai your question` or `.ask your question` after configuring a compatible provider. Without configuration, other offline commands continue to work.

## Current status

- [x] Project foundation and offline command handler
- [x] Modular plugin loader and built-in command plugins
- [x] Optional configurable AI client and command
- [x] Role-based command permission foundation
- [x] Bounded per-sender command cooldown foundation
- [x] Automated command, plugin-loader, and AI-client tests
- [ ] Media tools and download provider adapters
- [ ] Sticker tools
- [x] Anti-link detection and bounded in-memory anti-spam guard foundations
- [x] Admin-only group settings command for anti-link and anti-spam toggles\n- [x] Persistent group warning system and admin warning commands\n- [x] Integrated anti-link/anti-spam decision service with automatic warning records
- [x] Atomic JSON persistence and user/group settings foundation
- [ ] WhatsApp adapter and pairing (final phase)

## Group moderation settings

Use `.groupsettings` to view the current group's moderation toggles, or `.groupsettings antilink on|off` and `.groupsettings antispam on|off` to change them. The command requires an adapter-supplied admin role and group ID. Use `.warn @member reason`, `.warnings @member`, and `.resetwarn @member` for warning management. The future adapter must supply a trusted `mentionedUserId`; arbitrary text is never treated as a verified member identity. The integrated moderation service now returns block decisions and records warnings, but it does not itself delete WhatsApp messages, mute, kick, or ban members. Those actions require the future WhatsApp adapter.

## Persistent settings

The storage layer uses only Node.js built-ins. Create a settings store with a private data-file path and call `setUser`, `getUser`, `setGroup`, or `getGroup`. The first read uses defaults when the file is absent; malformed or invalid stored data is surfaced as an error rather than silently overwritten. Keep the data directory out of Git and never store WhatsApp session credentials or API keys in settings.

## Security and reliability

Never commit WhatsApp session files, API keys, passwords, or private tokens. Store secrets in environment variables. Use only authorized APIs and respect provider terms, rate limits, privacy, and copyright. The WhatsApp connection remains intentionally disabled until the final integration phase.
