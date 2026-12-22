/* Mail bills: what the Gmail robot (mail-robot/) found, and photos sent to it from the app.
   The robot keeps JSON rows in the bill_files table under mail/. Loaded after the script in app.html and uses its functions. */
(()=>{
const MB={rows:{},status:null,loaded:false,busy:false,err:'',show:'open',at:0};
const LABEL={pending:'Waiting',review:'Check',posted:'Posted',duplicate:'Already in books',failed:'Read on this device',ignored:'Not a bill'};
const isOpen=r=>['pending','review','failed'].includes(r.status);
/* one list entry per bill, plus mails that gave no bill */
const entries=()=>Object.values(MB.rows).filter(r=>r.kind==='bill'||r.status!=='done').map(r=>r.status==='queued'?{...r,status:'pending'}:r).sort((a,b)=>b.at.localeCompare(a.at)||b.id.localeCompare(a.id));
async function load(){
 if(!CLOUD.sb)return;
 try{const rows={};let status=null;
  for(let from=0;;from+=1000){const {data,error}=await CLOUD.sb.from('bill_files').select('path,data').eq('company',CLOUD.company).eq('mime','application/json').like('path','mail/%').order('path').range(from,from+999);if(error)throw error;
   for(const f of data){let x;try{x=JSON.parse(f.data)}catch(e){continue}if(f.path==='mail/_status.json')status=x;else if(x.id)rows[x.id]=x}
   if(data.length<1000)break}
  Object.assign(MB,{rows,status,loaded:true,err:'',at:Date.now()});IDB.set('mailbills',{rows,status,user:CLOUD.user?.id}).catch(()=>{})}
 catch(e){MB.err=e.message||String(e);const c=await IDB.get('mailbills').catch(()=>null);if(!MB.loaded&&c&&c.user===CLOUD.user?.id)Object.assign(MB,{rows:c.rows,status:c.status,loaded:true})}}
async function saveRow(row){row.updated=Date.now();const {error}=await CLOUD.sb.from('bill_files').upsert({company:CLOUD.company,path:`mail/${row.id}.json`,name:row.id,mime:'application/json',data:JSON.stringify(row)});if(error)throw new Error(error.message);MB.rows[row.id]=row}
async function fetchFiles(row){const out=[];for(const p of row.files||[]){const {data,error}=await CLOUD.sb.from('bill_files').select('name,mime,data').eq('company',CLOUD.company).eq('path',p).maybeSingle();if(error)throw new Error(error.message);if(!data)continue;
  const bin=atob(data.data);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);out.push(new File([u],data.name||'bill',{type:data.mime}))}return out}
const redraw=()=>{if(cur.view==='mailbills'&&!MB.busy)render()};

/* Open a bill in the usual review form of Bill scan. */
async function review(id,say){const row=MB.rows[id];if(!row)return;let d=row.draft&&JSON.parse(JSON.stringify(row.draft));
 if(!d){say('Reading the bill on this device. This takes 5 to 30 seconds a page…');const files=await fetchFiles(row);if(!files.length)throw new Error('The attachment is not stored here. Open the email and scan the bill under Bill scan.');
  d=draftFromBill(await readBillPages(files.map(f=>({id:uid('pg'),file:f,name:f.name,kind:f.type==='application/pdf'?'pdf':'img',rot:0})),say))}
 const known=findParty(d.party,d.gstin,d.pan);
 Object.assign(d,{partyId:known?.id||'',mailId:id,source:'mail',files:row.files||[],gmail:row.url?{id:row.mail,url:row.url}:null,confidence:'low',notes:row.reason||(row.draft?'Clear reading. Waiting for automatic posting to start; you can also post it now.':d.notes)});
 SCAN.pages=[];SCAN.curPages=[];SCAN.curQ=null;SCAN.cur=d;go('scan');$('#scRev')?.scrollIntoView()}
const saveBefore=saveDraft;
saveDraft=async function(d,blobs){const v=await saveBefore(d,blobs);const row=d.mailId&&MB.rows[d.mailId];
 if(row)try{await saveRow({...row,status:'posted',ready:false,reason:'',voucherId:v.id,voucherNo:v.no,party:lname(v.party),billNo:v.supInv||v.no,date:v.supDate||v.date,total:v.tot.total,by:'person'})}catch(e){toast('Posted, but the mail list was not updated: '+e.message)}
 return v};

/* Photos from the phone go to the same free AI reader; the AI key never leaves the Google account. */
async function send(files,say){let n=0;for(const file of files){n++;say(`Sending ${n} of ${files.length}…`);const pdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name);if(!pdf&&!/^image\//.test(file.type))continue;
  if(file.size>10e6&&pdf)throw new Error(file.name+' is larger than 10 MB.');
  const id=uid('app');let data,mime='application/pdf';if(pdf)data=await b64(file);else{const pg={file,name:file.name,kind:'img',rot:0,filter:'colour'};await renderPage(pg);data=pg.src.split(',')[1];mime='image/jpeg'}
  const name=(file.name||'bill').replace(/[^\w.-]+/g,'_'),path=`mail/${id}/1-${name}`;
  const {error}=await CLOUD.sb.from('bill_files').upsert({company:CLOUD.company,path,name,mime,data});if(error)throw new Error(error.message);
  await saveRow({id,kind:'mail',mail:id,source:'app',at:todayISO(),from:CLOUD.user?.email||'',subject:file.name,url:'',status:'queued',reason:'Sent to the AI reader. The result comes within about 10 minutes.',tries:0,files:[path]})}}

const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<2?'just now':m<120?m+' minutes ago':m<2880?Math.round(m/60)+' hours ago':Math.round(m/1440)+' days ago'};
function statusHTML(){const s=MB.status;
 if(!s)return '<div class="banner"><b>The Gmail link is not set up yet.</b> Follow the one-time set-up guide in the Google account that receives the bills. Bills then appear here by themselves.</div>';
 if(!s.ok||Date.now()-s.lastRun>3*36e5)return `<div class="banner"><b>The Gmail link has stopped.</b> Last checked ${ago(s.lastRun)}. ${esc(s.message||'Open the Bill mail sheet in the Google account and choose Set up.')}</div>`;
 const t=s.trust||{};const bill=!s.ai?'Bills are read on this device, so each one waits for you.':s.auto==='off'?'Automatic posting is off, so each bill waits for you.':t.on?'Clear bills are posted by themselves.':`Automatic posting starts after ${t.need} bills match the ones already in your books. So far ${t.ok} match${t.bad?` and <b>${t.bad} do not</b>, so it stays off`:''}.`;
 return `<p class="muted" style="margin-top:0"><span class="pill ok">Connected</span> Checked ${ago(s.lastRun)}. ${bill}${s.waiting?` ${s.waiting} mails still to be read.`:''}${s.message?' '+esc(s.message):''}</p>`}

