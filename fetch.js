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
  if (fs.existsSync('data.json')) data = JSON.parse(fs.readFileSync('data.json', 'utf8'));
  const from = data.until || '';
  const now = weekOf(Date.now());

  const iraq = (await call('country.getAllCountries', {})).find(c => c.name === 'Iraq');
  if (!iraq) throw new Error('Iraq not found');

  const fresh = { [now]: {} };
  let cursor, pages = 0;
  do {
    const d = await call('transaction.getPaginatedTransactions',
      { countryId: iraq._id, transactionType: 'donation', limit: 100, ...(cursor && { cursor }) });
    for (const t of d.items) {
      const w = weekOf(t.createdAt);
      if (w < from || t.sellerCountryId !== iraq._id || !t.buyerId) continue;
      const u = (fresh[w] ??= {})[t.buyerId] ??= [0, 0, 0];
      u[0] = +(u[0] + (t.money || 0)).toFixed(3);
      u[1]++;
      u[2] |= 1 << local(t.createdAt).getUTCDay();
    }
    cursor = d.nextCursor;
    if (d.items.some(t => weekOf(t.createdAt) < from)) cursor = null;
    if (++pages % 25 === 0) console.log('pages', pages);
    if (cursor && pages >= 5000) throw new Error('history too long');
    await wait(300);
  } while (cursor);
  Object.assign(data.weeks, fresh);

  const ids = new Set(Object.keys(fresh[now]));
  for (const week of Object.values(data.weeks))
    for (const id of Object.keys(week)) if (!data.users[id]) ids.add(id);
  for (const id of ids) {
    try {
      const p = await call('user.getUserLite', { userId: id });
      data.users[id] = [p.username, p.leveling?.level ?? null, p.avatarUrl || ''];
    } catch (e) { console.log(id, e.message); }
    await wait(300);
  }

  data.until = now;
  data.updated = new Date().toISOString();
  fs.writeFileSync('data.json', JSON.stringify(data));
  console.log('done, pages', pages, 'users', Object.keys(data.users).length);
}

main().catch(e => { console.error(e.message); process.exit(1); });
