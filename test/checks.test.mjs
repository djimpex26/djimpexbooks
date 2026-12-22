// Rules in src/checks.js. Run with: npm test
import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../src/checks.js');

const G1 = '24AAACC1206D1ZM';
function checkDigit(g14) { // builds a valid GSTIN from its first 14 characters
  const cs = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let s = 0;
  for (let i = 0; i < 14; i++) { const v = cs.indexOf(g14[i]) * (i % 2 ? 2 : 1); s += Math.floor(v / 36) + v % 36; }
  return g14 + cs[(36 - s % 36) % 36];
}
const GA = checkDigit('24ABCDE1234F1Z'), GB = checkDigit('24PQRSX5678K1Z'), GM = checkDigit('23LMNOP4321Q1Z');
let n = 0;
function bill(o = {}) {
  const t = o.taxable ?? 1000, inter = !!o.igst, tax = t * 0.05;
  const l = { name: 'Fabric', hsn: '6006', unit: 'KG', qty: 1, rate: t, disc: 0, gst: 5, taxable: t, cgst: inter ? 0 : tax / 2, sgst: inter ? 0 : tax / 2, igst: inter ? tax : 0 };
  const total = t + tax, id = 'V' + (++n);
  const E = [{ l: o.party || 'A', dr: 0, cr: total }, { l: 'L-pur', dr: t, cr: 0 }];
  if (inter) E.push({ l: 'L-iigst', dr: tax, cr: 0 }); else E.push({ l: 'L-icgst', dr: tax / 2, cr: 0 }, { l: 'L-isgst', dr: tax / 2, cr: 0 });
  return { id, type: 'purchase', no: 'P/26-27/' + String(n).padStart(4, '0'), date: '2026-06-10', supDate: '2026-06-10', supInv: 'B' + n, party: 'A', pos: inter ? '97' : '24', fy: '26-27', seq: n, created: n, lines: [l], entries: E, tot: { taxable: t, cgst: l.cgst, sgst: l.sgst, igst: l.igst, total, round: 0 }, ...o };
}
function pay(o) { const id = 'V' + (++n); return { id, type: 'payment', no: 'PY/26-27/' + n, date: '2026-07-01', account: 'L-cash', party: 'A', rows: [{ l: 'A', amt: o.amt }], entries: [{ l: 'L-cash', dr: 0, cr: o.amt }, { l: 'A', dr: o.amt, cr: 0, ref: o.ref || '' }], tot: { total: o.amt }, created: n, ...o }; }
const led = (id, name, group, x = {}) => ({ id, name, group, op: 0, opType: 'Dr', ...x });
function books(vs, x = {}) {
  const ls = [led('A', 'Alpha Textiles', 'sc', { gstin: GA, state: '24' }), led('B', 'Beta Labels', 'sc', { gstin: GB, state: '24' }), led('M', 'Narbada Knit', 'sc', { gstin: GM, state: '23' }),
    led('L-pur', 'Purchase', 'pur'), led('L-icgst', 'Input CGST', 'dt'), led('L-isgst', 'Input SGST', 'dt'), led('L-iigst', 'Input IGST', 'dt'), led('L-cash', 'Cash', 'cash', { op: 1e7 }), led('L-cap', 'Capital', 'cap', { op: 1e7, opType: 'Cr' }), ...(x.ledgers || [])];
  return { company: { state: '24', gstin: G1 }, ledgers: Object.fromEntries(ls.map(l => [l.id, l])), items: x.items || {}, vouchers: Object.fromEntries(vs.map(v => [v.id, v])) };
}
const run = (b, o) => C.run(b, { today: '2026-12-22', ...o });
const rules = (b, o) => run(b, o).map(f => f.rule);

