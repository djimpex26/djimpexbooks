# DJ Impex Books

Accounting, GST and garment inventory for D J IMPEX (Urban Tomato), packaged as:

- **Windows app**: installer (`DJ Impex Books Setup x.y.z.exe`) and a portable `.exe`
- **Android app**: `DJ-Impex-Books.apk`
- **Cloud sync** through your own Supabase project. Every device signs in, works offline and syncs changes when it is back online.

All three apps run the same screens (`src/app.html`): masters, vouchers (F4–F9), GST tax invoices with item parameters and batches, size × colour grid entry, the parameter matrix, bank reconciliation, GSTR-1 / GSTR-3B, Excel and HTML import and export, and backups.

## Getting the apps

Every push to `main` builds both apps on GitHub Actions and publishes them under **Releases**.

- **Android:** open the release page on the phone, download `DJ-Impex-Books.apk` and open it. Allow "install unknown apps" for your browser when asked. Later versions install over the old one.
- **Windows:** download `DJ Impex Books Setup ….exe` and run it. Windows SmartScreen may warn because the app is not code-signed; choose *More info → Run anyway*.

## One-time cloud setup (Supabase)

1. Create a project at supabase.com (region: Mumbai).
2. **SQL Editor → New query**: paste `supabase/schema.sql` and run it.
3. **Authentication → Providers → Email**: turn off "Allow new users to sign up", so only people you add can log in.
4. **Authentication → Users → Add user**: create a login (email + password) for each person.
5. Give each login access in the SQL Editor:
   ```sql
   insert into public.app_users (user_id, role)
   select id, 'owner' from auth.users where email = 'you@example.com'
   on conflict (user_id) do nothing;
   ```
