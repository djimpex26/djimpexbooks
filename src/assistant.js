/* Assistant: a chat screen that checks the books and answers questions about them.
   It runs on the device with fixed rules and the app's own reports. No AI service, no key, no cost, works offline,
   and nothing from the books is sent anywhere. The checks are in checks.js. Loaded after the main script in app.html.

   It never changes the books by itself: every correction or new entry waits for a tap and a confirmation. */
(function(){
'use strict';
if(typeof VIEWS==='undefined'||!window.DJChecks)return;
const CHAT={log:[],draft:'',ctx:{},n:0,cards:{}};
const LAST='9999-12-31',FIRST='0000-01-01';
const rs=n=>'₹'+inr(n);
const isParty=l=>inGroup(l.group,'sd')||inGroup(l.group,'sc');
const btn=(label,view,p,cls='')=>`<button class="btn sm ${cls}" type="button" data-go="${view}" data-p='${esc(JSON.stringify(p||{}))}'>${esc(label)}</button>`;
const ask=(label,q)=>`<button class="chip" type="button" data-ask="${esc(q||label)}">${esc(label)}</button>`;
const chips=list=>`<div class="chips as-chips">${list.map(x=>Array.isArray(x)?ask(x[0],x[1]):ask(x)).join('')}</div>`;
const para=t=>`<p>${t}</p>`;
const vView=v=>VT[v.type]?.inv?['invoice',{id:v.id}]:['vch',{type:v.type,id:v.id}];
const vName=v=>`${VT[v.type]?.name||v.type} ${v.no}`;
const table=(heads,rows)=>`<div class="tw"><table class="t"><thead><tr>${heads.map(h=>`<th${h[0]==='#'?' class="n"':''}>${esc(h.replace(/^#/,''))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const vRows=(list,max=10)=>{const rows=list.slice(0,max).map(v=>{const [view,p]=vView(v);return `<tr class="click" data-go="${view}" data-p='${esc(JSON.stringify(p))}'><td>${fmtD(v.date)}</td><td>${esc(v.party?lname(v.party):v.account?lname(v.account):'')}</td><td>${esc(v.supInv||v.no)}</td><td class="n">${inr(v.tot?.total)}</td></tr>`});
 return table(['Date','Party','Bill / no.','#Amount'],rows)+(list.length>max?`<p class="hint">Showing ${max} of ${list.length}.</p>`:'')};
const plural=(n,one,many)=>`${n} ${n===1?one:many||one+'s'}`;

/* ---------- understanding the question ---------- */
/* Everyday Hindi and Gujarati words in English letters, turned into the words used below. */
const WORDS={kitna:'how',kitne:'how',kitni:'how',ketla:'how',ketlu:'how',baki:'pending',baaki:'pending',bakaya:'pending',udhar:'pending',udhaar:'pending',kharid:'purchase',kharidi:'purchase',khareed:'purchase',kharidari:'purchase',bikri:'sales',becha:'sales',turnover:'sales',vechan:'sales',
 galti:'mistake',galat:'mistake',galtiyan:'mistake',bhul:'mistake',bhool:'mistake',dubara:'duplicate',dobara:'duplicate',double:'duplicate',twice:'duplicate',repeat:'duplicate',repeated:'duplicate',repeats:'duplicate',pichla:'last',pichle:'last',pichli:'last',previous:'last',prev:'last',current:'this',mahina:'month',mahine:'month',mahino:'month',saal:'year',varsh:'year',hafta:'week',hafte:'week',aaj:'today',kal:'yesterday',
 munafa:'profit',nafa:'profit',kamai:'profit',nuksan:'loss',maal:'stock',kharcha:'expense',kharch:'expense',dena:'payable',lena:'receivable',lene:'receivable',dene:'payable',
 purchases:'purchase',bought:'purchase',buy:'purchase',buying:'purchase',sale:'sales',sold:'sales',sell:'sales',selling:'sales',bills:'bill',invoices:'bill',invoice:'bill',vouchers:'voucher',entries:'entry',errors:'error',mistakes:'mistake',problems:'problem',issues:'problem',issue:'problem',duplicates:'duplicate',duplication:'duplicate',duplications:'duplicate',duplicated:'duplicate',expenses:'expense',spent:'expense',payments:'payment',receipts:'receipt',
 creditors:'payable',creditor:'payable',payables:'payable',debtors:'receivable',debtor:'receivable',receivables:'receivable',outstandings:'pending',outstanding:'pending',unpaid:'pending',due:'pending',dues:'pending',overdue:'pending',vendors:'supplier',vendor:'supplier',suppliers:'supplier',customers:'customer',buyers:'customer',parties:'party',mails:'mail',email:'mail',emails:'mail',gmail:'mail',inbox:'mail',biggest:'top',highest:'top',largest:'top',most:'top',latest:'latest',recent:'latest',newest:'latest',months:'month',days:'day',weeks:'week',years:'year',scans:'scan',items:'item',pieces:'stock',pcs:'stock',inventory:'stock',taxes:'tax',cheque:'cheque',check:'check',wrong:'mistake',incorrect:'mistake',audit:'check',verify:'check',review:'check',received:'receipt',paid:'payment',pay:'payment',owing:'owe',owes:'owe',owed:'owe'};
const MONTHS={jan:1,january:1,feb:2,february:2,mar:3,march:3,apr:4,april:4,may:5,jun:6,june:6,jul:7,july:7,aug:8,august:8,sep:9,sept:9,september:9,oct:10,october:10,nov:11,november:11,dec:12,december:12};
const TOPIC=new Set(['purchase','sales','bill','voucher','entry','error','mistake','problem','duplicate','expense','payment','receipt','payable','receivable','pending','supplier','customer','party','mail','top','latest','month','day','week','year','scan','item','stock','tax','gst','cheque','check','owe','profit','loss','balance','cash','bank','last','this','today','yesterday','ledger','statement','return','total','itc','input','output','cgst','sgst','igst','gstin','pan','phone','address','help','open','quarter','missing','attached','without','number','amount','hsn','fabric','receive','many','above','below','over','under','between','upi','neft','rtgs','imps','card','utr']);
const STOP=new Set('a an the of on in at to for from by with and or is are was were be been do does did done have has had i we us our me my you your it its he she they them their his her him this that these those there what which who whom whose when where why how much many can could would should will shall please pls show tell give list find get see look want need know all any every each some whole entire book books account accounts app apk data total sum value worth details detail about as till until upto up so far now yet still not no only just also same more less than then if ka ki ke ko ne se hai hain kya karo kar batao bata dikhao dikha do de mera meri mere hamara hamare sab saare sabhi wala wale par aur mein paisa paise rupya rupees rupee rs inr add enter record post create make new put name names paisey che chhe su shu na no ni nu hello hi hey thanks thank ok okay read reading tally tallies correct right money go open goto screen report reports compare rate rates left remaining made make were come came date dated entered unusual anything everything something things thing dj impex ago since between during fy financial q1 q2 q3 q4 half mode via against ref reference company business'.split(' '));
function lev(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const c=[i];let lo=i;for(let j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));lo=Math.min(lo,c[j])}if(lo>max)return max+1;p=c}return p[b.length]}
const toks=s=>String(s||'').toLowerCase().match(/[a-z]+|\d+/g)||[];
const partyToks=l=>toks(l.name).filter(t=>t.length>1&&!['pvt','ltd','llp','private','limited','and','the','co','ms'].includes(t));
function nameTokens(){return M('as-names',()=>{const f={};for(const l of Object.values(S.ledgers))for(const t of new Set(partyToks(l)))f[t]=(f[t]||0)+1;return f})}
function fixWord(w){if(WORDS[w])return WORDS[w];if(w.length<5||TOPIC.has(w)||STOP.has(w)||MONTHS[w]||nameTokens()[w])return w;
 let best='';for(const v of [...TOPIC,...Object.keys(WORDS)])if(v.length>=5&&lev(w,v,1)<=1){best=v;break}return best?(WORDS[best]||best):w}

function parsePeriod(q){const t=todayISO(),y=+t.slice(0,4),m=+t.slice(5,7);const iso=(Y,Mo,D)=>new Date(Date.UTC(Y,Mo-1,D)).toISOString().slice(0,10);const mEnd=(Y,Mo)=>iso(Y,Mo+1,0);
 const per=(from,to,label)=>({from,to,label:label||(from===to?`on ${fmtD(from)}`:`from ${fmtD(from)} to ${fmtD(to)}`)});let rest=q;const cut=x=>{rest=rest.replace(x,' ')};
 const year=s=>{s=+s;return s<100?2000+s:s};
 /* explicit dates: 12/11/2026, 12-11-26, 2026-11-12, 12 nov 2026, 12 november */
 const D=[];rest=rest.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g,(x,a,b,c)=>{D.push(iso(+a,+b,+c));return' '}).replace(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/g,(x,a,b,c)=>{if(+b>12||+a>31||!+a||!+b)return x;D.push(iso(year(c),+b,+a));return' '})
  .replace(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})\b(?:[\s,]+(20\d{2})\b)?/g,(x,a,b,c)=>{const mo=MONTHS[b];if(!mo||+a>31||!+a)return x;let Y=c?+c:y;if(!c&&iso(Y,mo,+a)>t)Y--;D.push(iso(Y,mo,+a));return' '});
 if(D.length>=2){D.sort();return{p:per(D[0],D[1]),rest}}
 if(D.length===1){if(/\b(since|after|onwards)\b|\bfrom\b(?!.*\b(bill|purchase)\b)/.test(q))return{p:per(D[0],t),rest};if(/\b(till|until|upto|up to|before)\b/.test(q))return{p:per(P.from<D[0]?P.from:FIRST,D[0],P.from<D[0]?'':`up to ${fmtD(D[0])}`),rest};return{p:per(D[0],D[0]),rest}}
 let x;
 if(/\byesterday\b/.test(rest)){cut(/\byesterday\b/);const d=addDays(t,-1);return{p:per(d,d,'yesterday, '+fmtD(d)),rest}}
 if(/\btoday\b/.test(rest)){cut(/\btoday\b/);return{p:per(t,t,'today, '+fmtD(t)),rest}}
 if(x=/\b(?:last|past)\s+(\d{1,3})\s+(day|week|month)\b/.exec(rest)){cut(x[0]);const n=+x[1];const f=x[2]==='month'?(()=>{const e=mEnd(y,m-n);const d=iso(y,m-n,+t.slice(8));return addDays(d>e?e:d,1)})():addDays(t,-(x[2]==='week'?7*n:n)+1);return{p:per(f,t),rest}}
 if(x=/\b(this|last)\s+(week|month|quarter|year)\b/.exec(rest)){cut(x[0]);const k=x[1]==='last'?1:0;
  if(x[2]==='week'){const wd=(new Date(t+'T00:00:00Z').getUTCDay()+6)%7;const f=addDays(t,-wd-7*k);return{p:per(f,addDays(f,6)),rest}}
  if(x[2]==='month')return{p:per(iso(y,m-k,1),mEnd(y,m-k)),rest};
  if(x[2]==='quarter'){const s=m-((m-1)%3)-3*k;return{p:per(iso(y,s,1),mEnd(y,s+2)),rest}}
  const s=(m>=4?y:y-1)-k;return{p:per(`${s}-04-01`,`${s+1}-03-31`,`in ${s}-${String(s+1).slice(2)}`),rest}}
 if(x=/\b(20)?(\d{2})\s*-\s*(?:20)?(\d{2})\b/.exec(rest)){if((+x[2]+1)%100===+x[3]){cut(x[0]);const s=2000+ +x[2];return{p:per(`${s}-04-01`,`${s+1}-03-31`,`in ${s}-${x[3]}`),rest}}}
 if(x=/\bq([1-4])\b/.exec(rest)){cut(x[0]);const s=m>=4?y:y-1;const a=3*+x[1]+1;return{p:per(iso(s,a,1),mEnd(s,a+2)),rest}}
 const ms=[...rest.matchAll(/\b([a-z]{3,9})\b(?:\s+(20\d{2})\b)?/g)].filter(z=>MONTHS[z[1]]);
 if(ms.length){const at=z=>{const mo=MONTHS[z[1]];let Y=z[2]?+z[2]:y;if(!z[2]&&mo>m)Y--;return[Y,mo]};const a=at(ms[0]),b=at(ms[ms.length-1]);if(!ms[0][2]&&a[0]*12+a[1]>b[0]*12+b[1])a[0]=b[0]-(a[1]>b[1]?1:0);for(const z of ms)cut(z[0]);const since=ms.length===1&&/\bsince\b/.test(q);
  return{p:per(iso(a[0],a[1],1),since?t:mEnd(b[0],b[1])),rest}}
 return{p:null,rest}}