VIEWS.mailbills={render:p=>{
 if(!CLOUD.sb)return head('Mail bills','')+'<div class="empty">Sign in to the cloud to see bills from Gmail.</div>';
 const all=entries();const n=k=>all.filter(r=>k==='open'?isOpen(r):r.status===k).length;const list=p.id?all.filter(r=>r.id===p.id):all.filter(r=>MB.show==='open'?isOpen(r):MB.show==='all'||r.status===MB.show);
 const tab=(k,l)=>`<button class="btn sm ${MB.show===k&&!p.id?'pri':''}" type="button" data-mbshow="${k}">${l}${k==='all'?'':` (${n(k)})`}</button>`;
 return `${head('Mail bills','Bills that came by Gmail or were sent from this app.','<button class="btn" type="button" id="mbLoad">Refresh</button>')}
 ${MB.loaded?statusHTML():MB.err?'':'<div class="empty">Loading mail bills…</div>'}${MB.err?`<div class="banner"><b>Could not load the mail bills.</b> ${esc(MB.err)}</div>`:''}
 ${MB.status?.ai?'<div class="bar"><label class="btn" for="mbUp">Send photos or PDFs to the AI reader</label><input id="mbUp" type="file" accept="image/*,application/pdf" multiple hidden></div>':''}<p class="hint" id="mbMsg" role="status"></p>
 <div class="bar">${tab('open','To check')}${tab('posted','Posted')}${tab('duplicate','Already in books')}${tab('ignored','Not bills')}${tab('all','All')}</div>
 ${list.length?`<div class="tw"><table class="t"><thead><tr><th>Bill</th><th class="n">Total</th><th>Result</th></tr></thead><tbody>${list.map(r=>`<tr><td style="overflow-wrap:anywhere"><b>${esc(r.party||r.subject||'')}</b><br>${r.billNo?`Bill ${esc(r.billNo)}`:''}${r.date?` · ${fmtD(r.date)}`:''}<br><span class="muted">${r.source==='app'?'Sent':'Mailed'} ${fmtD(r.at)}</span></td><td class="n">${r.total?inr(r.total):''}</td>
  <td><span class="pill ${r.status==='posted'||r.ready?'ok':isOpen(r)?'warn':''}">${r.ready?'Clear':LABEL[r.status]||esc(r.status)}</span> ${esc(r.voucherNo||'')} <span class="muted">${esc(r.reason||'')}</span>
  <div class="bar" style="margin:6px 0 0;gap:6px">${r.status==='review'||(r.status==='failed'&&r.files?.length)?`<button class="btn sm pri" type="button" data-mbrev="${esc(r.id)}">Check and post</button> `:''}${r.status==='review'||r.status==='failed'?`<button class="btn sm" type="button" data-mbno="${esc(r.id)}">Do not post</button> `:''}${r.voucherId&&S.vouchers[r.voucherId]?`<button class="btn sm" type="button" data-go="invoice" data-p='${esc(JSON.stringify({id:r.voucherId}))}'>Open entry</button> `:''}${/^https:\/\/mail\.google\.com\//.test(r.url||'')?`<a class="btn sm" href="${esc(r.url)}" target="_blank" rel="noopener">Open email</a>`:''}</div></td></tr>`).join('')}</tbody></table></div>`:MB.loaded?'<div class="empty">Nothing here.</div>':''}`},
 after:()=>{if(!CLOUD.sb)return;const say=t=>{const m=$('#mbMsg');if(m)m.textContent=t};
  const work=async f=>{if(MB.busy)return;MB.busy=true;$$('main button').forEach(b=>b.disabled=true);let err='';try{await f()}catch(e){err=e.message||String(e)}MB.busy=false;redraw();if(err)say(err)};
  if(Date.now()-MB.at>30000&&!MB.busy){MB.at=Date.now();load().then(redraw)}
  $('#mbLoad').onclick=()=>work(load);
  $('#mbUp')&&($('#mbUp').onchange=e=>{const files=[...e.target.files];work(()=>send(files,say))});
  $$('[data-mbshow]').forEach(b=>b.onclick=()=>{MB.show=b.dataset.mbshow;go('mailbills',{},false)});
  $$('[data-mbrev]').forEach(b=>b.onclick=()=>work(()=>review(b.dataset.mbrev,say)));
  $$('[data-mbno]').forEach(b=>b.onclick=()=>confirmBox('Do not post this bill?','It leaves the list to check. The email stays in Gmail.','Do not post',()=>work(()=>saveRow({...MB.rows[b.dataset.mbno],status:'ignored',ready:false,reason:'Marked by '+(CLOUD.user?.email||'you')+'.'}))));
 }};
const tx=MENU.find(m=>m.sec==='Transactions')||MENU[0];const keys=new Set(MENU.flatMap(m=>m.items.map(i=>i[0])));
const at=tx.items.findIndex(i=>i[2]==='scan');tx.items.splice(at+1,0,[[...'7890'].find(k=>!keys.has(k))||'',"Mail bills",'mailbills']);
if(S.ready&&S.company)renderMenu();

/* For the assistant (src/assistant.js) */
window.djMailBills=async()=>{if(Date.now()-MB.at>30000||!MB.loaded){MB.at=Date.now();await load()}if(!MB.loaded)throw new Error(MB.err||'Mail bills are not available.');
 return entries().map(({id,status,party,gstin,billNo,date,total,reason,url,voucherId,subject})=>({id,status,party:party||subject||'',gstin:gstin||'',billNo:billNo||'',date:date||'',total:total||0,reason:reason||'',url:url||'',voucherId:voucherId||''}))};
window.djMailStatus=async()=>{await window.djMailBills();return MB.status?{lastRun:MB.status.lastRun,ok:MB.status.ok,message:MB.status.message||''}:null};
})();
