// Adds a small self-check to www/ for the simulator build in .github/workflows/ios.yml. Never used in a released app.
import fs from 'node:fs';

const check = `<script>(async()=>{const r={};try{
 for(let i=0;i<60&&!document.querySelector('#loginF');i++)await new Promise(f=>setTimeout(f,500));
 r.signIn=!!document.querySelector('#loginF');
 r.pin=!!(window.crypto&&crypto.subtle);
 await IDB.set('check',1);r.offlineStore=(await IDB.get('check'))===1;
 r.faceId=!!(await Capacitor.Plugins.BiometricAuthNative.checkBiometry());
 const c=document.createElement('canvas');c.width=700;c.height=120;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,700,120);x.fillStyle='#000';x.font='48px Arial';x.fillText('TAX INVOICE 12345',20,75);
 r.billReader=/INVOICE/.test(await ocrImage(c.toDataURL()));
 r.fits=document.documentElement.scrollWidth<=innerWidth+1;
}catch(e){r.error=String(e&&e.message||e)}
 r.ok=!r.error&&Object.values(r).every(Boolean);console.log('IOS-CHECK '+JSON.stringify(r))})()</script>`;
const f = 'www/index.html';
const html = fs.readFileSync(f, 'utf8'), at = html.lastIndexOf('</body>');
fs.writeFileSync(f, html.slice(0, at) + check + '\n' + html.slice(at));
