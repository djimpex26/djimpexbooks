/* Gateway layout, dashboard, Go To, report printing and business reports.
   Runs after the main script of app.html and before the app starts; it shares that script's names (S, P, VIEWS, MENU, go, ...). */

/* ---------- helpers ---------- */
const attrP=p=>`data-p='${esc(JSON.stringify(p))}'`;
const nowOr=to=>{const t=todayISO();return to>t?t:to};
const short=n=>{n=+n||0;const a=Math.abs(n),s=n<0?'-':'';const f=x=>x.toLocaleString('en-IN',{maximumFractionDigits:x<10?2:1});
 return s+(a>=1e7?f(a/1e7)+' Cr':a>=1e5?f(a/1e5)+' L':a>=1e3?f(a/1e3)+' K':inr(a,0))};
const monLbl=m=>MON[+m.slice(5)-1]+' '+m.slice(2,4);
/* months of the period, up to the current one (or the last with entries), newest 12 at most */
function periodMonths(){const vs=vSorted();const last=vs.length?vs[vs.length-1].date:'';let to=nowOr(P.to);if(last>to)to=last<P.to?last:P.to;if(to<P.from)to=P.from;
 const out=[];let y=+P.from.slice(0,4),m=+P.from.slice(5,7);for(let i=0;i<240;i++){const k=y+'-'+String(m).padStart(2,'0');if(k>to.slice(0,7))break;out.push(k);if(++m>12){m=1;y++}}return out.slice(-12)}
const inPeriod=()=>vSorted().filter(v=>v.date>=P.from&&v.date<=P.to);
function safeGo(view,p){const f=()=>{formDirty=false;go(view,p||{})};if(VIEWS[cur.view]?.form&&formDirty)confirmBox('Leave without saving?','What you typed on this screen will be lost.','Leave',f);else f()}

/* ---------- figures used by the gateway, dashboard and reports ---------- */
const isMoney=id=>{const l=L(id);return !!l&&(inGroup(l.group,'cash')||inGroup(l.group,'bank')||inGroup(l.group,'bod'))};
const groupBal=(gs,B)=>r2(Object.values(S.ledgers).filter(l=>gs.some(g=>inGroup(l.group,g))).reduce((a,l)=>a+(B[l.id]?.cl||0),0));
/* Unpaid bills of every party on a date. Payments not matched to a bill are set against the oldest bills first,
   so the total always equals the party balances. */
function dueBills(kind,at){return M('due'+kind+at,()=>{const grp=kind==='r'?'sd':'sc',sign=kind==='r'?1:-1,type=kind==='r'?'sales':'purchase',back=kind==='r'?'creditnote':'debitnote';
 const B=balances('0000-01-01',at);const by={},ref={};
 for(const v of vSorted()){if(v.date>at)break;if(v.type===type)(by[v.party]=by[v.party]||[]).push(ref[v.id]={v,party:v.party,amt:v.tot.total,pend:v.tot.total})}
 for(const v of vSorted()){if(v.date>at)break;for(const e of v.entries||[]){const b=e.ref&&ref[e.ref];if(b&&b.party===e.l)b.pend-=kind==='r'?e.cr:e.dr}
  if(v.type===back&&ref[v.refBill])ref[v.refBill].pend-=v.tot.total}
 const bills=[],other=[];
 for(const l of ledgersIn(grp)){const bal=r2((B[l.id]?.cl||0)*sign);const mine=(by[l.id]||[]).filter(b=>r2(b.pend)>0);let extra=r2(mine.reduce((a,b)=>a+b.pend,0)-bal);
  for(const b of mine){const u=Math.min(Math.max(extra,0),b.pend);b.pend=r2(b.pend-u);extra=r2(extra-u);if(b.pend>0){const cd=l.creditDays===undefined||l.creditDays===''?null:+l.creditDays;bills.push({...b,cd,age:daysBetween(b.v.date,at)})}}
  if(extra)other.push({party:l.id,amt:-extra})}
 return{bills,other,total:r2(bills.reduce((a,b)=>a+b.pend,0)+other.reduce((a,b)=>a+b.amt,0))}})}
/* Cash and bank movement of one voucher; transfers between own accounts are nil */
const moneyMove=v=>r2((v.entries||[]).reduce((a,e)=>a+(isMoney(e.l)?e.dr-e.cr:0),0));
function gstNet(from,to){const B=balances(from,to);const s=ids=>ids.reduce((a,id)=>a+(B[id]?.dr||0)-(B[id]?.cr||0),0);const out=r2(-s(['L-ocgst','L-osgst','L-oigst'])),inp=r2(s(['L-icgst','L-isgst','L-iigst']));return{out,inp,net:r2(out-inp)}}

/* ---------- menus ---------- */
const addMenu=(sec,items)=>{let s=MENU.find(x=>x.sec===sec);if(!s)MENU.push(s={sec,items:[]});s.items.push(...items)};
MENU[0].items=[['','Gateway','home'],['D','Dashboard','dash']];
addMenu('Accounts reports',[['','Payments and collections due','due'],['','Cash flow','cashflow'],['','Ratio analysis','ratio'],['','Purchase analysis','buys']]);
addMenu('Inventory reports',[['','Style profit','margin']]);
/* The gateway: [heading, [label, view or '>submenu', params]] */
const GATE={
 '':['Gateway of Books',[
  ['Masters',[['Create','>create'],['Alter','>alter'],['Chart of accounts','coa']]],
  ['Transactions',[['Vouchers','vch-types'],['Day book','daybook'],['Bill scan','scan'],['Mail bills','mailbills']]],
  ['Banking and GST',[['Bank reconciliation','brs'],['GST returns','>gst']]],
  ['Reports',[['Dashboard','dash'],['Balance sheet','bs'],['Profit & loss','pl'],['Stock summary','stock'],['Display more reports','>reports']]],
  ['Company',[['Manufacturing','>make'],['Import, export & backup','backup'],['Company and settings','>company']]]]],
 create:['Create',[['',[['Ledger','ledger-form'],['Stock item','item-form'],['Style (size × colour)','variants'],['Items in bulk','bulk-items'],['Fabric','fabrics']]]]],
 alter:['Alter',[['',[['Ledgers','ledgers'],['Stock items','items'],['Styles (size × colour)','variants'],['Fabrics','fabrics']]]]],
 gst:['GST returns',[['',[['GSTR-1','gstr1'],['GSTR-3B','gstr3b'],['Party-wise bills (HSN & GST)','pbills']]]]],
 make:['Manufacturing',[['',[['Fabrics (kg)','fabrics'],['Production entry','prod'],['Production report','prodreg'],['Fabric calculator','fabcalc']]]]],
 company:['Company and settings',[['',[['Company & GST setup','company'],['Settings','settings'],['Hardware & barcodes','hardware']]]]],
 reports:['Display more reports',[
  ['Accounts',[['Trial balance','tb'],['Ledger','lstmt'],['Cash flow','cashflow'],['Ratio analysis','ratio']]],
  ['Sales and purchases',[['Sales register','sreg'],['Purchase register','preg'],['Purchase analysis','buys'],['Party-wise bills (HSN & GST)','pbills']]],
  ['Outstandings',[['Receivables','outstanding',{kind:'r'}],['Payables','outstanding',{kind:'p'}],['Payments due','due',{kind:'p'}],['Collections due','due',{kind:'r'}]]],
  ['Inventory',[['Custom reports','reports'],['Barcode labels','labels'],['Style profit','margin'],['Parameter matrix','matrix'],['Reorder alerts','reorder'],['Godown & batch','godown'],['Production report','prodreg']]]]]};
