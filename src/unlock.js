/* Quick unlock for this device: a PIN, plus fingerprint or face where the device has it.
   - Android app: the phone's own fingerprint / face prompt (biometric plugin).
   - Website on iPhone, Windows (Hello), Mac and Android browsers: the browser's built-in passkey prompt (WebAuthn).
   - Windows .exe: PIN only, because Windows Hello is not offered to pages opened from a file.
   This is a screen lock on top of the normal sign-in. It does not replace the password and nothing about it
   leaves the device. Loaded before the app script; it uses the app's own helpers ($, esc, toast, CLOUD, IDB). */
const Unlock = (() => {
  const KEY = 'dj-books-lock', ACTIVE = 'dj-books-active';
  const AWAY_MS = 2 * 60 * 1000, IDLE_MS = 30 * 60 * 1000, MAX_TRIES = 5, ROUNDS = 310000;
  let uid = null, open = null, hiddenAt = 0, asking = false;

  /* ---------- stored settings ---------- */
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const write = c => localStorage.setItem(KEY, JSON.stringify(c));
  const clear = () => localStorage.removeItem(KEY);
  const who = () => CLOUD.user?.id || uid;
  const cfg = () => { const c = read(); return c && c.user === who() ? c : null; };

  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));

  async function hashPin(pin, salt, rounds) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: rounds }, k, 256));
  }

  /* ---------- fingerprint / face ---------- */
  const isNative = () => !!window.Capacitor?.isNativePlatform?.();
  const plugin = () => window.Capacitor?.Plugins?.BiometricAuthNative || null;
  const webOk = () => !isNative() && window.isSecureContext && /^https?:$/.test(location.protocol) && !!window.PublicKeyCredential;

  async function bioAvailable() {
    try {
      if (isNative()) { const r = await plugin()?.checkBiometry(); return !!(r && (r.isAvailable || r.strongBiometryIsAvailable)); }
      return webOk() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (e) { return false; }
  }
  const askNative = () => plugin().internalAuthenticate({
    reason: 'Unlock DJ Impex Books', androidTitle: 'Unlock DJ Impex Books', androidSubtitle: 'Use your fingerprint or face',
    cancelTitle: 'Use PIN', allowDeviceCredential: false, androidConfirmationRequired: false, androidBiometryStrength: 0,
  });
  /* Returns what must be stored to ask again later, or null when the person did not confirm. */
  async function bioEnrol() {
    try {
      if (isNative()) { await askNative(); return { kind: 'native' }; }
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: rnd(32), rp: { name: 'DJ Impex Books', id: location.hostname },
        user: { id: rnd(16), name: CLOUD.user?.email || 'DJ Impex Books', displayName: 'DJ Impex Books unlock' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000, attestation: 'none' } });
      return cred ? { kind: 'web', id: b64(cred.rawId) } : null;
    } catch (e) { console.warn('biometric setup', e); return null; }
  }
  async function bioAsk(bio) {
    if (asking) return false;
    asking = true;
    try {
      if (bio.kind === 'native') { await askNative(); return true; }
      const a = await navigator.credentials.get({ publicKey: {
        challenge: rnd(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
        allowCredentials: [{ type: 'public-key', id: unb64(bio.id), transports: ['internal'] }] } });
      // Byte 32 holds the flags; bit 2 says the device really checked the finger, face or device PIN.
      return !!a && b64(a.rawId) === bio.id && !!(new Uint8Array(a.response.authenticatorData)[32] & 4);
    } catch (e) { return false; } finally { asking = false; }
  }

  /* ---------- lock screen ---------- */
  const behind = () => [...document.querySelectorAll('header.top,.shell,#bnav,#modalRoot')];
  function show() {
    const c = cfg();
    if (!c) return Promise.resolve();
    if (open) return open.promise;
    let finish; const promise = new Promise(r => { finish = r; });
    const el = document.createElement('div');
    el.id = 'lock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Unlock DJ Impex Books');
    el.innerHTML = `<img src="icon.png" alt="" width="64" height="64"><h2>DJ Impex Books</h2><div class="who">${esc(CLOUD.user?.email || '')}</div>
      <div>Enter your PIN</div><div class="dots" aria-hidden="true">${'<i></i>'.repeat(c.len)}</div><div class="msg" role="status"></div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}
      <button type="button" class="t" data-act="bio" ${c.bio ? '' : 'style="visibility:hidden"'}>Fingerprint<br>or face</button><button type="button" data-n="0">0</button><button type="button" class="t" data-act="del" aria-label="Delete last digit">⌫</button></div>
      <button type="button" class="lk" data-act="pw">Forgot PIN? Sign in with password</button>`;
    document.body.appendChild(el);
    behind().forEach(x => { x.inert = true; });
    document.activeElement?.blur?.();
    let pin = '', busy = false;
    const msg = t => { el.querySelector('.msg').textContent = t; };
    const dots = () => el.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
    const done = () => {
      if (!open) return;
      const now = cfg(); if (now && now.tries) write({ ...now, tries: 0 });
      open = null; el.remove(); behind().forEach(x => { x.inert = false; }); touch(true); finish();
    };
    const digit = async n => {
      if (busy || pin.length >= c.len) return;
      pin += n; dots();
      if (pin.length < c.len) return;
      busy = true;
      const ok = await hashPin(pin, c.salt, c.rounds) === c.hash;
      pin = ''; dots();
      if (ok) return done();
      // Wrong tries are stored, so reloading the page does not give more of them.
      const tries = (cfg()?.tries || 0) + 1; write({ ...c, tries });
      if (tries >= MAX_TRIES) { msg('Too many wrong PINs. Signing out…'); setTimeout(signOut, 900); return; }
      busy = false; msg(`Wrong PIN. ${MAX_TRIES - tries} ${MAX_TRIES - tries === 1 ? 'try' : 'tries'} left.`);
    };
    const bio = async () => { if (c.bio && await bioAsk(c.bio)) done(); };
    const act = a => { if (a === 'bio') bio(); else if (a === 'del') { pin = pin.slice(0, -1); dots(); } else if (a === 'pw') signOut(); };
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n !== undefined) digit(b.dataset.n); else act(b.dataset.act); });
    open = { promise, digit, act };
    if ((c.tries || 0) >= MAX_TRIES) { busy = true; signOut(); } else if (c.bio) setTimeout(bio, 300);
    return promise;
  }
  // While locked, no key press may reach the books behind the lock screen.
  window.addEventListener('keydown', e => {
    if (!open) return;
    e.stopImmediatePropagation();
    if (/^\d$/.test(e.key)) { e.preventDefault(); open.digit(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); open.act('del'); } else if (/^F\d+$/.test(e.key) && e.key !== 'F5' || e.key === 'Escape') e.preventDefault();
  }, true);

  /* Signs this device out even without internet. Entries that have not synced stay in the outbox and are sent after the next sign-in. */
  async function signOut() {
    try { if (CLOUD.outbox?.length && navigator.onLine) await Promise.race([flush(), new Promise(r => setTimeout(r, 5000))]); } catch (e) { }
    try { await Promise.race([CLOUD.sb?.auth.signOut({ scope: 'local' }), new Promise(r => setTimeout(r, 5000))]); } catch (e) { }
    // Without internet the library keeps the saved session, so remove it here.
    for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
    clearTimeout(cacheT);
    await IDB.set('state', null).catch(() => { });
    clear(); location.reload();
  }

  /* ---------- when to lock ---------- */
  let lastTouch = 0;
  function touch(force) { const n = Date.now(); if (force || n - lastTouch > 15000) { lastTouch = n; try { localStorage.setItem(ACTIVE, String(n)); } catch (e) { } } }
  const idle = () => { let t = 0; try { t = +localStorage.getItem(ACTIVE) || 0; } catch (e) { } return t && Date.now() - t > IDLE_MS; };
  const check = () => { if (!open && CLOUD.user && cfg() && idle()) show(); };
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) document.addEventListener(ev, () => { if (open) return; check(); if (!open) touch(); }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (CLOUD.user && cfg() && hiddenAt && Date.now() - hiddenAt > AWAY_MS) show(); else check();
  });
  setInterval(check, 60000);

  /* ---------- settings ---------- */
  function setup() {
    const had = cfg(), root = $('#modalRoot');
    root.innerHTML = `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true"><h3>${had ? 'Change PIN' : 'Set up quick unlock'}</h3>
      <p class="muted">Choose a PIN for this device. It is asked when the app opens, after 2 minutes away, and after 30 minutes without use.</p>
      <form id="ulF"><div class="form" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
      <div class="f"><label for="ulA">New PIN (4 to 6 digits)</label><input id="ulA" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" required autocomplete="off"></div>
      <div class="f"><label for="ulB">Type it again</label><input id="ulB" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" required autocomplete="off"></div></div>
      <label class="chk" id="ulBioRow" hidden style="margin-top:10px"><input type="checkbox" id="ulBio" checked>Also unlock with fingerprint or face</label>
      <p class="hint neg" id="ulErr" role="alert"></p>
      <div class="bar" style="justify-content:flex-end"><button class="btn" type="button" id="ulNo">Cancel</button><button class="btn pri" type="submit" id="ulGo">Save</button></div></form></div></div>`;
    const close = () => { root.innerHTML = ''; };
    $('#ulNo').onclick = close; $('#ulA').focus();
    bioAvailable().then(ok => { const r = $('#ulBioRow'); if (r) r.hidden = !ok; });
    $('#ulF').onsubmit = async e => {
      e.preventDefault();
      const a = $('#ulA').value.trim(), b = $('#ulB').value.trim();
      if (a !== b) { $('#ulErr').textContent = 'The two PINs are different.'; return; }
      $('#ulGo').disabled = true;
      try {
        const want = !$('#ulBioRow').hidden && $('#ulBio').checked;
        const bio = want ? await bioEnrol() : null;
        const salt = b64(rnd(16));
        write({ user: who(), salt, rounds: ROUNDS, hash: await hashPin(a, salt, ROUNDS), len: a.length, bio, tries: 0 });
        touch(true); close(); refreshCard();
        toast(bio ? 'PIN and fingerprint / face are on' : want ? 'PIN is on. Fingerprint / face was not confirmed.' : 'PIN is on');
      } catch (err) { console.warn(err); $('#ulGo').disabled = false; $('#ulErr').textContent = 'The PIN could not be saved on this device.'; }
    };
  }
  const cardInner = () => {
    const c = cfg();
    return `<div class="sec-t" style="margin-top:0">Quick unlock on this device</div>
      <p class="muted">${c ? `On: ${c.len}-digit PIN${c.bio ? ' and fingerprint / face' : ''}.` : 'Lock the app with a PIN, and with your fingerprint or face where this device supports it.'}</p>
      <div class="bar">${c ? '<button class="btn" type="button" data-ul="set">Change PIN</button><button class="btn" type="button" data-ul="lock">Lock now</button><button class="btn danger" type="button" data-ul="off">Turn off</button>' : '<button class="btn pri" type="button" data-ul="set">Set up PIN and fingerprint / face</button>'}</div>`;
  };
  const refreshCard = () => { const el = document.getElementById('unlockCard'); if (el) el.innerHTML = cardInner(); };
  document.addEventListener('click', e => {
    const a = e.target.closest?.('[data-ul]')?.dataset.ul;
    if (a === 'set') setup();
    else if (a === 'lock') show();
    else if (a === 'off') confirmBox('Turn off quick unlock?', 'Anyone who can open this device will be able to open the books while you are signed in.', 'Turn off', () => { clear(); refreshCard(); });
  });

  return {
    /* Called with the saved login when the app opens: resolves once unlocked, before any figures are shown. */
    gate(user) { uid = user.id; if (!CLOUD.user) CLOUD.user = user; return show(); },
    card: () => CLOUD.sb && CLOUD.user && window.crypto?.subtle ? `<div class="card" id="unlockCard" style="margin:14px 0">${cardInner()}</div>` : '',
  };
})();
