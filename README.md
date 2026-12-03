# RAOUF-MD

A modular WhatsApp bot project built with Node.js.

## Development approach

RAOUF-MD is being developed offline-first. The command system can be tested without connecting a WhatsApp account. The WhatsApp adapter and pairing step will be added only in the final integration phase.

## Requirements

- Node.js 20 or newer
- npm

## Run

    npm start
    npm test
    npm run check

## Plugin system

Each built-in command is kept in its own file under `src/plugins/`. The explicit plugin registry in `src/plugins/index.js` loads those modules through `src/core/plugin-loader.js`. The loader validates command names, aliases, descriptions, and execute functions, and rejects duplicate names or aliases. Plugins can be disabled with `enabled: false`. No remote code or arbitrary directory scanning is used.

## Current status

- [x] Project foundation
- [x] Offline command handler
- [x] Modular plugin loader and built-in plugin registry
- [x] Basic commands: menu, ping, info, owner, runtime
- [x] Automated core and plugin-loader tests
- [ ] AI integration
- [ ] Media tools
- [ ] Sticker tools
- [ ] Group moderation
- [ ] Database and settings
- [ ] WhatsApp adapter and pairing (final phase)

## Security

Never commit WhatsApp session files, API keys, passwords, or private tokens. Store secrets in environment variables and keep local .env files out of Git.