const keyOf=v=>{for(const s of MENU)for(const[k,,x]of s.items)if(x===v)return k;return ''};
/* Screens added to the menu elsewhere still appear on the gateway */
function gateSections(id){const secs=(GATE[id]||GATE[''])[1];if(id!=='reports')return secs;
 const known=new Set(['home']);for(const g of Object.values(GATE))for(const[,it]of g[1])for(const x of it)known.add(x[1]);
 const rest=MENU.flatMap(s=>s.items).filter(([,,v])=>!known.has(v)).map(([,t,v])=>[t,v]);return rest.length?[...secs,['More',rest]]:secs}

VIEWS.home={render:p=>{const id=GATE[p.menu]?p.menu:'';const t=todayISO(),ms=t.slice(0,8)+'01';const B=balances('0000-01-01',t);const vs=vSorted();const last=vs[vs.length-1];
 const pay=dueBills('p',t),rec=dueBills('r',t),stk=stockAt(t),gst=gstNet(ms,t),pl=plFor(ms,t);const money=groupBal(['cash','bank','bod'],B);
 const row=(l,s,v,view,pp,cls='')=>`<li><button type="button" data-go="${view}" ${attrP(pp||{})}><span>${l}${s?`<small>${s}</small>`:''}</span><span class="num ${cls}">${v}</span></button></li>`;
 const todo=[];const n=(k,one,many)=>k+' '+(k===1?one:many);
 if(!S.company.state)todo.push(row('Add your GST state','Until then every bill is taxed as CGST + SGST','Set up','company'));
 const old=pay.bills.filter(b=>b.age>45);if(old.length)todo.push(row(n(old.length,'supplier bill','supplier bills')+' older than 45 days','Oldest is '+Math.max(...old.map(b=>b.age))+' days','₹'+inr(old.reduce((a,b)=>a+b.pend,0),0),'due',{kind:'p'}));
 const oldR=rec.bills.filter(b=>b.age>45);if(oldR.length)todo.push(row(n(oldR.length,'customer bill','customer bills')+' older than 45 days','Oldest is '+Math.max(...oldR.map(b=>b.age))+' days','₹'+inr(oldR.reduce((a,b)=>a+b.pend,0),0),'due',{kind:'r'}));
 const neg=Object.values(S.items).filter(i=>(stk[i.id]?.qty||0)<0).length;if(neg)todo.push(row(n(neg,'item has','items have')+' negative stock','Sold or used more than was entered','Check','stock'));
 const low=Object.values(S.items).filter(i=>(+i.reorder||0)>0&&(stk[i.id]?.qty||0)<=+i.reorder).length;if(low)todo.push(row(n(low,'item','items')+' at reorder level','','View','reorder'));
 if(money<0)todo.push(row('Cash and bank is below zero','A receipt or opening balance may be missing','₹'+inr(money,0),'cashflow',{},'neg'));
 const sample=[...Object.values(S.ledgers),...Object.values(S.items),...vs].some(x=>x.sample);
 return `${sample?`<div class="banner"><b>Sample data is loaded.</b> Remove it in <button class="btn link" data-go="company" type="button">Company &amp; GST setup</button> before entering your real books.</div>`:''}
 <div class="gwp"><div class="stack">
  <div class="card gwi"><div><div class="l">Current period</div><div class="v">${periodSub()}</div></div><div><div class="l">Current date</div><div class="v">${fmtD(t)}</div></div>
   <div><div class="l">Company</div><div class="v">${esc(S.company.name)}</div></div><div><div class="l">Date of last entry</div><div class="v">${last?fmtD(last.date):'No entries yet'}</div></div></div>
  <div class="card"><div class="sec-t" style="margin:0 0 4px">Today's position</div><ul class="rows">
   ${row('Cash and bank','As per books','₹'+inr(money,0),'cashflow',{},money<0?'neg':'')}
   ${row('To receive from customers',n(rec.bills.length,'unpaid bill','unpaid bills'),'₹'+inr(rec.total,0),'due',{kind:'r'})}
   ${row('To pay to suppliers',n(pay.bills.length,'unpaid bill','unpaid bills'),'₹'+inr(pay.total,0),'due',{kind:'p'})}
   ${row('Stock in hand',inr(stk.__pcs,0)+' pieces, with fabric at average cost','₹'+inr(stk.__total,0),'stock')}
   ${row('Sales in '+MON[+t.slice(5,7)-1],'Before GST, less returns','₹'+inr(-pl.sales.t,0),'sreg')}
   ${row(gst.net<0?'GST credit this month':'GST to pay this month',`Output ${inr(gst.out,0)}, input ${inr(gst.inp,0)}`,'₹'+inr(Math.abs(gst.net),0),'gstr3b')}</ul></div>
  ${todo.length?`<div class="card"><div class="sec-t" style="margin:0 0 4px">Needs attention</div><ul class="rows">${todo.join('')}</ul></div>`:''}
 </div>
 <div class="gwm" role="menu" aria-label="${esc(GATE[id][0])}"><h2>${esc(GATE[id][0])}</h2>${gateSections(id).map(([h,it])=>`${h?`<h3>${esc(h)}</h3>`:'<div style="height:10px"></div>'}${it.map(([l,v,pp])=>v[0]==='>'?`<button type="button" role="menuitem" data-go="home" ${attrP({menu:v.slice(1)})}><span>${esc(l)}</span><span aria-hidden="true">›</span></button>`:`<button type="button" role="menuitem" data-go="${v}" ${attrP(pp||{})}><span>${esc(l)}</span><kbd>${esc(keyOf(v))}</kbd></button>`).join('')}`).join('')}
 ${id?'<div style="height:10px"></div><button type="button" role="menuitem" data-back><span>Back</span><kbd>Esc</kbd></button>':''}</div></div>`}};