test('clean books give no findings', () => assert.deepEqual(rules(books([bill(), bill({ taxable: 2000 }), bill({ party: 'M', igst: true, taxable: 3000 })])), []));
test('same party and bill number is a repeat, with punctuation and zeros ignored', () => {
  const f = run(books([bill({ supInv: 'AT/043' }), bill({ supInv: 'at-43', date: '2026-06-20', supDate: '2026-06-20' })]));
  assert.deepEqual(f.map(x => x.rule), ['dup-bill']); assert.equal(f[0].fix.type, 'delete');
});
test('financial year inside the bill number is ignored', () => assert.deepEqual(rules(books([bill({ supInv: '176' }), bill({ supInv: '176/26-27' })])), ['dup-bill']));
test('only the running number matches: a possible repeat, never certain', () => assert.deepEqual(rules(books([bill({ supInv: 'LI/43/26-27' }), bill({ supInv: '043' })])), ['dup-maybe']));
test('same number in another year, or from another party, is not a repeat', () => {
  assert.deepEqual(rules(books([bill({ supInv: '5' }), bill({ supInv: '5', date: '2025-06-10', supDate: '2025-06-10' })])), []);
  assert.deepEqual(rules(books([bill({ supInv: '5' }), bill({ supInv: '5', party: 'B', taxable: 900 })])), []);
});
test('same amount on different dates with different numbers is not a repeat', () => assert.deepEqual(rules(books([bill(), bill({ date: '2026-06-11', supDate: '2026-06-11' })])), []));
test('one bill entered under two parties', () => assert.deepEqual(rules(books([bill({ supInv: 'Z9' }), bill({ supInv: 'Z9', party: 'B' })])), ['dup-party']));
test('a repeat that a payment is set against is not offered for deletion', () => {
  const a = bill({ supInv: 'Q1' }), b = bill({ supInv: 'Q1' }); const f = run(books([a, b, pay({ amt: 1050, ref: b.id })])).find(x => x.rule === 'dup-bill'); assert.equal(f.fix.id, a.id);
});
test('payments entered twice', () => {
  assert.deepEqual(rules(books([pay({ amt: 500, instNo: 'UTR9' }), pay({ amt: 500, instNo: 'utr9', date: '2026-07-04' })])), ['dup-pay']);
  assert.deepEqual(rules(books([pay({ amt: 500 }), pay({ amt: 500 })])), ['dup-pay-maybe']);
  assert.deepEqual(rules(books([pay({ amt: 500, instNo: 'U1' }), pay({ amt: 500, instNo: 'U2' })])), []);
});
test('totals and postings', () => {
  const u = bill(); u.entries[1].dr -= 10; assert.deepEqual(rules(books([u])), ['unbalanced']);
  const m = bill(); m.lines[0].qty = 2; assert.deepEqual(rules(books([m])), ['line-math']);
  assert.deepEqual(rules(books([bill({ billTotal: 1500 })])), ['bill-total']);
  const g = bill({ party: 'GONE' }); assert.ok(rules(books([g])).includes('ledger-lost'));
});
test('GST type', () => {
  assert.deepEqual(rules(books([bill({ pos: '23' })])), ['tax-type']);
  assert.deepEqual(rules(books([bill({ party: 'M' })])), ['tax-state']);
  assert.deepEqual(rules(books([bill({ party: 'A', igst: true })])), ['tax-state']);
});
test('GSTIN checks', () => {
  assert.ok(C.gstinOk(GA)); const bad = GA.slice(0, 14) + (GA[14] === 'A' ? 'B' : 'A'); assert.ok(!C.gstinOk(bad));
  assert.deepEqual(rules(books([], { ledgers: [led('X', 'X Co', 'sc', { gstin: bad })] })), ['gstin-check']);
  assert.deepEqual(rules(books([], { ledgers: [led('X', 'X Co', 'sc', { gstin: '24ABC' })] })), ['gstin-bad']);
  assert.deepEqual(rules(books([], { ledgers: [led('X', 'Alpha Tex', 'sc', { gstin: GA })] })), ['dup-ledger']);
});
test('cash below zero, stock below zero, overpaid bill', () => {
  assert.deepEqual(rules(books([pay({ amt: 2e7 })])), ['cash-neg']);
  assert.deepEqual(rules(books([], { items: { I: { id: 'I', name: 'Short', hsn: '6103' } } }), { stock: { I: { qty: -3 } } }), ['stock-neg']);
  const b = bill(); assert.deepEqual(rules(books([b, pay({ amt: 2000, ref: b.id })])), ['overpaid']);
});
test('a finding marked fine stays hidden until the entry changes', () => {
  const b = books([bill({ billTotal: 1500 })]); const [f] = run(b); const accepted = { [f.key]: 1 }; assert.equal(run(b, { accepted }).length, 0);
  Object.values(b.vouchers)[0].tot.total = 1051; assert.ok(run(b, { accepted }).length > 0);
});
test('a mailed bill is compared with the books', () => {
  const v = bill({ supInv: 'LI-7' }), b = books([v]);
  assert.equal(C.sameBill({ type: 'purchase', billNo: 'LI/07', date: '2026-06-10', total: 1050, gstin: GA, partyName: 'ALPHA' }, v, b), 'exact');
  assert.equal(C.sameBill({ type: 'purchase', billNo: 'LI/08', date: '2026-06-10', total: 900, gstin: GA }, v, b), '');
});
test('5,000 bills are checked quickly', () => {
  const vs = []; for (let i = 0; i < 5000; i++) vs.push(bill({ taxable: 1000 + (i % 700), party: i % 2 ? 'A' : 'B', date: '2026-0' + (4 + i % 6) + '-1' + (i % 9), supDate: '' })); const t = Date.now(); run(books(vs)); assert.ok(Date.now() - t < 3000, (Date.now() - t) + ' ms');
});
