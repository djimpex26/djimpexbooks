// Runs the built robot against stand-ins for Gmail, Google AI and Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { robotSource } from '../scripts/build-mail-robot.mjs';

const CO = { name: 'D J IMPEX', gstin: '24ABDPH6793F1ZN', state: '24' };
const check = g => { const cs = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let s = 0; for (let i = 0; i < 14; i++) { const v = cs.indexOf(g[i]) * (i % 2 ? 2 : 1); s += Math.floor(v / 36) + v % 36; } return g + cs[(36 - s % 36) % 36]; };
const GST = check('24AAAAA1111A1Z'), MP = check('23BBBBB2222B1Z');
const party = (id, name, gstin, state) => ({ id, name, group: 'sc', gstin, state });
const bill = (o = {}) => { const tx = o.taxable ?? 1000, g = o.rate ?? 5, tax = tx * g / 100, inter = !!o.inter;
  return { doc_type: 'tax_invoice', seller: { name: o.name || 'Labelit', gstin: o.gstin ?? GST }, buyer: { name: 'D J Impex', gstin: CO.gstin }, invoice_no: o.no ?? '43', invoice_date: o.date || '2026-12-10', place_of_supply: '24',
    lines: [{ description: 'Labels', hsn: '5807', qty: 10, unit: 'PCS', rate: tx / 10, discount_pct: 0, taxable: tx, gst_rate: g }],
    totals: { taxable: tx, cgst: inter ? 0 : tax / 2, sgst: inter ? 0 : tax / 2, igst: inter ? tax : 0, round_off: 0, total: tx + tax }, unsure: [], ...o.over }; };

function world({ mails = [], books = [], answer, ai = true, auto = 'always' }) {
  const store = new Map([['REFRESH', 'r0'], ['CAUGHT_UP', ''], ['AUTO', auto], ...(ai ? [['GEMINI_KEY', 'k']] : [])]);
  const db = { records: new Map(), files: new Map() }; const calls = { ai: [], bad: [] };
  const rec = (col, id, data) => db.records.set(col + '/' + id, { col, id, data, deleted: false });
  rec('company', 'company', CO); rec('ledgers', 'P1', party('P1', 'Labelit', GST, '24')); rec('ledgers', 'P2', party('P2', 'Narbada', MP, '23')); books.forEach(v => rec('vouchers', v.id, v));
  const res = (code, body) => ({ getResponseCode: () => code, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body) });
  const fetch = (url, o = {}) => {
    const u = new URL(url), body = o.payload ? JSON.parse(o.payload) : null;
    if (u.hostname === 'generativelanguage.googleapis.com') {
      if (u.pathname.endsWith('/models')) return res(200, { models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash-image'].map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) });
      const model = /models\/([^:]+):/.exec(u.pathname)[1]; calls.ai.push(model);
      const out = answer(model, Buffer.from(body.contents[0].parts[0].inline_data.data, 'base64').toString());
      return typeof out === 'number' ? res(out, { error: { message: 'x' } }) : res(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ bills: out }) }] } }] }); }
    if (u.pathname.startsWith('/auth')) return res(200, { access_token: 'a', refresh_token: 'r1', expires_in: 3600 });
    if (o.headers?.Authorization !== 'Bearer a') return res(401, { message: 'JWT' });
    const t = u.pathname.endsWith('/records') ? 'records' : 'files';
    if (o.method === 'post') { const k = t === 'records' ? body.col + '/' + body.id : body.path; const had = db[t].has(k);
      if (/ignore-duplicates/.test(o.headers.Prefer) && had) return res(201, []); db[t].set(k, body); return res(201, [body]); }
    let list = [...db[t].values()]; const eq = u.searchParams.get('path'), mime = u.searchParams.get('mime');
    if (eq?.startsWith('eq.')) list = list.filter(f => f.path === eq.slice(3)); if (mime) list = list.filter(f => f.mime === mime.slice(3));
    return res(200, list.slice(+u.searchParams.get('offset') || 0)); };
  const msg = m => ({ getId: () => m.id, getDate: () => new Date((m.at || '2026-12-15') + 'T07:00:00Z'), getFrom: () => m.from || 'Neelkant Chopra <ncchopra27@gmail.com>', getSubject: () => 'bill',
    getHeader: () => m.spoof ? 'spf=fail; dmarc=fail' : 'dkim=pass header.i=@gmail.com; dmarc=pass', getAttachments: () => [{ getName: () => 'img.jpg', getContentType: () => 'image/jpeg', getBytes: () => Buffer.from(m.file || m.id) }] });
  const range = { getValue: () => 'x', setValue: () => range, setValues: v => { calls.log = v; return range; }, setFontWeight: () => range };
  const ctx = { console: { error() {} }, UrlFetchApp: { fetch }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => store.get(k) ?? null, setProperty: (k, v) => store.set(k, v), deleteProperty: k => store.delete(k) }) },
    GmailApp: { search: (q, from, n) => mails.slice(from, from + n).map(m => ({ getMessages: () => [msg(m)] })) },
    SpreadsheetApp: { getActive: () => ({ getSheetByName: () => ({ getRange: () => range, insertRowsAfter() {}, setFrozenRows() {} }) }) }, Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
    Utilities: { base64Encode: b => Buffer.from(b).toString('base64'), base64Decode: s => Buffer.from(s, 'base64'), DigestAlgorithm: { MD5: 1 }, computeDigest: (a, b) => crypto.createHash('md5').update(b).digest(), formatDate: d => d.toISOString().slice(0, 10) } };
  vm.createContext(ctx); vm.runInContext(robotSource(), ctx);
  const rows = () => Object.fromEntries([...db.files.values()].filter(f => f.mime === 'application/json').map(f => [f.path.slice(5, -5), JSON.parse(f.data)]));
  const vouchers = () => [...db.records.values()].filter(r => r.col === 'vouchers' && !r.deleted).map(r => r.data);
  return { run: () => vm.runInContext('runMail()', ctx), eval: s => vm.runInContext(s, ctx), rows, vouchers, calls, store, db, mails }; }