/* ---------- dashboard ---------- */
/* Grouped columns by month. series: [name, css colour, {month: value}] */
function colChart(months,series,view){const mx=Math.max(0,...series.flatMap(s=>months.map(m=>s[2][m]||0)));if(!mx)return '<div class="empty">Nothing entered in this period yet.</div>';
 const mag=10**Math.floor(Math.log10(mx));const top=[1,2,4,6,8,10].map(k=>k*mag).find(k=>k>=mx);
 const every=months.length>8?2:1;
 return `<div class="leg">${series.map(s=>`<span><i style="background:${s[1]}"></i>${esc(s[0])}</span>`).join('')}</div>
 <div class="cc"><div class="ax"><span>₹${short(top)}</span><span>₹${short(top/2)}</span><span>0</span></div>
 <div class="pl">${months.map(m=>{const tip=monLbl(m)+'\n'+series.map(s=>s[0]+': ₹'+inr(s[2][m]||0,0)).join('\n');return `<button type="button" class="m" data-tip="${esc(tip)}" aria-label="${esc(tip.replace(/\n/g,', '))}" data-go="${view}" ${attrP({m})}>${series.map(s=>`<i style="height:${Math.max(0,s[2][m]||0)/top*100}%;background:${s[1]}"></i>`).join('')}</button>`}).join('')}</div>
 <div class="xl">${months.map((m,i)=>`<span>${(months.length-1-i)%every?'':MON[+m.slice(5)-1]}</span>`).join('')}</div></div>
 <details><summary>Show as a table</summary><div class="tw" style="margin-top:6px"><table class="t"><thead><tr><th>Month</th>${series.map(s=>`<th class="n">${esc(s[0])}</th>`).join('')}</tr></thead><tbody>${months.map(m=>`<tr><td>${monLbl(m)}</td>${series.map(s=>`<td class="n">${inr(s[2][m]||0,0)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`}
/* Ranked bars. rows: [label, value, text, view, params] */
function rankBars(rows,empty){if(!rows.length)return `<div class="empty">${empty}</div>`;const mx=Math.max(1,...rows.map(r=>r[1]));
 return rows.map(([l,v,t,view,p])=>`<button type="button" class="hb" data-go="${view}" ${attrP(p||{})}><span class="nm">${esc(l)}</span><span class="num">${t}</span><span class="tr">${v>0?`<i style="width:${v/mx*100}%"></i>`:''}</span></button>`).join('')}
VIEWS.dash={render:()=>{const at=nowOr(P.to);const pl=plFor(P.from,P.to),B=balances('0000-01-01',at),stk=stockAt(at),gst=gstNet(P.from,P.to);const vs=inPeriod();const months=periodMonths();
 const pay=dueBills('p',at),rec=dueBills('r',at);const money=groupBal(['cash','bank','bod'],B);const sales=r2(-pl.sales.t);
 const sm={},pm={},mi={},mo={},sup={},sty={};let kg=0,made=0;
 for(const v of vs){const m=v.date.slice(0,7);const x=v.tot?.taxable||0;const add=(o,k,n)=>o[k]=r2((o[k]||0)+n);
  if(v.type==='sales')add(sm,m,x);if(v.type==='creditnote')add(sm,m,-x);
  if(v.type==='purchase'){add(pm,m,x);add(sup,v.party,x)}if(v.type==='debitnote'){add(pm,m,-x);add(sup,v.party,-x)}
  if(v.type==='sales'||v.type==='creditnote')for(const l of v.lines||[]){const k=S.items[l.item]?.style||l.name||'Other';const o=sty[k]||(sty[k]={q:0,v:0});const s=v.type==='sales'?1:-1;o.q+=s*l.qty;o.v=r2(o.v+s*l.taxable)}
  if(VT[v.type]?.prod){kg+=v.tot?.kg||0;made+=v.tot?.pcs||0}
  const mv=moneyMove(v);if(mv>0)add(mi,m,mv);if(mv<0)add(mo,m,-mv)}
 const AGE=[['Up to 30 days',0,30],['31 to 45 days',31,45],['46 to 90 days',46,90],['Over 90 days',91,1e9]];
 const age=d=>AGE.map(([l,a,b])=>{const x=d.bills.filter(q=>q.age>=a&&q.age<=b);return[l,x.reduce((s,q)=>s+q.pend,0),x.length]});
 const ageBars=(d,k)=>d.bills.length?rankBars(age(d).map(([l,v,c])=>[`${l} (${c} ${c===1?'bill':'bills'})`,v,'₹'+inr(v,0),'due',{kind:k}])):'<div class="empty">Nothing pending.</div>';
 const cat={};for(const i of Object.values(S.items)){const v=stk[i.id]?.val||0;if(v>0){const k=isFabric(i)?'Fabric':i.category||'Other';cat[k]=(cat[k]||0)+v}}
 const top=(o,n=6)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,n);
 const kpi=(l,v,s,view,p,cls='')=>`<button class="kpi" type="button" data-go="${view}" ${attrP(p||{})}><div class="l">${l}</div><div class="v ${cls}">${v}</div><div class="s">${s}</div></button>`;
 const card=(t,h,b)=>`<div class="card"><div class="sec-t">${t}</div><p class="hint">${h}</p>${b}</div>`;
 const due=[['Payables by age','What you owe suppliers, by days since the bill',ageBars(pay,'p')],['Receivables by age','What customers owe you, by days since the bill',ageBars(rec,'r')]];
 return `${head('Dashboard',`${periodSub()} · press any figure to open its report`,'<button class="btn" type="button" data-period>Change period <span class="muted">F2</span></button>')}
 <div class="kpis">${kpi('Net sales','₹'+short(sales),'before GST, less returns','sreg')}${kpi('Purchases','₹'+short(pl.pur.t),'before GST, less returns','buys')}
 ${sales?kpi(pl.gp<0?'Gross loss':'Gross profit','₹'+short(Math.abs(pl.gp)),inr(pl.gp/sales*100,1)+'% of sales','pl',{},pl.gp<0?'neg':'')+kpi(pl.np<0?'Net loss':'Net profit','₹'+short(Math.abs(pl.np)),'after all expenses','pl',{},pl.np<0?'neg':''):kpi('Gross profit','No sales yet','shown once sales are entered','pl')+kpi('Net profit','No sales yet','shown once sales are entered','pl')}
 ${kpi('Cash and bank','₹'+short(money),'at '+fmtD(at),'cashflow',{},money<0?'neg':'')}${kpi('Stock in hand','₹'+short(stk.__total),inr(stk.__pcs,0)+' pieces','stock')}
 ${kpi(gst.net<0?'GST credit':'GST payable','₹'+short(Math.abs(gst.net)),`output ${short(gst.out)}, input ${short(gst.inp)}`,'gstr3b')}${kpi('Pieces made',inr(made,0),kg?`${inr(kg,1)} kg of fabric, ${made?inr(kg*1000/made,0)+' g a piece':''}`:'no production entered','prodreg')}</div>
 <div class="dash">
 ${card('Sales and purchases','Value before GST, by month',colChart(months,[['Sales','var(--s1)',sm],['Purchases','var(--s2)',pm]],'daybook'))}
 ${card('Money in and out','Cash and bank, by month',colChart(months,[['Received','var(--s1)',mi],['Paid','var(--s2)',mo]],'cashflow'))}
 ${due.map(d=>card(...d)).join('')}
 ${card('Top suppliers','Purchases before GST in this period',rankBars(top(sup).filter(x=>x[1]>0).map(([id,v])=>[lname(id),v,'₹'+inr(v,0),'lstmt',{id}]),'No purchases in this period.'))}
 ${card('Best-selling styles','Sales before GST in this period',rankBars(Object.entries(sty).sort((a,b)=>b[1].v-a[1].v).slice(0,6).map(([k,o])=>[k,o.v,`${inr(o.q,0)} pcs · ₹${inr(o.v,0)}`,'margin']),'No sales in this period.'))}
 ${card('Stock by category','Value at average cost',rankBars(top(cat).map(([k,v])=>[k,v,'₹'+inr(v,0),'stock']),'No stock with a value yet.'))}
 </div>`}};

/* ---------- report: payments and collections due ---------- */
VIEWS.due={render:p=>{const kind=p.kind==='r'?'r':'p';const at=nowOr(P.to);const cd=+(p.cd||30);const d=dueBills(kind,at);
 const list=d.bills.map(b=>{const days=b.cd===null?cd:b.cd;const due=addDays(b.v.date,days);return{...b,due,left:daysBetween(at,due),std:b.cd===null}}).sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:0);
 const BK=[['Overdue',x=>x.left<0],['Due in 7 days',x=>x.left>=0&&x.left<=7],['Due in 8 to 15 days',x=>x.left>7&&x.left<=15],['Due in 16 to 30 days',x=>x.left>15&&x.left<=30],['Later',x=>x.left>30]].map(([l,f])=>{const r=list.filter(f);return[l,r,r2(r.reduce((a,b)=>a+b.pend,0))]});
 const body=BK.filter(b=>b[1].length).map(([l,r,t])=>`<tr class="grp"><td>${l}</td><td>${r.length} ${r.length===1?'bill':'bills'}</td><td></td><td></td><td></td><td class="n">${inr(t)}</td><td></td></tr>`+r.map(b=>`<tr class="click" data-go="invoice" ${attrP({id:b.v.id})}><td class="nw">${fmtD(b.due)}</td><td>${esc(lname(b.party))}</td><td>${esc(b.v.supInv||b.v.no)}</td><td class="nw">${fmtD(b.v.date)}</td><td class="n">${inr(b.amt)}</td><td class="n">${inr(b.pend)}</td><td class="n ${b.left<0?'neg':''}">${b.left<0?-b.left+' days late':b.left===0?'today':'in '+b.left+' days'}</td></tr>`).join('')).join('');
 const oth=d.other.length?`<tr class="grp"><td>Without a bill</td><td>Opening balances and advances</td><td></td><td></td><td></td><td class="n">${inr(d.other.reduce((a,x)=>a+x.amt,0))}</td><td></td></tr>`+d.other.map(x=>`<tr class="click" data-go="lstmt" ${attrP({id:x.party})}><td></td><td>${esc(lname(x.party))}</td><td></td><td></td><td></td><td class="n">${inr(x.amt)}</td><td></td></tr>`).join(''):'';
 const std=list.filter(b=>b.std).length;
 return `${head(kind==='p'?'Payments due':'Collections due',`as at ${fmtD(at)} · ${list.length} unpaid ${list.length===1?'bill':'bills'}`,exportBtn(kind==='p'?'payments-due':'collections-due'))}
 <div class="bar"><div class="chips"><button class="chip ${kind==='p'?'on':''}" type="button" data-k="p">To pay suppliers</button><button class="chip ${kind==='r'?'on':''}" type="button" data-k="r">To collect from customers</button></div>
 <div class="f"><label for="dueCd">Credit days when none are set</label><select id="dueCd">${[0,15,30,45,60,90].map(x=>`<option ${x===cd?'selected':''}>${x}</option>`).join('')}</select></div></div>
 ${std?`<p class="hint">${std} of these bills use ${cd} days because their party ledger has no credit days. Set credit days on the ledger for exact dates. Payments not matched to a bill are set against the oldest bills first.</p>`:''}
 <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${BK.map(([l,r,t],i)=>`<div class="kpi" style="cursor:default"><div class="l">${l}</div><div class="v ${i===0&&t?'neg':''}">₹${short(t)}</div><div class="s">${r.length} ${r.length===1?'bill':'bills'}</div></div>`).join('')}</div>
 <div class="tw"><table class="t"><thead><tr><th>Due date</th><th>Party</th><th>Bill no.</th><th>Bill date</th><th class="n">Bill amount</th><th class="n">Pending</th><th class="n">When</th></tr></thead><tbody>${body+oth||'<tr><td colspan="7" class="empty">Nothing pending.</td></tr>'}<tr class="tot"><td colspan="5">Total</td><td class="n">${inr(d.total)}</td><td></td></tr></tbody></table></div>`},
 after:()=>{$$('[data-k]').forEach(b=>b.onclick=()=>{cur.p={...cur.p,kind:b.dataset.k};cur.sel=undefined;render()});$('#dueCd').onchange=e=>{cur.p={...cur.p,cd:e.target.value};if(e.target.value==='0')cur.p.cd='0';render()}}};

