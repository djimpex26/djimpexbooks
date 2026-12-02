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