const old = (id, no, total, date = '2026-08-10') => ({ id, type: 'purchase', no: 'P/26-27/' + id, party: 'P1', supInv: no, supDate: date, date, fy: '26-27', seq: +id.replace(/\D/g, ''), tot: { total } });

test('a clear bill is posted once, balanced and numbered after the last one', () => {
  const w = world({ mails: [{ id: 'm1' }], books: [old('V46', '7', 500)], answer: () => [bill()] });
  w.run(); w.run();
  const v = w.vouchers().find(x => x.id === 'V-mail-m1-b1'); assert.ok(v); assert.equal(w.vouchers().length, 2);
  assert.equal(v.no, 'P/26-27/0047'); assert.equal(v.tot.total, 1050); assert.equal(v.tot.cgst, 25); assert.equal(v.supInv, '43');
  assert.equal(v.entries.reduce((a, e) => a + e.dr - e.cr, 0), 0); assert.equal(w.rows()['m1-b1'].status, 'posted'); assert.equal(w.calls.ai.length, 2); });
test('a bill from another state carries IGST', () => {
  const w = world({ mails: [{ id: 'm1' }], answer: () => [bill({ gstin: MP, name: 'Narbada', inter: true })] }); w.run();
  const v = w.vouchers()[0]; assert.equal(v.tot.igst, 50); assert.equal(v.tot.cgst, 0); });
test('bills already in the books are not posted again, however the number is written', () => {
  for (const no of ['043', 'LI/43/26-27', '43/2026-27', 'LI-43']) {
    const w = world({ mails: [{ id: 'm1', at: '2026-12-15' }], books: [old('V1', '43', 1050, '2026-12-10')], answer: () => [bill({ no })] }); w.run();
    assert.equal(w.vouchers().length, 1, no); assert.equal(w.rows()['m1-b1'].status, 'duplicate', no); } });
test('the same bill mailed twice is posted once', () => {
  const same = world({ mails: [{ id: 'm1', file: 'A' }, { id: 'm2', file: 'A' }], answer: () => [bill()] }); same.run();
  assert.equal(same.vouchers().length, 1); assert.equal(same.rows().m2.status, 'duplicate'); assert.equal(same.calls.ai.length, 2);
  const rescanned = world({ mails: [{ id: 'm1' }, { id: 'm2' }], answer: () => [bill()] }); rescanned.run();
  assert.equal(rescanned.vouchers().length, 1); assert.equal(rescanned.rows()['m2-b1'].status, 'review'); });
test('a same-number bill from another supplier or year is a different bill', () => {
  const w = world({ mails: [{ id: 'm1' }], books: [{ ...old('V1', '43', 1050), party: 'P2' }, { ...old('V2', '43', 900, '2026-02-10'), fy: '25-26' }], answer: () => [bill()] }); w.run(); assert.equal(w.vouchers().length, 3); });
const waits = (name, answer, re, mail = {}) => test('waits for a person: ' + name, () => {
  const w = world({ mails: [{ id: 'm1', ...mail }], answer: typeof answer === 'function' ? answer : () => [answer] }); w.run();
  const r = w.rows()['m1-b1']; assert.equal(w.vouchers().length, 0); assert.equal(r.status, 'review'); assert.match(r.reason, re); assert.equal(r.ready, false); });
