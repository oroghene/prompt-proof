// Inlines the engine and the starting example into one page. dist/page.html is the body-only
// version for publishing as an artifact; dist/index.html is the complete document for the server.
import fs from 'node:fs';
const SRC = `You are a helpful assistant. Write a good email to our customers about the price going up from $12 to $15 a month on March 1. You MUST be nice and NEVER sound corporate!!! Try to keep it short if possible. Think step by step. Don't mention competitors, don't apologize too much, and avoid jargon.`;
const esc = s => s.replace(/<\//g, '<\\/');
const sample = JSON.stringify({ src: SRC, text: fs.readFileSync('sample.txt', 'utf8').trim() }).replace(/</g, '\\u003c');
const page = fs.readFileSync('page.html', 'utf8')
  .replace('/*ENGINE*/', () => esc(fs.readFileSync('engine.js', 'utf8')))
  .replace('/*SAMPLE*/null', () => sample);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/page.html', page);
const [head, ...rest] = page.split('</style>');
fs.writeFileSync('dist/index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="description" content="Edits your prompt for current Claude models."><style>[hidden]{display:none!important}</style>${head}</style></head><body>${rest.join('</style>')}</body></html>`);
console.log('built dist/');
