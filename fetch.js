// يجمع تبرعات العراق من Era War ويحفظها في data.json
const fs = require('fs');
const API = 'https://api2.warera.io/trpc/';
const TOKEN = (process.env.WARERA_TOKEN || '').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));

async function call(name, input) {
  const headers = { 'Content-Type': 'application/json' };
  if (TOKEN) headers['X-API-Key'] = TOKEN;
  for (let i = 0; i < 8; i++) {
    const r = await fetch(API + name, { method: 'POST', headers, body: JSON.stringify(input) });
    if (r.status === 429) { await wait(20000); continue; }
    if (!r.ok) throw new Error(name + ': HTTP ' + r.status);
    return (await r.json()).result.data;
  }
  throw new Error(name + ': rate limit');
}

// توقيت بغداد، والأسبوع من السبت للجمعة
const local = t => new Date(new Date(t).getTime() + 3 * 3600e3);
function weekOf(t) {
  const d = local(t);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 1) % 7);
  return d.toISOString().slice(0, 10);
}

async function main() {
  let data = { weeks: {}, users: {} };
  if (fs.existsSync('data.json')) data = JSON.parse(fs.readFileSync('data.js