waits('two readings differ', m => [bill({ no: /lite/.test(m) ? '43' : '48' })], /differ on bill number/);
waits('new supplier', bill({ gstin: check('24CCCCC3333C1Z'), name: 'Fresh Co' }), /New supplier/);
waits('GSTIN misread', bill({ gstin: GST.slice(0, 14) + (GST[14] === '1' ? '2' : '1') }), /not valid/);
waits('total does not tally', bill({ over: { totals: { taxable: 1000, cgst: 25, sgst: 25, igst: 0, total: 1150 } } }), /the bill says 1150/);
waits('billed to someone else', bill({ over: { buyer: { name: 'Other Traders', gstin: MP } } }), /not clearly billed/);
waits('no bill number', bill({ no: '' }), /No bill number/);
waits('no date', bill({ over: { invoice_date: '' } }), /No bill date/);
waits('very old bill', bill({ date: '2026-05-01' }), /much older/);
waits('forged sender', bill(), /could not confirm/, { spoof: true });
waits('older mail, bill missing from the books', bill({ date: '2026-11-10' }), /older bill is not in the books/, { at: '2026-11-20' });
test('a challan or purchase order is not posted', () => { const w = world({ mails: [{ id: 'm1' }], answer: () => [bill({ over: { doc_type: 'purchase_order' } })] }); w.run(); assert.equal(w.vouchers().length, 0); assert.equal(w.rows()['m1-b1'].status, 'ignored'); });
test('mail from anyone else is never read', () => { const w = world({ mails: [{ id: 'm1', from: 'x@evil.com' }], answer: () => [bill()] }); w.run(); assert.equal(w.calls.ai.length, 0); });
test('posting alone starts only after enough bills match the books', () => {
  const nos = [...Array(20)].map((_, i) => 100 + i); const books = nos.map((n, i) => old('V' + (i + 1), String(n), 1050 + i, '2026-08-10'));
  const mails = [{ id: 'new', file: 'new' }, ...nos.map(n => ({ id: 'o' + n, at: '2026-08-12', file: String(n) }))];
  const answer = (m, f) => [f === 'new' ? bill() : bill({ no: f, date: '2026-08-10', taxable: 1000, over: { totals: { taxable: 1000, cgst: 25, sgst: 25, igst: 0, round_off: 0, total: 1050 } } })];
  const few = world({ mails: mails.slice(0, 11), books: books.map(b => ({ ...b, tot: { total: 1050 } })), auto: 'auto', answer }); few.run();
  assert.equal(few.vouchers().length, 20); assert.equal(few.rows()['new-b1'].ready, true);
  few.mails.push(...mails.slice(11)); few.store.delete('CAUGHT_UP'); few.run(); assert.equal(few.vouchers().length, 21); assert.equal(few.rows()['new-b1'].status, 'posted');
  const wrong = world({ mails, books: books.map((b, i) => ({ ...b, tot: { total: i ? 1050 : 999 } })), auto: 'auto', answer }); wrong.run();
  assert.equal(wrong.vouchers().length, 20); assert.equal(JSON.parse(wrong.db.files.get('mail/_status.json').data).trust.bad, 1); });
test('when the free limit is used up the mail waits and is read later', () => {
  let full = true; const w = world({ mails: [{ id: 'm1' }], answer: () => full ? 429 : [bill()] }); w.run();
  assert.equal(w.rows().m1.status, 'pending'); assert.equal(w.vouchers().length, 0); full = false; for (const k of [...w.store.keys()]) if (k.startsWith('REST_')) w.store.delete(k); w.eval('for(const k in REST)delete REST[k]'); w.run(); assert.equal(w.vouchers().length, 1); });
test('a retired model is skipped', () => { const w = world({ mails: [{ id: 'm1' }], answer: m => m === 'gemini-3.8-flash' ? 404 : [bill()] }); w.run(); assert.equal(w.vouchers().length, 1); });
test('an unreadable file is given to a person after three tries and does not block others', () => {
  const w = world({ mails: [{ id: 'bad' }, { id: 'good' }], answer: (m, f) => f === 'bad' ? 400 : [bill()] }); w.run(); assert.equal(w.vouchers().length, 1); w.store.delete('CAUGHT_UP'); w.run(); w.run(); assert.equal(w.rows().bad.status, 'failed'); assert.equal(w.rows().bad.files.length, 1); });
test('without an AI key new bills are left for the phone and old mail is not copied', () => {
  const w = world({ mails: [{ id: 'n' }, { id: 'o', at: '2026-08-01' }], ai: false, answer: () => [] }); w.run(); assert.equal(w.rows().n.status, 'failed'); assert.equal(w.rows().n.files.length, 1); assert.equal(w.rows().o.status, 'ignored'); assert.equal(w.db.files.has('mail/o/1-img.jpg'), false); });
test('a posted bill deleted by a person stays deleted', () => {
  const w = world({ mails: [{ id: 'm1' }], answer: () => [bill()] }); w.run(); w.db.records.get('vouchers/V-mail-m1-b1').deleted = true; w.run(); assert.equal(w.vouchers().length, 0);
  w.db.files.delete('mail/m1.json'); w.db.files.delete('mail/m1-b1.json'); w.run(); assert.equal(w.vouchers().length, 0); });
test('two bills in one mail are both posted', () => { const w = world({ mails: [{ id: 'm1' }], answer: () => [bill(), bill({ no: '44', taxable: 2000 })] }); w.run(); assert.deepEqual(w.vouchers().map(v => v.no), ['P/26-27/0001', 'P/26-27/0002']); });
test('bills without GST need quantity x rate to prove the total', () => {
  const w = world({ mails: [{ id: 'm1' }], answer: () => [bill({ gstin: '', rate: 0 })] }); w.run(); assert.equal(w.vouchers()[0].tot.total, 1000); });
