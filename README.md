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

## Current status

- [x] Project foundation
- [x] Offline command handler
- [x] Basic commands: menu, ping, info, runtime
- [x] Automated core tests
- [ ] AI integration
- [ ] Media tools
- [ ] Sticker tools
- [ ] Group moderation
- [ ] Database and settings
- [ ] WhatsApp adapter and pairing (final phase)

## Security

Never commit WhatsApp session files, API keys, passwords, or private tokens. Store secrets in environment variables and keep local .env files out of Git.