6. Put the **Project URL** and **anon public key** in `src/config.js`, or add them as repository secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY` (secrets take priority).

### Forgot password (email code)

The sign-in screen has **Forgot password?**. The person enters their email, receives a code by email, types it in the app and chooses a new password. The code works in every app (Windows, Android, web); the web version also accepts the link in the same email.

One-time setup in the Supabase dashboard:

1. **Authentication → Emails → Reset password**: set the subject to `Your DJ Impex Books password code` and paste `supabase/email-templates/reset-password.html` as the body. The default template only has a link, so without this step the email carries no code.
2. **Authentication → Emails → SMTP settings**: add your own email sender (for example Gmail with an app password, Zoho Mail, Brevo or Resend). Supabase's built-in sender only delivers to members of your Supabase team and only a few emails an hour, so staff would not receive codes without it.
3. *(Web version only, for the link)* **Authentication → URL Configuration**: set **Site URL** to the web app's address and add it under **Redirect URLs**.
4. *(Optional)* **Authentication → Providers → Email**: "Email OTP expiration" sets how long a code stays valid (default 1 hour).

The anon key is designed to be public. Access is protected by the logins and the row-level security rules in `schema.sql`. Never put the `service_role` key in this repository.

## Finding your way around

The app opens on the **Gateway**: today's position on the left, the menu on the right. Arrow keys move, Enter opens, Esc goes back, and a letter beside a menu line opens it from anywhere. In any report, arrow to a line and press Enter to drill down to the ledger or voucher.

| Key | Does |
| --- | --- |
| Alt+G or Ctrl+G | Go to any report, party, item or bill number |
| F2 | Change the period |
| F4 to F9, Ctrl+F8, Ctrl+F9 | New contra, payment, receipt, journal, sale, purchase, credit note, debit note |
| F10 / F12 | Vouchers / Settings |
| Alt+P / Alt+E | Print / export the report on screen |

On a phone the same screens have a bar at the bottom: Gateway, Dashboard, Voucher, Go to, Menu. This layout, the dashboard and the business reports (payments and collections due, cash flow, ratio analysis, purchase analysis, style profit) live in `src/gateway.js` and `src/gateway.css`. A screen added to `MENU` in `app.html` appears on the Gateway and in Go to by itself.

## Website (iPhone, Windows, Mac, any browser)

The website is the same app with the same login and data. It runs free on Cloudflare Workers, whose terms allow business use (Vercel's free plan is for personal, non-commercial use only).

The address is meant for the Books users only. Anyone who opens it sees just the sign-in page; the data needs a Books login, and public sign-up is off in Supabase.

One-time setup: in Cloudflare, **Workers & Pages → Create → Import a repository**, connect GitHub and choose `djimpexbooks`. Every push to `main` then updates the website; the build settings are in `wrangler.jsonc`.

Optional: the project's **Access** tab can also ask for an email code before the page opens. Cloudflare asks for card details to turn that on, even on the free plan.

- **iPhone / iPad:** open the address in Safari, then **Share → Add to Home Screen**.
- **Windows:** open it in Edge or Chrome and choose **Install app** in the address bar.

After the first visit it also opens without internet; entries made offline are sent when the connection is back.

`wrangler.jsonc` also runs `cloud/worker.js` every 4 hours to make one small database request, because Supabase pauses free projects after about a week of low use. `src/web/_headers` lists the only servers the website may contact. **A new outside service called from the page must be added to `connect-src` there**, or browsers will block it on the website.

### Quick unlock (PIN, fingerprint, face)

**Settings → Quick unlock on this device.** The PIN works everywhere. Fingerprint / face works in the Android app and on the website (Face ID / Touch ID, Windows Hello, Android). The Windows `.exe` has the PIN only; for Windows Hello, use the website installed from Edge or Chrome. Five wrong PINs sign the device out. It is a screen lock for this device, not a replacement for the password.

### What is encrypted

- Traffic is HTTPS only. Supabase encrypts stored data on its disks (AES-256).
- This is not end-to-end encryption: whoever controls the Supabase account can read the data. Protect that login with a strong password and two-step verification.
- Each signed-in device keeps a copy of the books for offline use, protected by the device's own lock and encryption. Sign out on shared computers.
- The free Supabase plan has no automatic backups. Download a backup regularly from **Import, export & backup**.

## Bill scan (menu key 5)

Scan purchase and sales bills with the phone camera (Document, Black & white or Colour look, rotate, several pages per bill), or add photos and PDFs. **Read bill** reads the supplier or customer, GSTIN, bill number and date, HSN code, GST rate, taxable value and bill total. Reading is free and works without internet: the app reads the text on the device itself (Tesseract for photos and scanned PDFs, pdf.js for the text of digital PDFs). No API key, no Supabase function and no charge per bill.

Offline reading is less sure than a person, so always check the reading before posting. It is best on printed bills photographed straight in good light, and weakest on handwritten bills. When the bill's GSTIN matches a party ledger already in the books, the party is filled from that ledger. Each bill is read as one line (description, HSN, GST rate and taxable value); add or split lines by hand when a bill has several rates.

You check the reading, and **Post to ledger** creates the party ledger if it is new (by GSTIN, then by name), posts a purchase, sales, credit note or debit note voucher to it with CGST/SGST or IGST, and stores the scan with the voucher when the app is signed in to the cloud. **Many bills at once** reads a batch of files and posts all bills whose totals tally in one go. A bill already in the books (same party and bill number) is refused.

Lines of a scanned bill do not need a stock item: they keep the bill's own description, HSN, unit and GST rate. Link a stock item on a line when the goods should also enter stock.

**Party-wise bills** (menu key 6) lists every bill line by party ledger with HSN, quantity, rate, GST %, taxable value, CGST, SGST, IGST and amount, with a GST-rate summary. It exports to Excel like every other report.

To keep the scans with the vouchers in the cloud, run `supabase/schema.sql` again once (it adds the private `bill_files` table). The reader files live in `src/vendor/ocr` (see the README there).

## Ask your books (menu key 8, or Ask in the top strip)

A chat screen that checks the books and answers questions, in English or in Hindi typed with English letters: *any duplicate bills?*, *GST mistakes*, *how much do we owe?*, *purchases from (party) last month*, *bills without a scan*, *which mail bills are pending?*, *paid 5000 to (party) by UPI*.

- It is not an AI service. Checks are fixed rules (`src/checks.js`) and answers come from the same figures as the reports (`src/assistant.js`), so it is free, works offline, needs no key and sends nothing out. A question it does not understand gets a plain "I did not understand", never a guess.
- It checks repeats (bills, payments, voucher numbers, ledgers, items), totals and postings, the printed bill total, IGST against CGST/SGST, GSTIN check letters, missing HSN and bill numbers, negative stock and cash, and bills settled for more than their value.
- It changes nothing by itself. Deleting a repeat, recalculating an entry or saving a payment always waits for a confirmation. **This is fine** hides a finding on every device until that entry changes.
- Bills waiting in the mail come from `window.djMailBills()`, which the Gmail link provides.

`npm test` runs the rules against books with planted mistakes.

## Bills from Gmail (menu key 7)

`mail-robot/robot.js` is a Google Apps Script that lives in the Google account that receives the bills. It needs no Claude account, computer or server. Every 10 minutes it reads new mail from the chosen sender, has two of Google's free Gemini models read each bill, and compares both answers with each other and with the books.

- **Posted alone** only when both readings agree, the lines, GST and total tally, the supplier is already a ledger with that GSTIN, the bill is made out to the company, the date is recent, Gmail confirms the sender, and no entry of that supplier looks like the same bill (043, 43 and LI/43/26-27 count as one number).
- **Everything else** waits under **Mail bills** with the reason, to be checked and posted by hand.
- It starts posting alone only after 20 bills it read match entries made by hand, with none wrong. Mails from before 2 Dec 2026 are only compared, never posted.
- Without a Google AI key the bills still arrive, and the app reads them on the device.

**Set-up (once, on a computer, signed in to Google as the account that gets the bills)**

1. Optional AI key: open aistudio.google.com/apikey, choose *Create API key* and copy it. Do not add billing.
2. Open sheets.new, then *Extensions > Apps Script*. Delete what is there, paste the whole of `Code.gs` (made by `npm run build:robot`) and save.
3. Reload the sheet. Choose *Bill mail > Set up* and allow access. Google warns that the app is not verified because it is your own script: choose *Advanced > Go to project*. Then choose *Set up* again.
4. Enter the DJ Impex Books login and the AI key, and press *Start*.

The sheet shows what happened to every mail, and its menu turns automatic posting on or off. The Books password is used once and not saved. Free tiers belong to Google and can change; on the free tier Google may use the bills to improve its products and people may review them.

Mail rows are stored in `bill_files` under `mail/`. If *Start* says the books cannot store mail bills, run `supabase/schema.sql` once. `npm test` checks the robot. It takes its accounting rules from `src/app.html`, so rebuild and paste `Code.gs` again when those rules change.

## Barcodes, labels and bulk items

- **BCN barcodes:** every new item gets its own number. The format, the label printer (PDF, TSPL or ZPL), the bill paper (A4, A5, 80 mm or 58 mm) and the scanner are set under **Company and settings > Hardware & barcodes**.
- **Items in bulk** (Gateway > Create): one row per item, with paste from Excel.
- **Barcode labels** (menu key 9) and **Custom reports** (menu key 0) are under Display more reports.
- Scan a BCN into the item box of a bill to pick that item.

## Moving data from the claude.ai version

In the claude.ai page open **Import, export & backup → Download backup (.json)**. In the app, sign in, open the same screen and choose **Restore from a backup**.

## Developing

```bash
npm install
npm run desktop        # run the Windows/desktop app locally
npm run dist:win       # build the Windows installer (on Windows)
npm run android:sync   # after `npx cap add android`, then open android/ in Android Studio
```

`scripts/build-www.mjs` turns `src/app.html` into `www/` with the libraries in `src/vendor/` bundled, so the apps work without internet apart from syncing.

`android-keys/debug.keystore` signs every APK build with the same key so updates install over earlier versions. It is a sideloading key, not a Play Store key.
