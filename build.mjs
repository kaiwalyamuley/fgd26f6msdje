// Encrypts private/content.json and the photos it uses into data/.
// Usage (PowerShell):  $env:LOVE_PASSWORD = "your secret"; node build.mjs
// Only the encrypted files in data/ are published. private/ never leaves this computer.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';

const password = process.env.LOVE_PASSWORD;
if (!password) { console.error('Set LOVE_PASSWORD first.'); process.exit(1); }

const ITER = 310000;
const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);

async function seal(bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return out;
}

const content = JSON.parse(await readFile('private/content.json', 'utf8'));
const meta = JSON.parse(await readFile('private/photos/_meta.json', 'utf8'));
const dims = Object.fromEntries(meta.map(m => [m.file.replace('.jpg', ''), [m.w, m.h]]));

const used = new Set([content.heroPhoto, content.finalePhoto, content.scratch?.photo, ...content.chapters.flatMap(c => c.photos), ...content.gallery]);
content.dims = {};
for (const id of used) { if (!dims[id]) throw new Error('Unknown photo ' + id); content.dims[id] = dims[id]; }

await rm('data', { recursive: true, force: true });
await mkdir('data/p', { recursive: true });
await writeFile('data/salt.json', JSON.stringify({ salt: Buffer.from(salt).toString('base64'), iter: ITER, v: Date.now().toString(36) }));
await writeFile('data/content.bin', await seal(enc.encode(JSON.stringify(content))));
let total = 0;
for (const id of used) {
  const b = await seal(await readFile(`private/photos/${id}.jpg`));
  total += b.length;
  await writeFile(`data/p/${id}.bin`, b);
}
console.log(`Encrypted content + ${used.size} photos (${(total / 1e6).toFixed(1)} MB).`);
