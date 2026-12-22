// Runs beside the website on Cloudflare. The website itself is plain files; this only wakes the database on a schedule,
// because a free Supabase project is paused after a week with little use. It reads no books data: the request carries
// no login, so the access rules return nothing.
export default {
  async fetch(request, env) { return env.ASSETS.fetch(request); },
  async scheduled(event, env) {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/records?select=id&limit=1`, { headers: { apikey: env.SUPABASE_ANON_KEY } });
    console.log('Database wake-up:', r.status);
    if (r.status >= 500) throw new Error('Database did not answer: ' + r.status);
  },
};