/* ---------- report: cash flow, with the cash and bank book of one month ---------- */
VIEWS.cashflow={render:p=>{const money=Object.keys(S.ledgers).filter(isMoney);const balAt=(d,strict)=>{const B=balances('0000-01-01',strict?addDays(d,-1):d);return r2(money.reduce((a,id)=>a+(B[id]?.cl||0),0))};
 const vs=inPeriod().filter(v=>!p.m||v.date.slice(0,7)===p.m).map(v=>({v,x:moneyMove(v)})).filter(r=>r.x);
 const other=v=>{const o=(v.entries||[]).filter(e=>!isMoney(e.l)).sort((a,b)=>(b.dr+b.cr)-(a.dr+a.cr))[0];return o?o.l:''};
 const from=p.m?(p.m+'-01'<P.from?P.from:p.m+'-01'):P.from;let run=balAt(from,true);const op=run;const I=r2(vs.reduce((a,r)=>a+Math.max(r.x,0),0)),O=r2(vs.reduce((a,r)=>a+Math.max(-r.x,0),0));
 if(p.m)return `${head('Cash and bank book',`${MON[+p.m.slice(5)-1]} ${p.m.slice(0,4)} · all cash and bank accounts together`,exportBtn('cash-bank-'+p.m))}
  <div class="tw"><table class="t"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>No.</th><th class="n">Received</th><th class="n">Paid</th><th class="n">Balance</th></tr></thead><tbody><tr class="grp"><td></td><td>Opening balance</td><td></td><td></td><td></td><td></td><td class="n">${inr(op)}</td></tr>
  ${vs.map(({v,x})=>{run=r2(run+x);return `<tr class="click" data-go="${VT[v.type]?.inv?'invoice':'vch'}" ${attrP(VT[v.type]?.inv?{id:v.id}:{type:v.type,id:v.id})}><td>${fmtD(v.date)}</td><td>${esc(lname(other(v)))}</td><td>${esc(VT[v.type]?.name)}</td><td>${esc(v.no)}</td><td class="n">${x>0?inr(x):''}</td><td class="n">${x<0?inr(-x):''}</td><td class="n ${run<0?'neg':''}">${inr(run)}</td></tr>`}).join('')}
  <tr class="tot"><td colspan="4">Total</td><td class="n">${inr(I)}</td><td class="n">${inr(O)}</td><td class="n">${inr(run)}</td></tr></tbody></table></div>`;
 const by={},why={};for(const{v,x}of vs){const m=v.date.slice(0,7);const o=by[m]||(by[m]=[0,0]);const g=G[L(other(v))?.group]?.name||'Other';const w=why[g]||(why[g]=[0,0]);const k=x>0?0:1;o[k]+=Math.abs(x);w[k]+=Math.abs(x)}
 const ms=[...new Set([...periodMonths(),...Object.keys(by)])].sort();
 return `${head('Cash flow',periodSub()+' · cash and bank accounts, transfers between them left out',exportBtn('cash-flow'))}
 <div class="tw"><table class="t"><thead><tr><th>Month</th><th class="n">Opening</th><th class="n">Received</th><th class="n">Paid</th><th class="n">Net</th><th class="n">Closing</th></tr></thead><tbody>
 ${ms.map(m=>{const[i,o]=by[m]||[0,0];const a=run;run=r2(run+i-o);return `<tr class="click" data-go="cashflow" ${attrP({m})}><td>${MON[+m.slice(5)-1]} ${m.slice(0,4)}</td><td class="n">${inr(a)}</td><td class="n">${amt(i)}</td><td class="n">${amt(o)}</td><td class="n ${i-o<0?'neg':''}">${amt(i-o)}</td><td class="n ${run<0?'neg':''}">${inr(run)}</td></tr>`}).join('')}
 <tr class="tot"><td>Total</td><td class="n">${inr(op)}</td><td class="n">${inr(I)}</td><td class="n">${inr(O)}</td><td class="n">${inr(I-O)}</td><td class="n">${inr(run)}</td></tr></tbody></table></div>
 <div class="sec-t">Where the money came from and went</div><div class="tw"><table class="t"><thead><tr><th>Group</th><th class="n">Received</th><th class="n">Paid</th></tr></thead><tbody>${Object.entries(why).sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]).map(([g,[i,o]])=>`<tr><td>${esc(g)}</td><td class="n">${amt(i)}</td><td class="n">${amt(o)}</td></tr>`).join('')||'<tr><td colspan="3" class="empty">No receipts or payments in this period. Enter them with F6 and F5.</td></tr>'}</tbody></table></div>`}};