const UNIT={k:1e3,thousand:1e3,hazar:1e3,hajar:1e3,lakh:1e5,lac:1e5,lakhs:1e5,lacs:1e5,cr:1e7,crore:1e7};
function amounts(q){return [...q.matchAll(/(?:₹|\brs\.?|\binr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazar|hajar|lakhs?|lacs?|crore|cr)?\b/g)].map(x=>r2(+x[1].replace(/,/g,'')*(UNIT[x[2]]||1))).filter(n=>n>0)}

/* Names in the question. Returns the ledger, or several when the name fits more than one. */
function matchLedger(words,list){const f=nameTokens();const w=words.filter(t=>/^[a-z]/.test(t)&&t.length>1&&!STOP.has(t)&&!TOPIC.has(t)&&!MONTHS[t]&&!UNIT[t]);if(!w.length)return{left:[]};
 const used=new Set();const hit=[];const joined=w.join('');
 for(const l of list){const lt=partyToks(l);let s=0;const u=[];
  for(const q of w){let b=0;for(const t of lt){const v=q===t?1:q.length>=4&&t.startsWith(q)?.8:q.length>=5&&t.length>=5&&lev(q,t,q.length>=8?2:1)<=(q.length>=8?2:1)?.7:0;b=Math.max(b,v/Math.sqrt(f[t]||1))}if(b){s+=b;u.push(q)}}
  const nk=lt.join('');if(joined.length>=4&&nk.includes(joined)){s=Math.max(s,1.2);w.forEach(q=>u.push(q))}
  if(s){hit.push({l,s:s+(lt.length&&lt.every(t=>w.includes(t))?.5:0),u})}}
 if(!hit.length)return{left:w};hit.sort((a,b)=>b.s-a.s);const top=hit.filter(h=>h.s>=hit[0].s*.92);for(const h of top)h.u.forEach(q=>used.add(q));
 return{l:top.length===1?top[0].l:null,many:top.length>1?top.map(h=>h.l):null,left:w.filter(q=>!used.has(q))}}
function matchItem(words){const w=words.filter(t=>t.length>1&&!STOP.has(t)&&!TOPIC.has(t));if(!w.length)return[];let best=0,out=[];
 for(const i of Object.values(S.items)){const it=new Set([...toks(i.name),...toks(i.style),...toks(i.colour),...toks(i.size),...toks(i.category)]);const s=w.filter(q=>it.has(q)||(q.length>=4&&[...it].some(t=>t.startsWith(q)))).length;if(s>best){best=s;out=[i]}else if(s&&s===best)out.push(i)}return out}

