import { access, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
for (const file of ['public/index.html', 'public/styles.css', 'public/app.js', 'public/ble.js', 'public/protocol.js', 'public/fonts/manrope.ttf', 'public/fonts/cormorant.ttf']) await access(file);
for (const file of ['public/app.js', 'public/ble.js', 'public/protocol.js']) execFileSync(process.execPath, ['--check', file]);
JSON.parse(await readFile('vercel.json', 'utf8'));
console.log('Static app, Bluetooth modules, fonts, and Vercel configuration checked.');
