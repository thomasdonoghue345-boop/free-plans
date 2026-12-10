# FREE? — group plans app

Friends tap when they're free, pitch ideas, vote, and the creator locks it in. Accounts are email + password (stay logged in on that phone). All data is shared and live via Supabase.

Hosting: **Vercel** (free). Database + accounts + live updates: **Supabase** (free). About 10 minutes.

---

## 1. Supabase (database + accounts)

1. Go to **supabase.com**, sign up, then click **New project**. Pick region **London (eu-west-2)**, set any DB password, and create it.
2. Open **SQL Editor**, click **New query**, paste the whole of `schema.sql`, and click **Run**. It should say "Success".
3. Go to **Authentication → Sign In / Providers → Email** and turn **OFF "Confirm email"**, then save.
   Friends can then sign up and go straight in, without needing to check their email inside Snapchat.
4. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.
5. Open `config.js` and paste them in:
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJhbGciOi...',
   ```
   (The anon key is meant to be public. The rules in `schema.sql` lock the data down.)

## 2. Vercel (hosting + link previews)

**Option A, with no coding tools:**
1. Make a free **github.com** account, create a new repository, then click **uploading an existing file** and drag in everything in this folder, including the `api` folder.
2. Go to **vercel.com**, sign in with GitHub, click **Add New → Project**, pick the repo, and click **Deploy**. You don't need to change any settings.

**Option B, with Node installed:** in this folder run `npx vercel --prod`.

You'll get a link like `free-plans.vercel.app`. In Vercel you can rename it under **Settings → Domains**.

## 3. Finish
- Supabase → **Authentication → URL Configuration**: set **Site URL** to your Vercel link.
- Open your link on your phone, tap **Start a plan**, then tap **Share link** and paste it in the Snap group.

---

## What's where
| File | What it does |
|---|---|
| `app.js`, `app.css` | The whole app (no build step) |
| `db.js` | Talks to Supabase. Add `?demo` to any URL for a single-phone demo with no database |
| `shared.js` | UK dates/times, slot logic, calendar file |
| `api/page.js` | Serves each plan link with its own preview title, e.g. "🍻 Friday Sesh — tap when you're free" |
| `api/ics.js` | "Add to calendar" file (Apple, Google, Outlook) |
| `schema.sql` | Tables, security rules, live updates |
| `dev-server.js` | Local preview: `node dev-server.js`, then open `http://localhost:3000/?demo` |

## Notes
- If `config.js` isn't filled in, the app says **"Shared storage isn't connected"** instead of pretending.
- Nobody can reset a forgotten password yet. You can delete the user under Supabase → Authentication → Users, and they sign up again.
- Free Supabase projects pause after a week of no use. Opening the dashboard wakes the project up.