function understand(raw){const low=' '+String(raw).toLowerCase().replace(/[’']s\b/g,'').replace(/[?!"“”']/g,' ').replace(/\s+/g,' ')+' ';
 let q=low.replace(/[a-z]+/g,w=>fixWord(w));q=q.replace(/\bis (month|year|week|quarter)\b/g,'this $1').replace(/\blast to last\b/g,'last');
 const has=(...w)=>w.some(x=>new RegExp(`\\b${x}\\b`).test(q));const {p:period,rest}=parsePeriod(q);
 const words=rest.match(/[a-z]+|\d+/g)||[];
 const billNo=(/\b(?:bill|voucher|entry)\s*(?:no|number|#)?\.?\s*#?\s*([a-z]{0,6}[\/-]?[a-z]{0,4}[\/-]?\d[a-z0-9\/-]*)/.exec(low.replace(/\binvoices?\b/g,'bill').replace(/\bbills\b/g,'bill'))||[])[1]||'';
 return{raw,low,q,has,period,words,rest,billNo,amts:amounts(rest)}}

/* ---------- answers ---------- */
const books=()=>({company:S.company,ledgers:S.ledgers,items:S.items,vouchers:S.vouchers});
function findings(){return M('as-find'+todayISO(),()=>DJChecks.run(books(),{today:todayISO(),stock:stockAt(LAST),accepted:S.company?.checksOk||{}}))}
const PILL={error:'<span class="pill red">Mistake</span>',warn:'<span class="pill warn">Check</span>',info:'<span class="pill">Note</span>'};
function findingHTML(f){const vs=f.vouchers.slice(0,3).map(id=>S.vouchers[id]).filter(Boolean);
 return `<div class="as-find" data-key="${esc(f.key)}"><div>${PILL[f.level]} <b>${esc(f.title)}</b></div><div class="muted">${esc(f.detail)}</div>
 <div class="as-acts">${vs.map(v=>btn('Open '+v.no,...vView(v))).join('')}${(!vs.length||f.rule==='tax-nogstin')&&f.ledger&&S.ledgers[f.ledger]?btn('Open ledger','ledger-form',{id:f.ledger}):''}${!vs.length&&f.item&&S.items[f.item]?btn('Open item','item-form',{id:f.item}):''}${f.rule==='opening'?btn('Open ledgers','ledgers'):''}${f.fix?`<button class="btn sm ${f.fix.type==='delete'?'danger':'pri'}" type="button" data-fix="1">${esc(f.fix.label)}</button>`:''}<button class="btn sm" type="button" data-fine="1">This is fine</button></div></div>`}
function findingsHTML(list,max=8){let area='',h='';list.slice(0,max).forEach(f=>{const k=f.area;if(k!==area){area=k;h+=`<div class="sec-t">${esc((DJChecks.AREAS.find(a=>a[0]===k)||[])[1]||k)}</div>`}h+=findingHTML(f)});
 if(list.length>max){const id='m'+(++CHAT.n);CHAT.cards[id]=list.slice(max).map(f=>f.key);h+=`<div data-more="${id}"><button class="btn" type="button" data-showmore="${id}">Show ${list.length-max} more</button></div>`}return h}
const inPeriod=(v,p)=>!p||(v.date>=p.from&&v.date<=p.to);
const perOf=u=>u.period||{from:P.from,to:P.to,label:`from ${fmtD(P.from)} to ${fmtD(P.to)}`};
const forParty=l=>l?` for <b>${esc(l.name)}</b>`:'';
const balOf=l=>balances(FIRST,todayISO())[l.id]?.cl||0;
const limit=u=>u.has('above','below','over','under')||/more than|less than/.test(u.q)?u.amts[0]||0:0;
function balText(l){const b=balOf(l);if(!b)return `<b>${esc(l.name)}</b> has a nil balance today.`;
 if(isParty(l))return b>0?`<b>${esc(l.name)}</b> has to pay you <b>${rs(b)}</b> as of today.`:`You have to pay <b>${esc(l.name)}</b> <b>${rs(-b)}</b> as of today.`;return `<b>${esc(l.name)}</b> stands at <b>${rs(Math.abs(b))} ${b>0?'Dr':'Cr'}</b> as of today.`}

const DO={
 help(){return para('Ask in your own words, in English or in Hindi typed with English letters. For example:')+chips(['Check all my books','Any duplicate bills?','GST mistakes','Which mail bills are pending?','How much do we owe?','Purchases last month','Top suppliers this year','GST this month','Bills without a scan','Unpaid bills above 50000','Paid 5000 to a party by UPI','Cash and bank balance'])+para('<span class="muted">I find and explain, and I can prepare a correction or a payment entry. Nothing is saved until you confirm it.</span>')},
 check(u,x){let list=findings();const n=Object.keys(S.vouchers).length;let scope='';
  if(x.area){list=list.filter(f=>x.area.includes(f.area));scope=x.label?' '+x.label:''}
  if(x.level)list=list.filter(f=>f.level===x.level);
  if(u.party){list=list.filter(f=>f.ledger===u.party.id||f.vouchers.some(id=>S.vouchers[id]?.party===u.party.id));scope+=forParty(u.party)}
  if(u.period){list=list.filter(f=>f.vouchers.some(id=>S.vouchers[id]&&inPeriod(S.vouchers[id],u.period)));scope+=' '+u.period.label}
  if(!n)return para('There are no entries in the books yet, so there is nothing to check.');
  const e=list.filter(f=>f.level==='error').length,w=list.length-e;const okd=Object.keys(S.company?.checksOk||{}).length;
  const tail=okd?`<p class="hint">${plural(okd,'finding')} you marked as fine ${okd===1?'is':'are'} hidden. <button class="btn link" type="button" data-ask="Show the ones I marked as fine">Bring back</button></p>`:'';
  const base=`I went through ${plural(n,'entry','entries')}, ${plural(Object.keys(S.ledgers).length,'ledger')} and ${plural(Object.keys(S.items).length,'stock item')}`;
  if(!list.length)return para(`${base}${scope?', looking'+scope+',':''} and found nothing wrong.`)+para('<span class="muted">I check for repeats, totals, postings, GST type and numbers. I cannot see a wrong amount that was copied wrongly from a paper bill and still adds up.</span>')+tail;
  return para(`${base}${scope?', looking'+scope:''}. I found <b>${plural(e,'mistake')}</b> and <b>${plural(w,'point')} to check</b>.`)+findingsHTML(list)+tail},
 async fine(){const n=Object.keys(S.company?.checksOk||{}).length;if(!n)return para('You have not marked any finding as fine.');const c={...S.company};delete c.checksOk;await put('company',c);return para(`${plural(n,'finding')} will be checked again.`)+chips(['Check all my books'])},
 async mail(){if(typeof window.djMailBills!=='function')return para('The Gmail link is not set up in this version of the app yet, so I cannot see which mailed bills are waiting. You can still scan or add bill files yourself.')+btn('Open bill scan','scan');
  let list,st=null;try{list=await window.djMailBills();st=window.djMailStatus?await window.djMailStatus():null}catch(e){return para('I could not read the mail bills just now: '+esc(String(e.message||e).replace(/\.$/,''))+'. Check that you are signed in and online, and ask again.')}
  if(window.djMailStatus&&!st&&!list.length)return para('The Gmail link has not been switched on yet, so no mailed bills have come in.')+btn('Open mail bills','mailbills');
  const wait=list.filter(b=>['pending','review','failed'].includes(b.status)).map(b=>{let d=null;if(b.billNo||b.total){const x={type:'purchase',partyName:b.party,gstin:b.gstin,billNo:b.billNo||'',date:b.date,total:b.total};d=Object.values(S.vouchers).find(v=>v.type==='purchase'&&DJChecks.sameBill(x,v,books()))}return{...b,dup:d}});
  const done=list.filter(b=>b.status==='posted').length,dup=list.filter(b=>b.status==='duplicate').length;
  const when=st?.lastRun?`<p class="hint">Mail last checked ${esc(new Date(st.lastRun).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}))}.${st.ok===false?' The last check failed: '+esc(st.message||'no reason given')+'.':''}</p>`:'';
  if(!wait.length)return para(`No mailed bill is waiting. ${plural(done,'bill')} from the mail ${done===1?'is':'are'} posted${dup?` and ${plural(dup,'repeat')} ${dup===1?'was':'were'} left out`:''}.`)+when;
  const word={pending:'Not read yet',review:'Needs your check',failed:'Open to read it here'};
  return para(`<b>${plural(wait.length,'bill')} from the mail still ${wait.length===1?'needs':'need'} entering.</b>`)+table(['Date','Party','Bill no.','#Amount','Status'],wait.slice(0,15).map(b=>`<tr class="click" data-go="mailbills" data-p='${esc(JSON.stringify({id:b.id}))}'><td>${esc(fmtD(b.date))}</td><td>${esc(b.party||'Not read')}</td><td>${esc(b.billNo||'')}</td><td class="n">${b.total?inr(b.total):''}</td><td>${b.dup?`<span class="pill warn">Looks entered as ${esc(b.dup.no)}</span>`:esc(word[b.status])}${b.reason?`<br><span class="muted">${esc(b.reason)}</span>`:''}</td></tr>`))+when+btn('Open mail bills','mailbills')},
 async scans(u){const list=vSorted().filter(v=>v.type==='purchase'&&inPeriod(v,u.period)&&(!u.party||v.party===u.party.id));let stored=null;
  if(CLOUD.sb&&navigator.onLine){try{stored=new Set();for(let from=0;;from+=1000){const {data,error}=await CLOUD.sb.from('bill_files').select('path').eq('company',CLOUD.company).order('path').range(from,from+999);if(error)throw error;data.forEach(r=>stored.add(r.path));if(data.length<1000)break}}catch(e){stored=null}}
  const none=list.filter(v=>!(v.scan?.files||[]).length),lost=stored?list.filter(v=>(v.scan?.files||[]).some(f=>!stored.has(f))):[];const miss=[...none,...lost];
  const note=stored?'':'<p class="hint">I am not connected to the cloud, so I can only see which entries list a scan, not whether the file is there.</p>';
  if(!list.length)return para('There are no purchase bills in that period.');
  if(!miss.length)return para(`All ${plural(list.length,'purchase bill')} have a scan${stored?'':' listed'}.`)+note;
  return para(`<b>${miss.length} of ${plural(list.length,'purchase bill')}</b> ${miss.length===1?'has':'have'} no scan attached.`)+vRows(miss,12)+note+btn('Attach scans','scan')},
 findBill(u){const k=DJChecks.noKey(u.billNo);const digits=(k.match(/\d+/g)||[]).pop()||'';const all=vSorted().filter(v=>!u.party||v.party===u.party.id);
  let r=all.filter(v=>DJChecks.noKey(v.supInv)===k||DJChecks.noKey(v.no)===k);
  if(!r.length)r=all.filter(v=>[v.supInv,v.no].some(n=>DJChecks.noKey(n).split('.').includes(digits)));
  const n=+u.billNo.replace(/,/g,'');if(!r.length&&n>=100)r=all.filter(v=>Math.abs((v.tot?.total||0)-n)<1);
  if(!r.length)return para(`I could not find bill <b>${esc(u.billNo)}</b>${forParty(u.party)} in the books.`)+chips([['Is it in the mail?','Which mail bills are pending?']]);
  return para(`${r.length===1?'Here is the entry':'These entries match'} for <b>${esc(u.billNo)}</b>.`)+vRows(r.reverse())},
 owe(u,x){const side=x.side;if(u.party)return DO.party(u,{unpaid:true});const t=todayISO(),B=balances(FIRST,t);let h='';
  for(const s of side?[side]:['p','r']){const sg=s==='p'?-1:1;const ps=Object.values(S.ledgers).filter(isParty).map(l=>[l,r2((B[l.id]?.cl||0)*sg)]).filter(z=>z[1]>0).sort((a,b)=>b[1]-a[1]);const tot=r2(ps.reduce((a,z)=>a+z[1],0));
   h+=para(ps.length?`${s==='p'?'You have to pay':'You have to receive'} <b>${rs(tot)}</b> ${s==='p'?'to':'from'} ${plural(ps.length,'party','parties')} as of today.`:s==='p'?'You do not owe any party today.':'No party owes you today.');
   if(ps.length)h+=table(['Party','#Balance'],ps.slice(0,8).map(([l,b])=>`<tr class="click" data-ask="${esc('Balance of '+l.name)}"><td>${esc(l.name)}</td><td class="n">${inr(b)}</td></tr>`))+btn(s==='p'?'All payables':'All receivables','outstanding',{kind:s})}
  return h},
 unpaid(u){const lim=limit(u);const less=u.has('below','under')||/less than/.test(u.q);const out=[];for(const l of Object.values(S.ledgers).filter(l=>isParty(l)&&(!u.party||l.id===u.party.id)))for(const k of ['p','r'])for(const b of billsFor(l.id,k))if(b.pending>0.5&&inPeriod(b.v,u.period)&&(!lim||(less?b.amt<lim:b.amt>lim)))out.push({...b,l,k});
  out.sort((a,b)=>a.date<b.date?-1:1);const t=todayISO();if(!out.length)return para(`No unpaid bills${forParty(u.party)}${lim?` ${less?'below':'above'} ${rs(lim)}`:''}${u.period?' '+u.period.label:''}.`);
  const onacc=out.some(b=>b.k==='p')&&vSorted().some(v=>v.type==='payment'&&(v.rows||[]).some(r=>!r.ref));
  return para(`<b>${plural(out.length,'unpaid bill')}</b>${forParty(u.party)}${lim?` ${less?'below':'above'} ${rs(lim)}`:''}, <b>${rs(out.reduce((a,b)=>a+b.pending,0))}</b> pending, oldest first.`)+table(['Date','Party','Bill','#Pending','#Age'],out.slice(0,12).map(b=>`<tr class="click" data-go="invoice" data-p='${esc(JSON.stringify({id:b.id}))}'><td>${fmtD(b.date)}</td><td>${esc(b.l.name)}</td><td>${esc(b.v.supInv||b.no)}${b.k==='r'?' <span class="pill">Sale</span>':''}</td><td class="n">${inr(b.pending)}</td><td class="n">${daysBetween(b.date,t)} days</td></tr>`))+(out.length>12?`<p class="hint">Showing 12 of ${out.length}.</p>`:'')+(onacc?'<p class="hint">Some payments were entered "on account" and not against a bill, so a bill can show as unpaid although the money was paid.</p>':'')},
 party(u,x={}){const l=u.party;const v=vSorted().filter(z=>z.party===l.id||(z.entries||[]).some(e=>e.l===l.id));const bills=v.filter(z=>VT[z.type]?.inv&&inPeriod(z,u.period));let h=para(balText(l));
  if(isParty(l)){h+=para(`${plural(bills.length,'bill')} worth ${rs(bills.reduce((a,z)=>a+(z.tot?.total||0),0))}${u.period?' '+u.period.label:' in all'}.${l.gstin?' GSTIN '+esc(l.gstin)+'.':' No GSTIN in the ledger.'}`);
   const f=findings().filter(z=>z.ledger===l.id||z.vouchers.some(id=>S.vouchers[id]?.party===l.id)).length;if(f)h+=para(`${plural(f,'point')} to check for this party. <button class="btn link" type="button" data-ask="${esc('Check '+l.name)}">See ${f===1?'it':'them'}</button>`)}
  if(x.unpaid&&isParty(l)){const b=['p','r'].flatMap(k=>billsFor(l.id,k)).filter(z=>z.pending>0.5);if(b.length)h+=table(['Date','Bill','#Pending'],b.slice(0,12).map(z=>`<tr class="click" data-go="invoice" data-p='${esc(JSON.stringify({id:z.id}))}'><td>${fmtD(z.date)}</td><td>${esc(z.v.supInv||z.no)}</td><td class="n">${inr(z.pending)}</td></tr>`))}
  else if(v.length)h+=vRows(v.filter(z=>inPeriod(z,u.period)).reverse(),6);
  return h+btn('Ledger statement','lstmt',{id:l.id})},
 details(u){const l=u.party;const r=[['GSTIN',l.gstin],['PAN',l.pan||(isGstin(l.gstin)?l.gstin.slice(2,12):'')],['State',STATE_NAME[l.state]],['Phone',l.phone],['Address',l.address]];return para(`<b>${esc(l.name)}</b>`)+table(['Detail','Saved in the ledger'],r.map(([k,v])=>`<tr><td>${k}</td><td>${v?esc(v):'<span class="muted">Not entered</span>'}</td></tr>`))+btn('Open ledger','ledger-form',{id:l.id})},
 reg(u,x){const p=perOf(u);const sale=x.side==='sales';const [a,b]=sale?['sales','creditnote']:['purchase','debitnote'];const lim=limit(u),less=u.has('below','under')||/less than/.test(u.q);const list=vSorted().filter(v=>(v.type===a||(v.type===b&&!lim))&&inPeriod(v,p)&&(!u.party||v.party===u.party.id)&&(!lim||(less?v.tot.total<lim:v.tot.total>lim)));
  const s=(t,k)=>r2(list.filter(v=>v.type===t).reduce((q,v)=>q+(v.tot?.[k]||0),0));const word=sale?'Sales':'Purchases';const main=list.filter(v=>v.type===a),ret=list.length-main.length;
  if(!list.length)return para(`No ${word.toLowerCase()}${forParty(u.party)}${lim?` ${less?'below':'above'} ${rs(lim)}`:''} ${p.label}.`);
  let h=para(`${word}${forParty(u.party)}${lim?` ${less?'below':'above'} ${rs(lim)}`:''} ${p.label}: <b>${rs(s(a,'total'))}</b> in ${plural(main.length,'bill')}. That is ${rs(s(a,'taxable'))} before GST.`+(ret?` Returns were ${rs(s(b,'total'))}, so the net is <b>${rs(s(a,'total')-s(b,'total'))}</b>.`:''));
  if(x.top||(!u.party&&!lim&&main.length>6)){const by={};for(const v of list)by[v.party]=(by[v.party]||0)+(v.type===a?1:-1)*(v.tot?.total||0);const t=Object.entries(by).sort((m,n)=>n[1]-m[1]).slice(0,8);h+=table([sale?'Customer':'Supplier','#Net amount'],t.map(([id,n])=>`<tr class="click" data-ask="${esc('Balance of '+lname(id))}"><td>${esc(lname(id))}</td><td class="n">${inr(n)}</td></tr>`))}
  else h+=vRows([...list].reverse());return h+btn(sale?'Sales register':'Purchase register',sale?'sreg':'preg')},
 money(u,x){const p=perOf(u);const list=vSorted().filter(v=>v.type===x.type&&inPeriod(v,p)&&(!u.party||(v.rows||[]).some(r=>r.l===u.party.id)));const word=x.type==='payment'?'Payments':'Receipts';const tot=list.reduce((a,v)=>a+(v.rows||[]).filter(r=>!u.party||r.l===u.party.id).reduce((s,r)=>s+(+r.amt||0),0),0);
  if(!list.length)return para(`No ${word.toLowerCase()} entered${forParty(u.party)} ${p.label}.`);return para(`${word}${forParty(u.party)} ${p.label}: <b>${rs(tot)}</b> in ${plural(list.length,'entry','entries')}.`)+vRows([...list].reverse())},
 gst(u){const p=perOf(u);const T={o:{taxable:0,cgst:0,sgst:0,igst:0},i:{taxable:0,cgst:0,sgst:0,igst:0}};for(const v of vSorted()){if(!inPeriod(v,p)||(u.party&&v.party!==u.party.id))continue;const s={sales:['o',1],creditnote:['o',-1],purchase:['i',1],debitnote:['i',-1]}[v.type];if(s)for(const k in T.o)T[s[0]][k]+=s[1]*(v.tot?.[k]||0)}
  const sum=t=>r2(t.cgst+t.sgst+t.igst);const o=sum(T.o),i=sum(T.i);const row=(n,t)=>`<tr><td>${n}</td><td class="n">${inr(t.taxable)}</td><td class="n">${inr(t.igst)}</td><td class="n">${inr(t.cgst)}</td><td class="n">${inr(t.sgst)}</td></tr>`;
  return para(`GST${forParty(u.party)} ${p.label}: output <b>${rs(o)}</b>, input <b>${rs(i)}</b>. ${o>=i?`The difference to pay is about <b>${rs(o-i)}</b>.`:`Input is more by <b>${rs(i-o)}</b>.`}`)+table(['','#Taxable','#IGST','#CGST','#SGST'],[row('Sales (output)',T.o),row('Purchases (input)',T.i)])+'<p class="hint">Before set-off rules and earlier credit. Match input GST with GSTR-2B before filing.</p>'+btn('GSTR-3B','gstr3b')+btn('GSTR-1','gstr1')},
 profit(u){const p=perOf(u);const e=p.to>todayISO()?todayISO():p.to;const r=plFor(p.from,e);return para(`${r.np>=0?'Net profit':'Net loss'} from ${fmtD(p.from)} to ${fmtD(e)}: <b>${rs(Math.abs(r.np))}</b>. Gross ${r.gp>=0?'profit':'loss'} is ${rs(Math.abs(r.gp))}.`)+para(`<span class="muted">Sales ${rs(-r.sales.t)}, purchases ${rs(r.pur.t)}, direct expenses ${rs(r.de.t)}, other expenses ${rs(r.ie.t)}, closing stock ${rs(r.cs)}. Bills posted without stock items do not count as stock, so profit looks lower while those goods are unsold.</span>`)+btn('Profit & loss','pl')},
 expense(u){const p=perOf(u);const r=plFor(p.from,p.to);const rows=[...r.de.rows,...r.ie.rows].sort((a,b)=>b[1]-a[1]);if(!rows.length)return para(`No expenses entered ${p.label}.`);return para(`Expenses ${p.label}: <b>${rs(r.de.t+r.ie.t)}</b>, not counting purchases.`)+table(['Expense','#Amount'],rows.slice(0,12).map(([l,n])=>`<tr class="click" data-go="lstmt" data-p='${esc(JSON.stringify({id:l.id}))}'><td>${esc(l.name)}</td><td class="n">${inr(n)}</td></tr>`))},
 cash(){const ls=ledgersIn('cash','bank','bod');const t=r2(ls.reduce((a,l)=>a+balOf(l),0));return para(`Cash and bank as of today: <b>${drcr(t)}</b>.`)+table(['Account','#Balance'],ls.map(l=>`<tr class="click" data-go="lstmt" data-p='${esc(JSON.stringify({id:l.id}))}'><td>${esc(l.name)}</td><td class="n">${drcr(balOf(l))}</td></tr>`))},
 stock(u,x){const st=stockAt(todayISO());const it=x.items||[];if(!it.length)return para(`Stock today is worth <b>${rs(st.__total)}</b> at average cost, with ${inr(st.__pcs,0)} pieces.`)+btn('Stock summary','stock');
  const q=it.reduce((a,i)=>a+(st[i.id]?.qty||0),0);const units=new Set(it.map(i=>i.unit||'PCS'));return para(`${it.length===1?`<b>${esc(it[0].name)}</b>`:`${it.length} matching items`}: <b>${units.size===1?inr(q,Number.isInteger(q)?0:3)+' '+esc([...units][0]):'see below'}</b> in stock today.`)+table(['Item','#Stock'],it.slice(0,15).map(i=>`<tr class="click" data-go="item-form" data-p='${esc(JSON.stringify({id:i.id}))}'><td>${esc(i.name)}</td><td class="n">${inr(st[i.id]?.qty||0,Number.isInteger(st[i.id]?.qty||0)?0:3)} ${esc(i.unit||'PCS')}</td></tr>`))+(it.length>15?`<p class="hint">Showing 15 of ${it.length}.</p>`:'')},
 list(u,x={}){const lim=limit(u),less=u.has('below','under')||/less than/.test(u.q);const l=vSorted().filter(v=>(x.any||VT[v.type]?.inv)&&inPeriod(v,u.period)&&(!u.party||v.party===u.party.id)&&(!lim||(less?v.tot?.total<lim:v.tot?.total>lim)));if(x.sort)l.sort((a,b)=>(a.tot?.total||0)-(b.tot?.total||0));
  const w=x.any?['entry','entries']:['bill'];if(!l.length)return para(`No ${x.any?'entries':'bills'}${forParty(u.party)}${lim?` ${less?'below':'above'} ${rs(lim)}`:''}${u.period?' '+u.period.label:''}.`);
  return para(`<b>${plural(l.length,...w)}</b>${forParty(u.party)}${lim?` ${less?'below':'above'} ${rs(lim)}`:''}${u.period?' '+u.period.label:''}, worth ${rs(l.reduce((a,v)=>a+(v.tot?.total||0),0))}. ${x.sort?'Largest first.':'Newest first.'}`)+vRows([...l].reverse(),Math.min(x.max||10,30))},
 amount(u){const n=u.amts[0];const r=vSorted().filter(v=>Math.abs((v.tot?.total||0)-n)<1||Math.abs((v.tot?.taxable||0)-n)<1);return r.length?para(`${plural(r.length,'entry','entries')} with the amount <b>${rs(n)}</b>.`)+vRows(r.reverse()):para(`No entry has the amount <b>${rs(n)}</b>.`)},
 entry(u,x){const id='e'+(++CHAT.n);CHAT.cards[id]={type:x.type,party:u.party.id};const banks=ledgersIn('cash','bank','bod');const m=/\b(upi|neft|rtgs|imps|cheque|card)\b/.exec(u.q);const mode=m?{upi:'UPI',cheque:'Cheque',card:'Card'}[m[1]]||m[1].toUpperCase():/\bbank\b/.test(u.q)?'NEFT':'Cash';
  const real=banks.filter(l=>!inGroup(l.group,'cash'));const acc=mode==='Cash'?banks.find(l=>inGroup(l.group,'cash')):(real.find(l=>partyToks(l).some(t=>t!=='bank'&&u.low.includes(t)))||(real.length===1?real[0]:null));
  const bills=billsFor(u.party.id,x.type==='payment'?'p':'r').filter(b=>b.pending>0.009);const hit=bills.filter(b=>Math.abs(b.pending-u.amts[0])<1);const ins=(/\b(?:utr|cheque|ref(?:erence)?)\s*(?:no|number|#)?\.?\s*([a-z]*\d[a-z0-9]*)/.exec(u.low)||[])[1]||'';
  const d=u.period?.from===u.period?.to&&u.period?u.period.to:todayISO();const w=x.type==='payment'?'Payment to':'Receipt from';
  return para('Please check this entry. It is saved only when you press the button.')+`<div class="card as-entry" data-card="${id}"><b>${w} ${esc(u.party.name)}</b><div class="form">
   <div class="f"><label for="${id}a">Amount</label><input id="${id}a" name="amt" inputmode="decimal" value="${u.amts[0]}"></div><div class="f"><label for="${id}d">Date</label><input id="${id}d" name="date" type="date" value="${d}"></div>
   <div class="f"><label for="${id}c">${x.type==='payment'?'Paid from':'Received into'}</label><select id="${id}c" name="account"><option value="">Choose</option>${banks.map(l=>`<option value="${l.id}" ${acc?.id===l.id?'selected':''}>${esc(l.name)}</option>`).join('')}</select></div>
   <div class="f"><label for="${id}m">Mode</label><select id="${id}m" name="mode">${['Cash','Cheque','NEFT','RTGS','IMPS','UPI','Card'].map(z=>`<option ${z===mode?'selected':''}>${z}</option>`).join('')}</select></div>
   <div class="f"><label for="${id}i">Cheque / UTR no.</label><input id="${id}i" name="instNo" value="${esc(ins.toUpperCase())}"></div>
   <div class="f"><label for="${id}r">Against bill</label><select id="${id}r" name="ref"><option value="">On account</option>${bills.map(b=>`<option value="${b.id}" ${hit.length===1&&hit[0].id===b.id?'selected':''}>${esc(b.v.supInv||b.no)} · due ${rs(b.pending)}</option>`).join('')}</select></div></div>
   <div class="bar"><button class="btn pri" type="button" data-post="${id}">Save this ${x.type}</button><span class="hint neg" data-err></span></div></div>`},
 open(u,x){setTimeout(()=>go(x.view),0);return para(`Opening ${esc(x.label)}.`)}
};

/* Picks what to do. Order matters: the most specific meaning comes first. */
function plan(u){const {has,q}=u;const c=CHAT.ctx;
 if(!u.words.length&&!u.period&&!u.amts.length)return['help'];
 if(/^\s*(hello|hi|hey|help|menu|namaste)\s*$/.test(q)||/what can you do|\bhelp\b/.test(q))return['help'];
 if(/^\s*(ok|okay|thanks?|thank you|shukriya|dhanyavad)\b/.test(q)&&u.words.length<4)return['thanks'];
 if(/marked as fine|marked fine/.test(q))return['fine'];
 const question=/^\s*(how|what|which|who|when|where|did|do|does|is|are|was|were|show|list|find|total|check|any)\b/.test(q);
 if(!question&&has('payment','receipt','receive')&&u.amts.length&&/^\s*(add |enter |record |post |create |make |new |i |we |have )*(a |the )?(payment|receipt|receive)\b|\b(add|enter|record|post|create)\b/.test(q)&&!has('above','below','over','under'))return['entry',{type:has('payment')?'payment':'receipt'}];
 if(/^\s*(add|enter|create|new|make|record|post)\b/.test(q)&&has('bill','purchase','sales')&&!has('mail'))return['newbill',{sale:has('sales')}];
 if(has('mail'))return['mail'];
 if(has('scan')&&has('missing','without','no','not','pending','attached','which'))return['scans'];
 const bad=has('mistake','error','problem','duplicate');
 const topical=has('balance','pending','owe','payable','receivable','profit','expense','top','latest');
 if(bad||(has('check','tally')&&!topical)){
  if(has('duplicate'))return['check',{area:['dup'],label:'only for repeats'}];
  if(has('gst','tax','gstin','hsn','itc'))return['check',{area:['gst','master'],label:'at GST and ledger details'}];
  if(has('stock','item','cash'))return['check',{area:['stock'],label:'at stock and cash'}];
  if(has('ledger')&&!u.party)return['check',{area:['master','dup'],label:'at ledgers and repeats'}];
  return['check',{}]}
 const above=has('above','over','below','under')||/more than|less than/.test(q);
 if(u.billNo&&!above&&!MONTHS[u.billNo])return['findBill'];
 if(has('open','goto')||/^\s*go to\b/.test(q)){const w=toks(u.low).filter(t=>!['open','go','to','the','screen','goto','report'].includes(t));let best=null;for(const s of MENU)for(const [,label,view] of s.items){const lt=toks(label);const n=w.filter(t=>lt.some(z=>z===t||z.startsWith(t)&&t.length>3)).length;if(n&&n===w.length&&(!best||lt.length<best.n))best={view,label,n:lt.length}}if(best)return['open',best]}
 if(u.party&&has('gstin','pan','phone','address','number'))return['details'];
 if(has('owe','payable','receivable')||(has('pending')&&!has('bill'))){const side=has('payable')||/\b(we|i) (have to )?(owe|payment)/.test(q)||/\bdo (we|i) owe\b/.test(q)?'p':has('receivable')||/\bowe (us|me)\b/.test(q)?'r':has('supplier')?'p':has('customer')?'r':'';return['owe',{side}]}
 if(has('pending'))return['unpaid'];
 if(has('gst','tax','itc','cgst','sgst','igst'))return['gst'];
 if(has('profit','loss'))return['profit'];
 if(has('expense')&&!u.party)return['expense'];
 if(has('stock','item','fabric')){return['stock',{items:matchItem(u.words)}]}
 if(has('top')&&(has('customer')||has('sales')))return['reg',{side:'sales',top:true}];
 if(has('top')&&(has('supplier')||has('purchase')||has('party')))return['reg',{side:'purchase',top:true}];
 if(has('latest')||(has('last')&&!u.period&&has('bill','entry','voucher')))return['list',{any:has('entry','voucher'),max:+(/\b(?:last|latest) (\d{1,2})\b/.exec(q)||[])[1]||(has('entry','voucher')?8:5)}];
 if(has('top')&&has('bill'))return['list',{sort:true}];
 if(has('purchase','supplier'))return['reg',{side:'purchase'}];
 if(has('sales','customer'))return['reg',{side:'sales'}];
 if(has('payment'))return['money',{type:'payment'}];
 if(has('receipt','receive'))return['money',{type:'receipt'}];
 if(!u.party&&has('cash','bank'))return['cash'];
 if(u.party&&has('balance','ledger','statement'))return['party'];
 if(has('bill'))return['list',{}];
 if(has('entry','voucher'))return['list',{any:true}];
 if(u.party||u.period){if(c.last&&!u.left.length&&(u.period&&!u.party||/^\s*(and|what about|how about|same|for|aur)\b/.test(q)))return['again'];if(u.party)return['party'];return['list',{any:true}]}
 if(u.amts.length&&!u.left.length)return['amount'];
 const it=matchItem(u.words);if(it.length&&u.left.length)return['stock',{items:it}];
 return['unknown']}

const NOPARTY=new Set(['help','thanks','fine','mail','open','profit','expense','cash','stock','newbill','amount','unknown']);
async function answer(raw,pick){const u=understand(raw);
 const m=pick?{l:S.ledgers[pick],left:[]}:(()=>{const ps=Object.values(S.ledgers).filter(isParty);const a=matchLedger(u.words,ps);if(a.l||a.many)return a;const b=matchLedger(u.words,Object.values(S.ledgers).filter(l=>!isParty(l)&&!l.tax));return b.l?b:a})();
 u.party=m.l||null;u.left=m.left||[];
 if(!u.party&&!m.many&&CHAT.ctx.party&&S.ledgers[CHAT.ctx.party]&&/\b(them|their|this party|that party|this supplier|that supplier|his|her|him)\b/.test(u.low))u.party=S.ledgers[CHAT.ctx.party];
 if(m.many)u.party=m.many[0];
 let [name,x={}]=plan(u);if(m.many)u.party=null;
 if(name==='again'){const c=CHAT.ctx;[name,x]=c.last;u.party=u.party||(c.party&&S.ledgers[c.party])||null;u.period=u.period||c.period||null;u.amts=c.amts||[]}
 if(m.many&&!NOPARTY.has(name)){return para('Which one do you mean?')+`<div class="chips as-chips">${m.many.slice(0,8).map(l=>`<button class="chip" type="button" data-ask="${esc(raw)}" data-pick="${esc(l.id)}">${esc(l.name)}</button>`).join('')}</div>`}
 if(name==='thanks')return para('You are welcome.');
 if(name==='newbill')return para(`Scan the bill or add its photo or PDF, and the app fills in the details for you to check. You can also type it in.`)+btn('Scan a bill','scan',{},'pri')+btn(x.sale?'Type a sale':'Type a purchase','vch',{type:x.sale?'sales':'purchase'});
 if(name==='entry'&&!u.party)return para(u.left.length?`I could not find a ledger named <b>${esc(u.left.join(' '))}</b>. Create the ledger first, then tell me again.`:`Tell me the party too, for example: ${x.type==='payment'?'paid':'received'} ${inr(u.amts[0],0)} ${x.type==='payment'?'to':'from'} (party name) by UPI.`)+btn('Create ledger','ledger-form');
 if(name==='unknown')return para('I did not understand that, so I have not guessed. I can only answer from what is in the books. Try one of these:')+chips(['Check all my books','Any duplicate bills?','How much do we owe?','Purchases last month','Which mail bills are pending?','What can you do?']);
 const html=await DO[name](u,x);
 if(!['help','fine','mail','open','entry','amount','findBill'].includes(name))CHAT.ctx={last:[name,x],party:u.party?.id||'',period:u.period,amts:u.amts};else if(u.party)CHAT.ctx.party=u.party.id;
 const lost=u.left.length&&!u.party&&!NOPARTY.has(name)&&name!=='check'||u.left.length&&!u.party&&name==='check'?`<p class="hint">I did not recognise “${esc(u.left.join(' '))}”, so this covers all parties.</p>`:'';
 return lost+html}

/* ---------- actions, always confirmed ---------- */
const findKey=k=>findings().find(f=>f.key===k);
function doFix(f){const x=f.fix;const gone=()=>toast('This has changed since. Ask me to check again.');
 if(x.type==='delete'){const v=S.vouchers[x.id];if(!v)return gone();const files=(v.scan?.files||[]).length;const keep=f.vouchers.map(id=>S.vouchers[id]).find(z=>z&&z.id!==v.id);
  confirmBox(`Delete ${vName(v)}?`,`${v.party?lname(v.party)+', ':''}${fmtD(v.date)}, ${rs(v.tot?.total)} will be removed from the books and stock. ${keep?vName(keep)+' stays.':''}${files&&keep&&!(keep.scan?.files||[]).length?' The scan is attached only to the entry being deleted.':''}`,'Delete',async()=>{const y=S.vouchers[x.id];if(!y||!findKey(f.key))return gone();await del('vouchers',y.id);say(para(`Deleted ${esc(vName(y))}. ${keep?esc(vName(keep))+' is still in the books.':''}`))});return}
 if(x.type==='recalc'){const v=S.vouchers[x.id];if(!v)return gone();const n=JSON.parse(JSON.stringify(v));for(const l of n.lines||[])if(l.gst!==undefined)l.gstSel=l.gst;computeInv(n,{company:S.company,items:S.items});
  confirmBox(`Recalculate ${vName(v)}?`,`Using the quantity, rate, discount and GST % on its lines, the total changes from ${rs(v.tot?.total)} to ${rs(n.tot.total)}, with GST ${rs(n.tot.cgst+n.tot.sgst+n.tot.igst)}. Compare with the paper bill first.`,'Save',async()=>{if(!findKey(f.key))return gone();await put('vouchers',n);say(para(`Recalculated ${esc(vName(n))}. The total is now <b>${rs(n.tot.total)}</b>.`))});return}
 if(x.type==='state'){const l=S.ledgers[x.id];if(!l)return gone();confirmBox(`Change the state of ${l.name}?`,`It changes from ${STATE_NAME[l.state]||l.state} to ${STATE_NAME[x.state]||x.state}. Bills already entered do not change.`,'Change',async()=>{if(!findKey(f.key))return gone();await put('ledgers',{...S.ledgers[x.id],state:x.state});say(para(`${esc(l.name)} is now in ${esc(STATE_NAME[x.state]||x.state)}.`))})}}
async function postEntry(id,card){const c=CHAT.cards[id];const err=$('[data-err]',card);err.textContent='';const g=n=>$(`[name=${n}]`,card).value.trim();const amount=r2(g('amt').replace(/,/g,'')),date=g('date'),account=g('account');
 if(!c||!S.ledgers[c.party]){err.textContent='This party is no longer in the ledgers.';return}
 if(!(amount>0)){err.textContent='Enter an amount.';return}if(!date){err.textContent='Enter a date.';return}if(!S.ledgers[account]){err.textContent='Choose the cash or bank account.';return}
 const nn=nextNo(c.type,date);const v=computeAcc({id:uid('V'),type:c.type,no:nn.no,date,account,mode:g('mode'),instNo:g('instNo'),instDate:'',narr:'',rows:[{l:c.party,amt:amount,side:'',ref:g('ref')}],created:Date.now(),fy:nn.fy,seq:nn.seq,bankDates:{},party:c.party});
 const b=books();const rep=DJChecks.run({...b,vouchers:{...b.vouchers,[v.id]:v}},{today:todayISO()}).filter(f=>f.vouchers.includes(v.id)&&/^(dup-pay|overpaid|date-future)/.test(f.rule));
 const save=async()=>{const again=$(`[data-post="${id}"]`);if(!CHAT.cards[id])return;delete CHAT.cards[id];const n2=nextNo(c.type,date);Object.assign(v,{no:n2.no,seq:n2.seq});if(again)again.disabled=true;await put('vouchers',v);
  const e=CHAT.log.find(z=>z.html.includes(`data-card="${id}"`));if(e)e.html=para('This entry was saved.');say(para(`Saved ${esc(vName(v))}: <b>${rs(amount)}</b> ${c.type==='payment'?'to':'from'} ${esc(lname(c.party))} on ${fmtD(date)}.`)+btn('Open '+v.no,'vch',{type:v.type,id:v.id}))};
 if(rep.length)confirmBox('Save it anyway?',rep[0].title+'. '+rep[0].detail,'Save anyway',save);else await save()}

/* ---------- screen ---------- */
function say(html,who='bot'){CHAT.log.push({who,html});if(CHAT.log.length>80)CHAT.log.shift();paint()}
const bubble=m=>`<div class="as-msg ${m.who}">${m.html}</div>`;
function paint(){const box=$('#asLog');if(!box)return;const last=CHAT.log[CHAT.log.length-1];box.innerHTML=CHAT.log.map(bubble).join('')+(CHAT.busy?'<div class="as-msg bot muted">Looking…</div>':'');
 const el=box.lastElementChild;if(el)el.scrollIntoView({block:last?.who==='bot'&&el.offsetHeight>innerHeight*.6?'start':'nearest'})}
let queue=Promise.resolve();
function submit(text,pick){text=String(text||'').trim();if(!text)return queue;CHAT.log.push({who:'me',html:esc(text)});CHAT.busy=true;paint();
 return queue=queue.then(async()=>{let h;try{h=await answer(text,pick)}catch(e){console.error(e);h=para('Something went wrong while I looked that up: '+esc(e.message||e))}CHAT.busy=false;say(h)})}
VIEWS.assistant={form:true,render:()=>`${head('Ask your books','Checks for mistakes and repeats, and answers questions. Works on this device, free and without internet. Nothing is changed until you confirm.',`<button class="btn" type="button" data-ask="Check all my books">Check everything</button>`)}
 <div id="asLog" class="as-log" role="log" aria-live="polite"></div>
 <div class="as-in"><input id="asQ" type="text" autocomplete="off" enterkeyhint="send" aria-label="Ask about your books" placeholder="Ask, for example: any duplicate bills?" value="${esc(CHAT.draft)}"><button class="btn pri" type="button" id="asGo">Ask</button></div>`,
 after:()=>{if(!CHAT.log.length){const f=findings(),e=f.filter(x=>x.level==='error').length,w=f.length-e;const n=Object.keys(S.vouchers).length;
   CHAT.log.push({who:'bot',html:para(n?(f.length?`I checked ${plural(n,'entry','entries')}: <b>${plural(e,'mistake')}</b> and <b>${plural(w,'point')} to check</b>.`:`I checked ${plural(n,'entry','entries')} and found nothing wrong.`):'There are no entries in the books yet. Once there are, I can check them and answer questions.')+chips([...(f.length?[['Show me','Check all my books']]:[]),'Any duplicate bills?','Which mail bills are pending?','How much do we owe?','GST this month','What can you do?'])})}
  paint();const i=$('#asQ');i.oninput=()=>{CHAT.draft=i.value};const send=()=>{const t=i.value;i.value='';CHAT.draft='';submit(t)};i.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();send()}};$('#asGo').onclick=send;if(!matchMedia('(pointer:coarse)').matches)i.focus({preventScroll:true})}};
document.addEventListener('click',async e=>{const t=e.target;const q=t.closest('[data-ask]');
 if(q&&S.ready&&S.company){e.preventDefault();if(cur.view!=='assistant')go('assistant');submit(q.dataset.ask,q.dataset.pick);return}
 if(!t.closest('#asLog'))return;const more=t.closest('[data-showmore]');
 if(more){const id=more.dataset.showmore;const keys=new Set(CHAT.cards[id]||[]);const h=findingsHTML(findings().filter(f=>keys.has(f.key)),1e9);const m=CHAT.log.find(z=>z.html.includes(`data-more="${id}"`));const box=more.closest('[data-more]');if(m)m.html=m.html.replace(box.outerHTML,()=>h);box.outerHTML=h;return}
 const card=t.closest('.as-find');if(card&&(t.closest('[data-fix]')||t.closest('[data-fine]'))){const f=findKey(card.dataset.key);if(!f){toast('This is already settled.');return}
  if(t.closest('[data-fix]')){doFix(f);return}
  await put('company',{...S.company,checksOk:{...(S.company.checksOk||{}),[f.key]:Date.now()}});const m=CHAT.log.find(z=>z.html.includes(card.outerHTML));if(m)m.html=m.html.replace(card.outerHTML,'');card.remove();toast('Marked as fine. It comes back if the entry changes.');return}
 const post=t.closest('[data-post]');if(post)await postEntry(post.dataset.post,post.closest('[data-card]'))});

const css=document.createElement('style');css.textContent=`.as-log{display:flex;flex-direction:column;gap:10px;padding-bottom:14px}
.as-msg{max-width:min(820px,100%);min-width:0;overflow-wrap:break-word;scroll-margin:72px 0 84px}.as-msg .t td:first-child{min-width:84px}.as-msg p{margin:0 0 8px}.as-msg p:last-child{margin-bottom:0}
.as-msg.bot{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:12px 14px;align-self:flex-start}.as-msg.bot:has(.tw,.as-find,.as-entry){width:min(820px,100%)}
.as-msg.me{align-self:flex-end;background:var(--accent-soft);border-radius:8px;padding:8px 12px;max-width:85%}
.as-msg .tw{margin:8px 0}.as-msg .btn.sm{margin:4px 6px 0 0}.as-chips .chip{padding:6px 12px;font-size:13px}
.as-find{border-top:1px solid var(--line);padding:10px 0}.as-find .muted{margin-top:3px}.as-entry{margin-top:8px}.as-entry .form{margin-top:10px}
.as-in{position:sticky;bottom:0;display:flex;gap:8px;padding:10px 0 calc(10px + env(safe-area-inset-bottom,0px));background:var(--bg)}
.as-in input{flex:1;min-width:0;border:1px solid var(--line);background:var(--panel);border-radius:8px;padding:11px 12px;font-size:16px}.as-in input:focus{border-color:var(--accent);outline:none}.as-in .btn{padding:0 18px}
@media (max-width:860px){.as-in{bottom:calc(58px + env(safe-area-inset-bottom,0px))}.as-msg{scroll-margin-bottom:140px}}`;
document.head.appendChild(css);

/* Menu entry (key 7) and a button in the top strip, so the assistant opens from any screen. */
if(typeof MENU!=='undefined'){const used=new Set(MENU.flatMap(s=>s.items.map(i=>i[0])));const key=['7','8','9','0'].find(k=>!used.has(k))||'';(MENU[0].items).push([key,'Ask your books','assistant'])}
if(typeof GATE!=='undefined'){const g=GATE[''][1].find(x=>x[0]==='Reports');if(g)g[1].unshift(['Ask your books','assistant'])}
const bar=$('.top .status');if(bar){const b=document.createElement('button');b.type='button';b.className='btn sm';b.textContent='Ask';b.title='Ask your books';b.onclick=()=>{if(S.ready&&S.company&&cur.view!=='assistant')(typeof safeGo==='function'?safeGo:go)('assistant')};bar.prepend(b)}
window.DJAsk={answer,understand,submit};
if(S.ready&&S.company){if(location.hash==='#assistant')cur.view='assistant';if(!VIEWS[cur.view]?.form||cur.view==='assistant')render()}else if(location.hash==='#assistant')cur.view='assistant';
})();
