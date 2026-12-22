/* Checks on the books: fixed rules, no internet and no AI, so the same books always give the same answer.
   Pure functions with no screen code. Used by assistant.js, and by other screens that need the duplicate rules.

   DJChecks.run(books, opts)       -> list of findings, most serious first
   DJChecks.sameBill(a, b, books)  -> 'exact' | 'likely' | '' for two bills (vouchers, or bills read from mail)

   books = {company, ledgers, items, vouchers}, each keyed by id as in the app.
   A finding = {key, rule, area, level:'error'|'warn'|'info', title, detail, vouchers:[ids], ledger, item, fix} */
(function(root){
'use strict';
const INV={sales:'Sales',purchase:'Purchase',creditnote:'Credit note',debitnote:'Debit note'};
const NAMES={...INV,receipt:'Receipt',payment:'Payment',contra:'Contra',journal:'Journal',production:'Production'};
const AREAS=[['dup','Duplicates'],['calc','Totals and postings'],['gst','GST'],['master','Ledgers and items'],['stock','Stock and cash'],['info','For your information']];
const RATES=[0,0.1,0.25,1,1.5,3,5,6,7.5,12,18,28,40];
const LEVEL={error:0,warn:1,info:2};
const r2=n=>Math.round(((+n)||0)*100+Number.EPSILON*100)/100;
const money=n=>'₹'+(+n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const day=d=>isDate(d)?d.slice(8)+'-'+MON[+d.slice(5,7)-1]+'-'+d.slice(0,4):String(d||'no date');
function isDate(d){if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return false;const t=new Date(d+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===d}
const fyOf=d=>{const y=+d.slice(0,4);return +d.slice(5,7)>=4?y:y-1};
const gap=(a,b)=>Math.abs(new Date(a)-new Date(b))/864e5;
const up=s=>String(s||'').toUpperCase().replace(/\s/g,'');
const nameKey=s=>String(s||'').toLowerCase().replace(/^\s*m\/?s\.?\s+/,'').replace(/\b(pvt|private|ltd|limited|llp|co|company|and|the)\b/g,'').replace(/[^a-z0-9]+/g,'');
/* Bill number without punctuation, spaces or leading zeros: "UT/026-27/0012" and "ut 26-27 12" compare equal. */
const noKey=s=>(String(s||'').toUpperCase().match(/[A-Z]+|\d+/g)||[]).map(x=>/^\d/.test(x)?x.replace(/^0+(?=\d)/,''):x).join('.');
/* The same, with a financial year such as 26-27 or 2026-27 removed. */
const noCore=s=>noKey(String(s||'').replace(/(^|\D)(?:20)?(\d{2})\s*-\s*(?:20)?(\d{2})(?=\D|$)/g,(m,p,a,b)=>(+a+1)%100===+b?p:m));
/* Only the running number: "LI/43/26-27" and "043" both give 43. */
const noDigits=s=>(noCore(s).match(/\d+/g)||[]).pop()||'';
const GSTIN=/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
function gstinOk(g){const cs='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';g=up(g);if(!GSTIN.test(g))return false;
 let s=0;for(let i=0;i<14;i++){const v=cs.indexOf(g[i])*(i%2?2:1);s+=Math.floor(v/36)+v%36}return cs[(36-s%36)%36]===g[14]}

/* One bill in a common shape, from a voucher or from a bill read out of an email. */
function billOf(x,books){const l=books.ledgers[x.party]||{};const sale=x.type==='sales'||x.type==='creditnote';
 const no=x.billNo!==undefined?x.billNo:(sale?x.no:x.supInv);const date=x.billNo!==undefined?x.date:(sale?x.date:(x.supDate||x.date));
 return{type:x.type||'purchase',no:String(no||'').trim(),date:isDate(date)?date:'',total:r2(x.total!==undefined?x.total:x.tot?.total),
  gstin:up(l.gstin||x.gstin),name:nameKey(l.name||x.partyName||x.party)}}
const sameParty=(a,b)=>a.gstin&&b.gstin?a.gstin===b.gstin:!!a.name&&a.name===b.name;
function sameBill(x,y,books){const a=billOf(x,books),b=billOf(y,books);if(a.type!==b.type)return'';
 const year=!a.date||!b.date||fyOf(a.date)===fyOf(b.date);const near=a.date&&b.date&&gap(a.date,b.date)<=3;const amt=a.total>0&&Math.abs(a.total-b.total)<1;
 if(sameParty(a,b)){if(a.no&&b.no){if(noKey(a.no)===noKey(b.no))return year?'exact':'';
   if(noCore(a.no)&&noCore(a.no)===noCore(b.no)&&year)return amt?'exact':'likely';
   if(noDigits(a.no)&&noDigits(a.no)===noDigits(b.no)&&year&&amt)return'likely'}
  return amt&&near&&(!a.no||!b.no)?'likely':amt&&a.date===b.date?'likely':''}
 return a.no&&b.no&&noKey(a.no)===noKey(b.no)&&amt&&near?'likely':''}

/* Pairs of entries that share at least one key, each pair once, in list order. Keeps the checks quick on large books. */
function pairs(list,keys){const m=new Map(),out=[],done=new Set();
 list.forEach((v,j)=>{for(const k of new Set(keys(v))){const g=m.get(k)||[];for(const i of g){const id=i+','+j;if(!done.has(id)){done.add(id);out.push([list[i],v])}}g.push(j);m.set(k,g)}});return out}

function run(books,opts={}){
 const co=books.company||{},Ls=books.ledgers||{},It=books.items||{};const today=opts.today||new Date().toISOString().slice(0,10);
 const V=Object.values(books.vouchers||{}).filter(v=>v&&v.id).sort((a,b)=>String(a.date).localeCompare(String(b.date))||(a.created||0)-(b.created||0)||String(a.id).localeCompare(String(b.id)));
 const B={company:co,ledgers:Ls,items:It,vouchers:books.vouchers||{}};const out=[];
 const lname=id=>Ls[id]?.name||'(deleted ledger)';
 const ref=v=>`${NAMES[v.type]||v.type} ${v.no||''}`.trim();
 const who=v=>v.party?lname(v.party):v.account?lname(v.account):'';
 /* The key remembers what the finding was about: when an amount or number changes, a finding marked "fine" comes back. */
 const add=(rule,area,level,title,detail,x={})=>{const vs=x.vouchers||[];
  const sig=vs.map(id=>{const v=B.vouchers[id]||{};return id+':'+r2(v.tot?.total)+':'+(v.supInv||v.no||'')}).join('|');
  out.push({key:[rule,x.ledger||'',x.item||'',sig,x.sig||''].join('~'),rule,area,level,title,detail,vouchers:vs,ledger:x.ledger||'',item:x.item||'',fix:x.fix||null})};
 const referred=new Set();for(const v of V){if(v.refBill)referred.add(v.refBill);for(const e of v.entries||[])if(e.ref)referred.add(e.ref)}
 const dropFix=(list)=>{const free=list.filter(v=>!referred.has(v.id));if(!free.length)return null;const v=free[free.length-1];return{type:'delete',id:v.id,label:`Delete ${ref(v)}`}};

 /* ---------- duplicates ---------- */
 const inv=V.filter(v=>INV[v.type]);const seen=new Set();
 for(const [a,b] of pairs(inv,v=>{const x=billOf(v,B),t=v.type+'~',k=['n'+noKey(x.no)];const c=noCore(x.no),d=noDigits(x.no);
   for(const p of [x.gstin,x.name])if(p){if(c)k.push('c'+c+p);if(d)k.push('d'+d+p);if(x.total>0){const r=Math.round(x.total);k.push('a'+r+p,'a'+(r+1)+p)}}
   return k.filter(y=>y!=='n').map(y=>t+y)})){const s=sameBill(a,b,B);if(!s)continue;seen.add(a.id+b.id);
  const x=billOf(a,B),y=billOf(b,B);const same=Math.abs(x.total-y.total)<1;
  if(s==='exact')add('dup-bill','dup','error',`Same bill entered twice: ${who(a)}, bill ${x.no}`,`${ref(a)} (${day(a.date)}, ${money(x.total)}) and ${ref(b)} (${day(b.date)}, ${money(y.total)}) carry the same bill number${same?' and amount':', but the amounts differ'}.`,{vouchers:[a.id,b.id],fix:same?dropFix([a,b]):null});
  else if(sameParty(x,y))add('dup-maybe','dup','warn',`Possible repeat: ${who(a)}, ${money(x.total)}`,`${ref(a)} (bill ${x.no||'not entered'}, ${day(a.date)}, ${money(x.total)}) and ${ref(b)} (bill ${y.no||'not entered'}, ${day(b.date)}, ${money(y.total)}) look alike. Compare the two bills.`,{vouchers:[a.id,b.id]});
  else add('dup-party','dup','warn',`Same bill under two parties: bill ${x.no}, ${money(x.total)}`,`${ref(a)} is under ${who(a)} and ${ref(b)} is under ${who(b)}, with the same number, amount and date.`,{vouchers:[a.id,b.id]})}
 const nos={};for(const v of V){if(!v.no)continue;const k=v.type+'~'+String(v.no).trim().toLowerCase()+'~'+(isDate(v.date)?fyOf(v.date):'');(nos[k]=nos[k]||[]).push(v)}
 for(const g of Object.values(nos))for(let i=1;i<g.length;i++)if(!seen.has(g[0].id+g[i].id))add('dup-no','dup','error',`${ref(g[0])} is used twice`,`${day(g[0].date)}, ${who(g[0])}, ${money(g[0].tot?.total)} and ${day(g[i].date)}, ${who(g[i])}, ${money(g[i].tot?.total)} have the same voucher number.`,{vouchers:[g[0].id,g[i].id]});
 const pays=V.filter(v=>v.type==='payment'||v.type==='receipt');
 for(const [a,b] of pairs(pays,v=>[v.type+'~'+r2(v.tot?.total)])){const at=r2(a.tot?.total),bt=r2(b.tot?.total);if(!at||at!==bt)continue;
  const ia=noKey(a.instNo),ib=noKey(b.instNo);const p=v=>(v.rows||[]).map(r=>r.l).sort().join();
  if(ia&&ia===ib&&a.account===b.account)add('dup-pay','dup','error',`${NAMES[a.type]} entered twice: ${who(a)}, ${money(at)}`,`${ref(a)} (${day(a.date)}) and ${ref(b)} (${day(b.date)}) have the same cheque or UTR number ${a.instNo}.`,{vouchers:[a.id,b.id],fix:dropFix([a,b])});
  else if(a.date===b.date&&p(a)===p(b)&&!(ia&&ib))add('dup-pay-maybe','dup','warn',`Possible repeat ${NAMES[a.type].toLowerCase()}: ${who(a)}, ${money(at)}`,`${ref(a)} and ${ref(b)} are for the same party, amount and day (${day(a.date)}).`,{vouchers:[a.id,b.id]})}

 /* ---------- each voucher: totals, postings, GST ---------- */
 const noHsn=[],noGst={};
 for(const v of V){const one={vouchers:[v.id]};const tag=`${ref(v)}${who(v)?', '+who(v):''}`;const T=v.tot||{};
  if(!isDate(v.date)){add('date-bad','calc','error',`${tag}: the date is not valid`,`The date saved is "${v.date||'blank'}", so reports can leave this entry out.`,one)}
  else if(v.date>today)add('date-future','calc','warn',`${tag}: dated in the future`,`The entry is dated ${day(v.date)}.`,one);
  if(v.type==='production')continue;
  const E=v.entries||[];const dr=r2(E.reduce((a,e)=>a+(+e.dr||0),0)),cr=r2(E.reduce((a,e)=>a+(+e.cr||0),0));
  const lost=[...new Set([v.party,...E.map(e=>e.l)].filter(id=>id&&!Ls[id]))];
  if(lost.length)add('ledger-lost','calc','error',`${tag}: posted to a ledger that no longer exists`,'A ledger used in this entry was deleted, so the balance sheet will not tally. Open the entry and choose the right ledger.',one);
  if(!E.length||!r2(T.total))add('zero','calc','warn',`${tag}: has no amount`,'The entry is saved with a zero total.',one);
  const redo={type:'recalc',id:v.id,label:'Recalculate this entry'};
  if(dr!==cr)add('unbalanced','calc','error',`${tag}: debit and credit do not match`,`Debit is ${money(dr)} and credit is ${money(cr)}, a difference of ${money(Math.abs(dr-cr))}.`,{...one,fix:INV[v.type]?redo:null});
  if(!INV[v.type])continue;
  const Ln=v.lines||[];let sum={taxable:0,cgst:0,sgst:0,igst:0},wrong=[];
  for(const l of Ln){const t=r2((+l.qty||0)*(+l.rate||0)*(1-(+l.disc||0)/100));const tax=t*(+l.gst||0)/100;const got=(+l.cgst||0)+(+l.sgst||0)+(+l.igst||0);
   if(Math.abs(t-(+l.taxable||0))>0.02||Math.abs(tax-got)>0.03)wrong.push(l.name||It[l.item]?.name||'line');for(const k in sum)sum[k]+=+l[k]||0}
  for(const k in sum)sum[k]=r2(sum[k]);const raw=r2(sum.taxable+sum.cgst+sum.sgst+sum.igst);
  const party=r2(E.filter(e=>e.l===v.party).reduce((a,e)=>a+(+e.dr||0)-(+e.cr||0),0));
  if(wrong.length)add('line-math','calc','error',`${tag}: a line does not work out`,`Quantity × rate, discount and GST do not give the saved amount on: ${wrong.slice(0,3).join(', ')}${wrong.length>3?' and '+(wrong.length-3)+' more':''}.`,{...one,fix:redo});
  else if(Math.abs(raw-(+T.total||0))>=1||Math.abs(Math.abs(party)-(+T.total||0))>0.01)add('total-math','calc','error',`${tag}: the total does not match its lines`,`Lines add up to ${money(raw)}, the entry total is ${money(T.total)} and ${money(Math.abs(party))} is posted to the party.`,{...one,fix:redo});
  const printed=+v.billTotal||+v.scan?.billTotal||0;
  if(printed&&Math.abs(printed-(+T.total||0))>1)add('bill-total','calc','error',`${tag}: differs from the printed bill`,`The bill says ${money(printed)}, the books say ${money(T.total)}, a difference of ${money(Math.abs(printed-T.total))}.`,one);
  const gone=Ln.filter(l=>l.item&&!It[l.item]);if(gone.length)add('item-lost','stock','error',`${tag}: uses a stock item that no longer exists`,`${gone.map(l=>l.name||'Item').slice(0,3).join(', ')} is not in stock items, so stock is not updated for it.`,one);
  const buy=v.type==='purchase'||v.type==='debitnote';const P=Ls[v.party]||{};const gst=up(P.gstin||v.gstin);const taxed=r2(sum.cgst+sum.sgst+sum.igst);
  if(buy&&v.type==='purchase'&&!String(v.supInv||'').trim())add('no-billno','gst','warn',`${tag}: supplier bill number is missing`,'Without it, input GST cannot be matched with GSTR-2B and repeats cannot be caught.',one);
  if(buy&&isDate(v.supDate)&&isDate(v.date)&&v.supDate>v.date)add('sup-date','calc','warn',`${tag}: bill is dated after the entry`,`The supplier bill is dated ${day(v.supDate)} but the entry is dated ${day(v.date)}.`,one);
  if(co.state&&taxed){
   const mixed=sum.igst>0&&(sum.cgst>0||sum.sgst>0);const inter=v.pos&&v.pos!==co.state;
   if(mixed)add('tax-mixed','gst','error',`${tag}: IGST and CGST/SGST on one bill`,'A bill carries either IGST or CGST with SGST, never both.',one);
   else if(v.pos&&inter!==(sum.igst>0))add('tax-type','gst','error',`${tag}: wrong type of GST for the place of supply`,inter?'The place of supply is another state, so IGST applies, but CGST and SGST were charged.':'The place of supply is your own state, so CGST and SGST apply, but IGST was charged.',{...one,fix:redo});
   else if(buy&&GSTIN.test(gst)){const st=gst.slice(0,2);if((st!==co.state)!==(sum.igst>0))add('tax-state','gst','warn',`${tag}: check IGST or CGST/SGST`,st!==co.state?`The supplier's GSTIN is from another state (${st}), but CGST and SGST were entered. Compare with the bill.`:`The supplier's GSTIN is from your own state (${st}), but IGST was entered. Compare with the bill.`,one)}}
  if(buy&&taxed&&!gst)(noGst[v.party]=noGst[v.party]||[]).push([v,taxed]);
  const odd=[...new Set(Ln.map(l=>+l.gst||0))].filter(g=>!RATES.includes(g));if(odd.length)add('tax-rate','gst','warn',`${tag}: unusual GST rate ${odd.join('%, ')}%`,'This is not one of the normal GST rates.',one);
  const bd=isDate(v.supDate)?v.supDate:v.date;const old=[...new Set(Ln.map(l=>+l.gst||0))].filter(g=>g===12||g===28);
  if(old.length&&bd>='2025-09-22')add('tax-old','gst','warn',`${tag}: ${old.join('% and ')}% GST after 22 Sep 2025`,'Most goods moved from 12% and 28% to 5%, 18% or 40% on that date. Compare with the bill.',one);
  if(Ln.some(l=>!String(l.hsn||It[l.item]?.hsn||'').trim()))noHsn.push(v)}
 for(const [id,x] of Object.entries(noGst))add('tax-nogstin','gst','warn',`${lname(id)}: GST charged but the ledger has no GSTIN`,`${money(x.reduce((a,y)=>a+y[1],0))} of GST is entered on ${x.length} ${x.length===1?'bill':'bills'}. Input credit needs the supplier's GSTIN: add it to the ledger, or remove the GST if the supplier is unregistered.`,{vouchers:x.map(y=>y[0].id),ledger:id});
 if(noHsn.length)add('no-hsn','gst','warn',`${noHsn.length} ${noHsn.length===1?'bill has':'bills have'} a line without an HSN code`,noHsn.slice(0,6).map(v=>`${ref(v)} (${who(v)})`).join(', ')+(noHsn.length>6?' and more':'')+'.',{vouchers:noHsn.map(v=>v.id)});

 /* ---------- ledgers and items ---------- */
 const all=Object.values(Ls);const isParty=l=>l.group==='sd'||l.group==='sc';const byG={},byN={};
 for(const l of all.filter(isParty)){const g=up(l.gstin);const one={ledger:l.id,sig:g+(l.state||'')};
  if(g){if(!GSTIN.test(g))add('gstin-bad','master','error',`${l.name}: GSTIN is not valid`,`"${l.gstin}" is not in the form 24ABCDE1234F1Z5.`,one);
   else{if(!gstinOk(g))add('gstin-check','master','error',`${l.name}: GSTIN has a wrong character`,`The check letter of ${g} does not match. Compare it with the bill.`,one);
    if(l.state&&l.state!==g.slice(0,2))add('gstin-state','master','warn',`${l.name}: state and GSTIN do not match`,`The ledger's state code is ${l.state} but the GSTIN starts with ${g.slice(0,2)}.`,{...one,fix:gstinOk(g)?{type:'state',id:l.id,state:g.slice(0,2),label:'Set the state from the GSTIN'}:null});
    if(up(co.gstin)===g)add('gstin-own','master','error',`${l.name}: has your own GSTIN`,'This party carries D J Impex\'s GSTIN. Enter the party\'s own number.',one)}
   (byG[g]=byG[g]||[]).push(l)}
  const n=nameKey(l.name);if(n)(byN[n]=byN[n]||[]).push(l)}
 const paired=new Set();
 for(const [g,x] of Object.entries(byG))if(x.length>1){x.forEach(l=>paired.add(l.id));add('dup-ledger','dup','warn',`Two ledgers for one party: ${x.map(l=>l.name).join(' and ')}`,`They have the same GSTIN ${g}, so the party's balance is split.`,{ledger:x[0].id,sig:x.map(l=>l.id).join()})}
 for(const x of Object.values(byN))if(x.length>1&&!x.every(l=>paired.has(l.id))&&new Set(x.map(l=>up(l.gstin)).filter(Boolean)).size<2)add('dup-ledger','dup','warn',`Two ledgers with one name: ${x.map(l=>l.name).join(' and ')}`,'The party\'s balance is split between them.',{ledger:x[0].id,sig:x.map(l=>l.id).join()});
 const items=Object.values(It);const group=(f)=>{const m={};for(const i of items){const k=f(i);if(k)(m[k]=m[k]||[]).push(i)}return Object.values(m).filter(x=>x.length>1)};
 for(const x of group(i=>String(i.name||'').trim().toLowerCase()))add('dup-item','dup','warn',`Stock item entered twice: ${x[0].name}`,`${x.length} items share this name, so stock is split.`,{item:x[0].id,sig:x.length});
 for(const x of group(i=>String(i.code||'').trim().toLowerCase()))add('dup-code','dup','warn',`One barcode on ${x.length} items: ${x[0].code}`,x.slice(0,4).map(i=>i.name).join(', ')+'.',{item:x[0].id,sig:x.length});
 const bare=items.filter(i=>!String(i.hsn||'').trim());if(bare.length)add('item-hsn','master','warn',`${bare.length} stock ${bare.length===1?'item has':'items have'} no HSN code`,bare.slice(0,5).map(i=>i.name).join(', ')+(bare.length>5?' and more':'')+'.',{item:bare[0].id,sig:bare.length});
 const open=r2(all.reduce((a,l)=>a+(+l.op||0)*(l.opType==='Cr'?-1:1),0)+items.reduce((a,i)=>a+(+i.opQty||0)*(+i.opRate||0),0));
 if(open)add('opening','master','warn','Opening balances do not tally',`Opening debits and credits differ by ${money(Math.abs(open))} (${open>0?'more debit':'more credit'}). The balance sheet will carry this difference.`,{sig:open});

 /* ---------- stock, cash, bills ---------- */
 if(opts.stock)for(const i of items){const q=opts.stock[i.id]?.qty;if(q<-0.0005)add('stock-neg','stock','warn',`${i.name}: stock is below zero`,`Books show ${r2(q)} ${i.unit||'PCS'}. A purchase or production entry may be missing, or a sale entered twice.`,{item:i.id,sig:r2(q)})}
 for(const l of all.filter(l=>l.group==='cash')){let b=(+l.op||0)*(l.opType==='Cr'?-1:1),low=0,when='';const days={};
  for(const v of V)if(isDate(v.date))for(const e of v.entries||[])if(e.l===l.id)days[v.date]=(days[v.date]||0)+(+e.dr||0)-(+e.cr||0);
  for(const d of Object.keys(days).sort()){b=r2(b+days[d]);if(b<low){low=b;when=when||d}}
  if(low<0)add('cash-neg','stock','warn',`${l.name}: balance goes below zero`,`It first goes negative on ${day(when)} and reaches ${money(-low)} short. A receipt, bank withdrawal or opening balance may be missing.`,{ledger:l.id,sig:low})}
 const paid={},by={};for(const v of V)for(const e of v.entries||[]){if(!e.ref)continue;const b=B.vouchers[e.ref];if(!b){add('ref-lost','calc','warn',`${ref(v)}, ${who(v)}: paid against a bill that was deleted`,`${money((+e.dr||0)+(+e.cr||0))} is set against a bill that is no longer in the books.`,{vouchers:[v.id]});continue}
   if(e.l!==b.party)continue;paid[b.id]=(paid[b.id]||0)+(b.type==='sales'?(+e.cr||0):(+e.dr||0));(by[b.id]=by[b.id]||[]).push(v.id)}
 for(const v of V)if((v.type==='creditnote'||v.type==='debitnote')&&v.refBill&&B.vouchers[v.refBill]){paid[v.refBill]=(paid[v.refBill]||0)+(+v.tot?.total||0);(by[v.refBill]=by[v.refBill]||[]).push(v.id)}
 for(const id in paid){const v=B.vouchers[id];const over=r2(paid[id]-(+v.tot?.total||0));if(over>0.5)add('overpaid','calc','warn',`${ref(v)}, ${who(v)}: settled for more than the bill`,`The bill is ${money(v.tot?.total)} but ${money(paid[id])} is set against it, ${money(over)} too much. A payment may be entered twice.`,{vouchers:[id,...by[id]]})}

 /* ---------- information ---------- */
 const runs={};for(const v of V)if(v.type==='sales'&&+v.seq&&v.fy)(runs[v.fy]=runs[v.fy]||new Set()).add(+v.seq);
 for(const [fy,s] of Object.entries(runs)){const n=[...s];const hi=Math.max(...n),lo=Math.min(...n);const miss=[];for(let i=lo;i<hi;i++)if(!s.has(i))miss.push(i);
  if(miss.length)add('gaps','info','info',`${miss.length} sales invoice ${miss.length===1?'number is':'numbers are'} missing in ${fy}`,`Missing: ${miss.slice(0,12).join(', ')}${miss.length>12?' and more':''}. GSTR-1 asks for cancelled invoice numbers.`,{sig:fy+miss.length})}
 const sample=V.filter(v=>v.sample).length+all.filter(l=>l.sample).length+items.filter(i=>i.sample).length;
 if(sample)add('sample','info','warn','Sample data is still in the books',`${sample} example records are mixed with your real entries. Remove them in Company & GST setup.`,{sig:'s'});
 const ok=opts.accepted||{};
 return out.filter(f=>!ok[f.key]).sort((a,b)=>LEVEL[a.level]-LEVEL[b.level]||AREAS.findIndex(x=>x[0]===a.area)-AREAS.findIndex(x=>x[0]===b.area))}

const api={run,sameBill,gstinOk,noKey,nameKey,AREAS,NAMES};
root.DJChecks=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