/* ---------- report: ratio analysis ---------- */
VIEWS.ratio={render:()=>{const at=nowOr(P.to);const B=balances('0000-01-01',at),pl=plFor(P.from,at),stk=stockAt(at).__total;const g=(...x)=>groupBal(x,B);
 const ca=r2(g('ca')+stk),cl=-g('cl'),deb=g('sd'),cred=-g('sc'),cash=g('cash'),bank=g('bank'),od=-g('bod'),loan=-g('loan'),cap=r2(-g('cap')+profitToDate(at));
 const sales=r2(-pl.sales.t),pur=pl.pur.t;const days=Math.max(1,daysBetween(P.from,at)+1);const cogs=r2(pl.os+pur+pl.de.t-pl.cs);
 const R=(a,b,f)=>b>0?f(a/b):'Not available';const pc=x=>inr(x*100,1)+'%',to1=x=>inr(x)+' : 1',dd=x=>inr(x*days,0)+' days';
 const tb=(t,rows)=>`<div><div class="sec-t">${t}</div><div class="tw"><table class="t"><tbody>${rows.map(([l,v,h,view,p])=>`<tr class="${view?'click':''}" ${view?`data-go="${view}" ${attrP(p||{})}`:''}><td>${l}${h?`<div class="muted" style="font-size:12px">${h}</div>`:''}</td><td class="n">${v}</td></tr>`).join('')}</tbody></table></div></div>`;
 return `${head('Ratio analysis',`${fmtD(P.from)} to ${fmtD(at)}`,exportBtn('ratio-analysis'))}<div class="side2">
 ${tb('Principal figures',[['Working capital',inr(ca-cl),'Current assets with stock, less current liabilities','bs'],['Cash in hand',inr(cash),'','cashflow'],['Bank accounts',inr(bank),'','brs'],['Bank OD / CC',inr(od),'','bs'],['Sundry debtors',inr(deb),'','outstanding',{kind:'r'}],['Sundry creditors',inr(cred),'','outstanding',{kind:'p'}],['Sales',inr(sales),'','sreg'],['Purchases',inr(pur),'','preg'],['Closing stock',inr(stk),'','stock'],['Net profit',inr(pl.np),'','pl']])}
 ${tb('Principal ratios',[['Current ratio',R(ca,cl,to1),'Current assets ÷ current liabilities'],['Quick ratio',R(ca-stk,cl,to1),'The same without stock'],['Debt to own funds',R(loan,cap,to1),'Loans ÷ capital and profit'],['Gross profit',R(pl.gp,sales,pc),'Share of sales'],['Net profit',R(pl.np,sales,pc),'Share of sales'],['Operating cost',R(cogs+pl.ie.t,sales,pc),'Cost of goods and expenses as a share of sales'],['Customers pay in',R(deb,sales,dd),'Debtors ÷ sales a day'],['You pay suppliers in',R(cred,pur,dd),'Creditors ÷ purchases a day'],['Stock lasts',R(stk,cogs,dd),'Stock ÷ cost of goods sold a day']])}</div>`}};

