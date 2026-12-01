# Prompt Proof

Edits prompts for current Claude models.

    npm install
    export ANTHROPIC_API_KEY=...
    npm start          # http://127.0.0.1:3000

- `engine.js` settings, optimizer prompt, reply parser and instant checks (shared by page and server)
- `page.html` the interface; `build.js` inlines the engine into `dist/`
- `server.js` streams from Claude Opus 5.5 so the API key never reaches the browser
- `npm test` checks the engine

Environment: `PORT`, `HOST` (default 127.0.0.1), `RATE_LIMIT` (calls per address per 10 minutes, default 20),
`BLIND_TEST=off` to disable the blind test. Before making it public, add sign-in and a spend limit on the key:
every visitor uses your key. Behind a proxy, all visitors share one rate limit unless you forward addresses.