/* ---------- report: purchase analysis ---------- */
VIEWS.buys={render:p=>{const by=p.by||'party';const vs=inPeriod().filter(v=>v.type==='purchase'||v.type==='debitnote');const R={},ms=new Set();let T=0;
 for(const v of vs){const s=v.type==='purchase'?1:-1,m=v.date.slice(0,7);ms.add(m);for(const l of v.lines||[]){const k=by==='party'?v.party:by==='hsn'?(l.hsn||'No HSN'):by==='gst'?l.gst+'%':(lname(v.ledger||'L-pur'));const o=R[k]||(R[k]={t:0,tax:0,m:{},b:new Set()});const x=s*l.taxable;o.t+=x;o.tax+=s*(l.cgst+l.sgst+l.igst);o.m[m]=(o.m[m]||0)+x;o.b.add(v.id);T+=x}}
 const M2=[...ms].sort();const rows=Object.entries(R).sort((a,b)=>b[1].t-a[1].t);const X=rows.reduce((a,r)=>a+r[1].tax,0);
 const BY=[['party','Supplier'],['hsn','HSN code'],['gst','GST rate'],['ledger','Purchase ledger']];
 return `${head('Purchase analysis',`${periodSub()} · value before GST, returns deducted`,exportBtn('purchase-analysis'))}
 <div class="chips" style="margin-bottom:12px">${BY.map(([k,l])=>`<button class="chip ${k===by?'on':''}" type="button" data-by="${k}">By ${l[0]==='H'||l[0]==='G'?l:l.toLowerCase()}</button>`).join('')}</div>
 <div class="tw"><table class="t"><thead><tr><th>${BY.find(b=>b[0]===by)[1]}</th><th class="n">Bills</th>${M2.map(m=>`<th class="n">${monLbl(m)}</th>`).join('')}<th class="n">Total</th><th class="n">Share</th><th class="n">GST</th></tr></thead><tbody>
 ${rows.map(([k,o])=>`<tr ${by==='party'?`class="click" data-go="pbills" ${attrP({id:k,kind:'p'})}`:''}><td>${esc(by==='party'?lname(k):k)}</td><td class="n">${o.b.size}</td>${M2.map(m=>`<td class="n">${o.m[m]?inr(o.m[m],0):''}</td>`).join('')}<td class="n">${inr(o.t)}</td><td class="n">${T?inr(o.t/T*100,1)+'%':''}</td><td class="n">${inr(o.tax)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No purchases in this period.</td></tr>'}
 <tr class="tot"><td>Total</td><td class="n">${vs.length}</td>${M2.map(m=>`<td class="n">${inr(rows.reduce((a,r)=>a+(r[1].m[m]||0),0),0)}</td>`).join('')}<td class="n">${inr(T)}</td><td class="n">${T?'100%':''}</td><td class="n">${inr(X)}</td></tr></tbody></table></div>`},
 after:()=>$$('[data-by]').forEach(b=>b.onclick=()=>{cur.p={by:b.dataset.by};cur.sel=undefined;render()})};

/* ---------- report: profit by style ---------- */
VIEWS.margin={render:p=>{const by=p.by||'style';const a=stockAt(P.from,true),b=stockAt(P.to);const val={};
 for(const v of inPeriod())if(v.type==='sales'||v.type==='creditnote')for(const l of v.lines||[]){const s=v.type==='sales'?1:-1;const it=S.items[l.item];const k=it?(it[by]||'(none)'):'Lines without a stock item';const o=val[k]||(val[k]={q:0,v:0,ids:new Set(),nc:0});o.q+=s*l.qty;o.v+=s*l.taxable;if(it)o.ids.add(it.id);else o.nc+=l.qty}
 const rows=Object.entries(val).map(([k,o])=>{let c=0;for(const id of o.ids){c+=(b[id]?.cogs||0)-(a[id]?.cogs||0);o.nc+=(b[id]?.nocost||0)-(a[id]?.nocost||0)}let left=0;for(const i of Object.values(S.items))if((i[by]||'(none)')===k&&!isFabric(i))left+=b[i.id]?.qty||0;return{k,...o,c:r2(c),m:r2(o.v-c),known:!(o.nc>0),left}}).sort((x,y)=>(y.known-x.known)||(y.m-x.m));
 const T=rows.reduce((t,r)=>{t.q+=r.q;t.v+=r.v;if(r.known){t.kv+=r.v;t.c+=r.c;t.m+=r.m}return t},{q:0,v:0,kv:0,c:0,m:0});const un=rows.some(r=>!r.known);
 return `${head('Style profit',`${periodSub()} · sales before GST less average cost of the pieces sold`,exportBtn('style-profit'))}
 <div class="bar"><div class="f"><label for="mgBy">Show by</label><select id="mgBy">${PARAMSf().map(([k,l])=>`<option value="${k}" ${k===by?'selected':''}>${esc(l)}</option>`).join('')}</select></div></div>
 ${un?'<p class="hint">Where the cost is not known, profit is left blank and kept out of the profit total. Enter a purchase rate on the item, or its purchase or production, to see it.</p>':''}
 <div class="tw"><table class="t"><thead><tr><th>${esc(PARAMSf().find(x=>x[0]===by)?.[1]||'Style')}</th><th class="n">Pieces sold</th><th class="n">Sales</th><th class="n">Average price</th><th class="n">Cost</th><th class="n">Profit</th><th class="n">Profit %</th><th class="n">Pieces left</th></tr></thead><tbody>
 ${rows.map(r=>`<tr class="click" data-go="matrix"><td>${esc(r.k)}</td><td class="n">${inr(r.q,0)}</td><td class="n">${inr(r.v)}</td><td class="n">${r.q?inr(r.v/r.q):''}</td><td class="n">${r.known?inr(r.c):'<span class="muted">not known</span>'}</td><td class="n ${r.known&&r.m<0?'neg':''}">${r.known?inr(r.m):''}</td><td class="n">${r.known&&r.v?inr(r.m/r.v*100,1)+'%':''}</td><td class="n">${inr(r.left,0)}</td></tr>`).join('')||'<tr><td colspan="8" class="empty">No sales in this period.</td></tr>'}
 ${rows.length?`<tr class="tot"><td>Total</td><td class="n">${inr(T.q,0)}</td><td class="n">${inr(T.v)}</td><td class="n">${T.q?inr(T.v/T.q):''}</td><td class="n">${inr(T.c)}</td><td class="n">${inr(T.m)}</td><td class="n">${T.kv?inr(T.m/T.kv*100,1)+'%':''}</td><td></td></tr>`:''}</tbody></table></div>`},
 after:()=>{$('#mgBy').onchange=e=>{cur.p={by:e.target.value};render()}}};

/* ---------- printing and PDF of any report ---------- */
/* The report on screen as blocks of rows: [{title, rows:[{k:'h'|'grp'|'tot'|'', c:[{t, n, s}]}]}]. `all` also takes closed groups. */
function reportBlocks(all){const out=[];const txt=c=>{const i=c.querySelector('input,select');return(i?(i.selectedOptions?i.selectedOptions[0]?.text||'':i.value):c.innerText).replace(/\s+/g,' ').trim()};
 for(const el of $$('main table.t, main .side2>.card')){if(el.matches('table')){const h=el.closest('.tw')?.previousElementSibling;
   out.push({title:h?.matches('.sec-t')?h.textContent:'',rows:[...el.rows].map(tr=>({k:tr.closest('thead')?'h':tr.classList.contains('tot')?'tot':tr.classList.contains('grp')?'grp':'',c:[...tr.cells].map(c=>({t:txt(c),n:c.classList.contains('n'),s:c.colSpan||1}))}))})}
  else{const rows=[...el.querySelectorAll('.acc-row')].filter(r=>all||!r.closest('details:not([open])')||r.closest('summary')).map(r=>({k:r.classList.contains('tot')?'tot':r===el.querySelector('.acc-row')?'h':r.classList.contains('hd')?'grp':'',c:[{t:(r.matches('.l3')?'      ':r.matches('.l2')?'   ':'')+(r.children[0]?.textContent||''),n:false,s:1},{t:r.children[1]?.textContent||'',n:true,s:1}]}));if(rows.length)out.push({title:'',rows})}}
 return out}
const reportHead=()=>{const c=S.company||{};return{co:c.name||'',l2:[c.address,c.city,c.pincode].filter(Boolean).join(', '),l3:c.gstin?'GSTIN '+c.gstin:'',title:$('main h1')?.textContent||'Report',sub:($('main .ph .sub')?.textContent||'').replace(/ · (click|press).*$/,'')}};
function printReport(){const b=reportBlocks();if(!b.length){toast('There is no report on this screen to print.');return}if(!canPrint())return reportPDF();
 const h=reportHead();let el=$('#printArea');if(!el){el=document.createElement('div');el.id='printArea';document.body.appendChild(el)}
 const row=(r,t)=>`<tr class="${r.k}">${r.c.map(c=>`<${t} colspan="${c.s}" class="${c.n?'n':''}" style="white-space:${c.n?'nowrap':'pre-wrap'}">${esc(c.t)}</${t}>`).join('')}</tr>`;
 el.innerHTML=`<h1>${esc(h.co)}</h1>${h.l2?`<p>${esc(h.l2)}</p>`:''}${h.l3?`<p>${esc(h.l3)}</p>`:''}<h2>${esc(h.title)}</h2><p>${esc(h.sub)}</p>${b.map(x=>`${x.title?`<h3>${esc(x.title)}</h3>`:''}<table><thead>${x.rows.filter(r=>r.k==='h').map(r=>row(r,'th')).join('')}</thead><tbody>${x.rows.filter(r=>r.k!=='h').map(r=>row(r,'td')).join('')}</tbody></table>`).join('')}`;
 document.body.classList.add('prn');const done=()=>{document.body.classList.remove('prn');window.removeEventListener('afterprint',done)};window.addEventListener('afterprint',done);window.print()}
/* Standard PDF fonts have no rupee sign and only Western letters */
const pdfTxt=s=>String(s).replace(/₹\s?/g,'Rs ').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/…/g,'...').replace(/→/g,'to').replace(/[^\x20-\xff]/g,'');
function buildReportPDF(){const blocks=reportBlocks();const h=reportHead();const fs=8.5,lh=10.5,pad=4,mg=32;
 const cols=b=>Math.max(...b.rows.map(r=>r.c.reduce((a,c)=>a+c.s,0)));
 let pdf=new jspdf.jsPDF({unit:'pt',format:'a4'});pdf.setFontSize(fs);
 const measure=b=>{const n=cols(b),w=Array(n).fill(18),num=Array(n).fill(false);pdf.setFont('helvetica','bold');for(const r of b.rows){let i=0;for(const c of r.c){if(c.s===1){w[i]=Math.max(w[i],pdf.getTextWidth(pdfTxt(c.t))+pad*2);if(c.n)num[i]=true}i+=c.s}}return{w,num}};
 const ms=blocks.map(measure);if(Math.max(...ms.map(m=>m.w.reduce((a,x)=>a+Math.min(x,160),0)))>595-mg*2){pdf=new jspdf.jsPDF({unit:'pt',format:'a4',orientation:'landscape'})}
 const W=pdf.internal.pageSize.getWidth(),H=pdf.internal.pageSize.getHeight(),avail=W-mg*2;let y=mg+6;
 const mid=(t,size,bold)=>{if(!t)return;pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);for(const l of pdf.splitTextToSize(pdfTxt(t),avail)){pdf.text(l,W/2,y,{align:'center'});y+=size+3}};
 mid(h.co,14,true);mid(h.l2,8.5);mid(h.l3,8.5);y+=4;mid(h.title,11.5,true);mid(h.sub,8.5);y+=4;
 blocks.forEach((b,bi)=>{const{w,num}=ms[bi];let tot=w.reduce((a,x)=>a+x,0);
  if(tot>avail){const fix=w.reduce((a,x,i)=>a+(num[i]?x:0),0),flex=tot-fix;const room=avail-fix;if(room>flex*.25)w.forEach((x,i)=>{if(!num[i])w[i]=x*room/flex});else w.forEach((x,i)=>w[i]=x*avail/tot)}
  else{const fi=num.indexOf(false);w[fi<0?0:fi]+=avail-tot}
  const X=[mg];w.forEach((x,i)=>X.push(X[i]+x));
  const draw=r=>{pdf.setFont('helvetica',r.k?'bold':'normal');pdf.setFontSize(fs);let i=0;const cells=r.c.map(c=>{const x0=X[i],x1=X[Math.min(i+c.s,X.length-1)];i+=c.s;const ind=/^ */.exec(c.t)[0].length*3;return{c,x0:x0+ind,x1,l:pdf.splitTextToSize(pdfTxt(c.t.trim()),Math.max(10,x1-x0-pad*2-ind+.5))}});
   const rows=Math.max(1,...cells.map(c=>c.l.length));const hh=rows*lh+4;if(y+hh>H-mg-12){pdf.addPage();y=mg;if(r.k!=='h')b.rows.filter(q=>q.k==='h').forEach(draw);pdf.setFont('helvetica',r.k?'bold':'normal')}
   if(r.k==='h'){pdf.setFillColor(238,241,244);pdf.rect(mg,y,avail,hh,'F')}
   for(const c of cells)c.l.forEach((t,k)=>pdf.text(t,c.c.n?c.x1-pad:c.x0+pad,y+lh*(k+1)-1,{align:c.c.n?'right':'left'}));
   y+=hh;pdf.setDrawColor(...(r.k==='h'||r.k==='tot'?[60,60,60]:[215,222,229]));pdf.setLineWidth(.5);pdf.line(mg,y,W-mg,y);if(r.k==='tot')pdf.line(mg,y-hh,W-mg,y-hh)};
  if(b.title){if(y>H-90){pdf.addPage();y=mg}pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.text(pdfTxt(b.title),mg,y+12);y+=18}
  b.rows.forEach(draw);y+=12});
 const n=pdf.getNumberOfPages();for(let i=1;i<=n;i++){pdf.setPage(i);pdf.setFont('helvetica','normal');pdf.setFontSize(7.5);pdf.text(`Printed ${fmtD(todayISO())}`,mg,H-18);pdf.text(`Page ${i} of ${n}`,W-mg,H-18,{align:'right'})}
 return pdf}
async function reportPDF(){if(!reportBlocks().length){toast('There is no report on this screen.');return}
 try{if(!window.jspdf)throw new Error('the PDF tools did not load');await saveFile((reportHead().title+' '+todayISO()).replace(/[^\w-]+/g,'_')+'.pdf',buildReportPDF().output('blob'))}catch(e){toast('Could not build the PDF: '+e.message)}}

/* ---------- period (F2) ---------- */
function setPeriod(a,b){P.from=a;P.to=b;$('#pFrom').value=a;$('#pTo').value=b;$('#modalRoot').innerHTML='';cur.sel=undefined;if(VIEWS[cur.view]?.form)drawShell();else{if(cur.view==='cashflow'&&cur.p.m)cur.p={};render()}}
function periodBox(){if(!S.ready||!S.company)return;const t=todayISO();const y=+t.slice(0,4),m=+t.slice(5,7);const iso=(yy,mm,dd)=>new Date(Date.UTC(yy,mm-1,dd)).toISOString().slice(0,10);const fy=m>=4?y:y-1,q=m-((m-1)%3);
 const pre=[['Today',t,t],['This month',iso(y,m,1),iso(y,m+1,0)],['Last month',iso(y,m-1,1),iso(y,m,0)],['This quarter',iso(y,q,1),iso(y,q+3,0)],['Last quarter',iso(y,q-3,1),iso(y,q,0)],['This financial year',iso(fy,4,1),iso(fy+1,3,31)],['Last financial year',iso(fy-1,4,1),iso(fy,3,31)]];
 $('#modalRoot').innerHTML=`<div class="modal-bg"><form class="modal" role="dialog" aria-modal="true" aria-label="Change period"><h3>Change period</h3><div class="chips">${pre.map((x,i)=>`<button type="button" class="chip ${x[1]===P.from&&x[2]===P.to?'on':''}" data-i="${i}">${x[0]}</button>`).join('')}</div>
 <div class="form" style="grid-template-columns:1fr 1fr;margin-top:12px"><div class="f"><label for="prA">From</label><input type="date" id="prA" required value="${P.from}"></div><div class="f"><label for="prB">To</label><input type="date" id="prB" required value="${P.to}"></div></div>
 <div class="bar"><button class="btn pri" type="submit">Use these dates</button><button class="btn" type="button" data-x>Cancel</button><span class="hint neg" id="prE"></span></div></form></div>`;
 const f=$('#modalRoot form');f.onclick=e=>{const b=e.target.closest('[data-i]');if(b)setPeriod(pre[b.dataset.i][1],pre[b.dataset.i][2]);if(e.target.closest('[data-x]'))$('#modalRoot').innerHTML=''};
 f.onsubmit=e=>{e.preventDefault();const a=$('#prA').value,b=$('#prB').value;if(a>b){$('#prE').textContent='The first date is after the last.';return}setPeriod(a,b)};$('#prA').focus()}

/* ---------- Go To (Alt+G or Ctrl+G) ---------- */
function gotoIndex(){const out=[];const add=(g,t,s,view,p)=>out.push({g,t,s:s||'',view,p:p||{},q:(t+' '+(s||'')).toLowerCase()});const seen=new Set();
 for(const s of MENU)for(const[,t,v]of s.items){seen.add(v+t);add('Screens and reports',t,s.sec,v)}
 for(const[,secs]of Object.values(GATE))for(const[,it]of secs)for(const[l,v,p]of it)if(v[0]!=='>'&&p)add('Screens and reports',l,'',v,p);
 for(const[k,t]of VCH_TYPES)add('Create a voucher','New '+t.name.toLowerCase(),t.key,'vch',{type:k});
 for(const l of Object.values(S.ledgers))add('Ledgers',l.name,G[l.group]?.name+(l.gstin?' · '+l.gstin:''),'lstmt',{id:l.id});
 for(const i of Object.values(S.items))add('Stock items',i.name,[i.category,i.code].filter(Boolean).join(' · '),'item-form',{id:i.id});
 for(const v of vSorted().slice().reverse()){const inv=VT[v.type]?.inv;add('Vouchers',`${v.no}${v.supInv?' (bill '+v.supInv+')':''}`,`${VT[v.type]?.name||''} · ${fmtD(v.date)} · ${v.party?lname(v.party):v.style||''} · ₹${inr(v.tot?.total,0)}`,inv?'invoice':VT[v.type]?.prod?'prod':'vch',inv||VT[v.type]?.prod?{id:v.id}:{type:v.type,id:v.id})}
 return out}
function gotoBox(){if(!S.ready||!S.company)return;const all=gotoIndex();let list=[],sel=0;const root=$('#modalRoot');
 root.innerHTML=`<div class="modal-bg"><div class="modal goto" role="dialog" aria-modal="true" aria-label="Go to"><input id="gtI" type="search" autocomplete="off" placeholder="Report, party, bill number, item or voucher" aria-label="Go to"><div class="ls"></div></div></div>`;
 const box=$('.goto .ls',root),inp=$('#gtI');
 const mark=()=>{$$('button',box).forEach((b,i)=>{b.classList.toggle('kb-sel',i===sel);if(i===sel)b.scrollIntoView({block:'nearest'})})};
 const draw=()=>{const w=inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!w.length)list=all.filter(x=>x.g==='Screens and reports'||x.g==='Create a voucher');
  else{const n={};list=all.filter(x=>w.every(k=>x.q.includes(k))).map(x=>({x,r:x.t.toLowerCase().startsWith(w[0])?0:1})).sort((a,b)=>a.r-b.r).map(o=>o.x).filter(x=>(n[x.g]=(n[x.g]||0)+1)<=8);const o=[...new Set(all.map(x=>x.g))];list.sort((a,b)=>o.indexOf(a.g)-o.indexOf(b.g))}
  sel=0;let g='';box.innerHTML=list.map((x,i)=>`${x.g!==g?`<h4>${g=x.g}</h4>`:''}<button type="button" tabindex="-1" data-i="${i}"><span>${esc(x.t)}</span><span class="muted">${esc(x.s)}</span></button>`).join('')||'<div class="empty">Nothing matches. Try a party name, bill number or report.</div>';mark()};
 const pick=i=>{const x=list[i];if(!x)return;root.innerHTML='';safeGo(x.view,x.p)};
 inp.oninput=draw;inp.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+list.length)%(list.length||1);mark()}else if(e.key==='Enter'){e.preventDefault();pick(sel)}};
 box.onclick=e=>{const b=e.target.closest('[data-i]');if(b)pick(+b.dataset.i)};root.firstElementChild.onclick=e=>{if(e.target===e.currentTarget)root.innerHTML=''};draw();inp.focus()}

/* ---------- top bar, function-key bar and phone bar ---------- */
const FKEYS=[['F4','contra'],['F5','payment'],['F6','receipt'],['F7','journal'],['F8','sales'],['F9','purchase'],['^F8','creditnote'],['^F9','debitnote']];
const ICON={home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',dash:'<path d="M5 20v-7M12 20V5M19 20v-10"/>',add:'<path d="M12 5v14M5 12h14"/>',find:'<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>'};
function drawShell(){const ok=S.ready&&S.company;$('#perBtn').hidden=$('#goBtn').hidden=$('#fbar').hidden=$('#bnav').hidden=$('#menuBtn').hidden=!ok;if(!ok)return;
 const whole=P.from.endsWith('-01')&&addDays(P.to,1).endsWith('-01'),a=P.from.slice(0,7),z=P.to.slice(0,7);const sh=d=>fmtD(d).replace(/-20(\d\d)$/,'-$1');
 $('#perBtn').textContent=whole?(a===z?monLbl(a):monLbl(a)+' to '+monLbl(z)):P.from===P.to?sh(P.from):sh(P.from)+' to '+sh(P.to);
 const rep=!VIEWS[cur.view]?.form&&!!$('main [data-csv]');const b=(k,l,at,on)=>`<button type="button" ${at} class="${on?'on':''}"><kbd>${k}</kbd><span>${l}</span></button>`;
 $('#fbar').innerHTML=b('F2','Period','data-period')+(rep?b('Alt+P','Print','data-print')+b('Alt+E','Export','data-exp'):'')+'<hr>'+FKEYS.map(([k,t])=>b(k.replace('^','Ctrl+'),VT[t].name,`data-go="vch" ${attrP({type:t})}`,cur.view==='vch'&&(cur.p.type||'sales')===t)).join('')+b('F10','Vouchers','data-go="vch-types"',cur.view==='vch-types')+'<hr>'+b('Alt+G','Go to','data-goto')+b('F12','Settings','data-go="settings"',cur.view==='settings');
 const n=(ic,l,at,on)=>`<button type="button" ${at} class="${on?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg>${l}</button>`;
 $('#bnav').innerHTML=n('home','Gateway','data-nav="home"',cur.view==='home')+n('dash','Dashboard','data-nav="dash"',cur.view==='dash')+n('add','Voucher','data-nav="vch-types"',cur.view==='vch-types'||cur.view==='vch')+n('find','Go to','data-goto')+n('menu','Menu','data-menu')}
document.addEventListener('click',e=>{const q=s=>e.target.closest(s);
 if(q('[data-period]'))periodBox();else if(q('[data-goto]')){$('#gw').classList.remove('open');gotoBox()}else if(q('[data-print]'))printReport();else if(q('[data-pdf]'))reportPDF();else if(q('[data-exp]'))$('main [data-csv]')?.click();else if(q('[data-menu]'))$('#gw').classList.toggle('open');
 else if(q('[data-nav]')){$('#gw').classList.remove('open');safeGo(q('[data-nav]').dataset.nav)}
 else if(!q('#gw')&&!q('#menuBtn'))$('#gw').classList.remove('open')});

/* ---------- keyboard: arrows and Enter on menus and reports ---------- */
const shown=e=>e.checkVisibility?e.checkVisibility():e.offsetParent!==null;
const navRows=()=>cur.view==='home'?$$('.gwm button'):VIEWS[cur.view]?.form?[]:$$('main tr.click, main .acc-row.click, main details.g>summary, main .vt button').filter(shown);
function markRow(scroll){const r=navRows();$$('.kb-sel',$('#main')).forEach(x=>x.classList.remove('kb-sel'));if(cur.sel===undefined||!r.length)return;const el=r[cur.sel=Math.min(cur.sel,r.length-1)];if(el){el.classList.add('kb-sel');if(scroll)el.scrollIntoView({block:'nearest'})}}
document.addEventListener('keydown',e=>{if(!S.ready||!S.company||$('#modalRoot').innerHTML)return;const k=e.key.toLowerCase();
 if((e.altKey||e.ctrlKey)&&!e.shiftKey&&!(e.altKey&&e.ctrlKey)&&e.code==='KeyG'){e.preventDefault();gotoBox();return}
 if(e.altKey&&!e.ctrlKey&&(e.code==='KeyP'||e.code==='KeyE')&&$('main [data-csv]')){e.preventDefault();e.code==='KeyP'?printReport():$('main [data-csv]').click();return}
 if(e.key==='F2'){e.preventDefault();periodBox();return}
 if(e.key==='F10'&&!e.shiftKey){e.preventDefault();safeGo('vch-types');return}
 if(isTyping()||e.ctrlKey||e.altKey||e.metaKey)return;
 if(k==='arrowdown'||k==='arrowup'){const r=navRows();if(!r.length)return;e.preventDefault();const n=r.length;cur.sel=cur.sel===undefined?(k==='arrowdown'?0:n-1):(cur.sel+(k==='arrowdown'?1:-1)+n)%n;document.activeElement?.blur?.();markRow(true)}
 else if(k==='enter'&&cur.sel!==undefined&&(!document.activeElement||document.activeElement===document.body)){const el=navRows()[cur.sel];if(el){e.preventDefault();el.click()}}});

/* ---------- chart tooltips ---------- */
{let tip=null;const hide=()=>{tip?.remove();tip=null};
 const show=(el,x,y)=>{if(!tip){tip=document.createElement('div');tip.className='tip';document.body.appendChild(tip)}tip.textContent=el.dataset.tip;const r=tip.getBoundingClientRect();tip.style.left=Math.max(6,Math.min(innerWidth-r.width-6,x+12))+'px';tip.style.top=Math.max(6,y-r.height-10)+'px'};
 document.addEventListener('pointermove',e=>{const el=e.target.closest?.('[data-tip]');el?show(el,e.clientX,e.clientY):hide()});
 document.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-tip]');if(el&&el.matches(':focus-visible')){const r=el.getBoundingClientRect();show(el,r.left,r.top+20)}});
 document.addEventListener('focusout',hide);document.addEventListener('dj:render',hide)}

document.addEventListener('dj:render',()=>{if(cur.view==='home'&&cur.sel===undefined&&matchMedia('(min-width:861px)').matches)cur.sel=0;drawShell();markRow()});
