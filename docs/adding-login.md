# Adding a login

The app has no sign-in yet, but it is built for one:

- Every table (`plants`, `care_tasks`, `care_log`, `photos`) has a `user_id`.
- Every query filters by the current user, and another user's ids return 404. A test in
  `tests/api.test.js` checks this.
- Only **`src/auth.js`** decides who the current user is. Today it always returns the default user (id 1).
- The shared `APP_PASSWORD` (`src/gate.js`) is a separate layer in front. When you add a real login
  you can remove `APP_PASSWORD` and the gate lets everyone through to your login.

So adding a login means: **put a login step in front of the app, then change `resolveUser()` in
`src/auth.js`.** No other route or database change is needed.

## Option A: put an identity-aware proxy in front (no code)

If you only want to keep strangers out of a self-hosted app, put it behind something that handles
sign-in for you, such as **Cloudflare Access**, **Tailscale** (private network), **oauth2-proxy** or
**Authelia**. Leave `src/auth.js` as it is and everyone who gets through shares the one garden.

For separate gardens per person, read the email the proxy passes on. For example, Cloudflare Access
sends `Cf-Access-Authenticated-User-Email`:

```js
// src/auth.js
export async function resolveUser(req, db) {
  const email = req.get('Cf-Access-Authenticated-User-Email'); // only trust this header behind the proxy!
  if (!email) return null;                                      // → 401
  return (await db.get('SELECT * FROM users WHERE email = ?', email)) ?? createUser(db, { email });
}
```

## Option B: login inside the app (Passport, Auth.js, Clerk, Auth0, …)

1. Install a session and login library, e.g. `npm install express-session passport passport-google-oauth20`.
2. In `src/app.js`, register the session/passport middleware **before** the `/api` identity middleware,
   and add the login and logout routes the library needs (e.g. `/auth/google`, `/auth/google/callback`).
3. Change `resolveUser()`:

   ```js
   export async function resolveUser(req, db) {
     const profile = req.user ?? req.session?.passport?.user;   // set by passport
     if (!profile?.email) return null;                          // the app answers 401
     return (await db.get('SELECT * FROM users WHERE email = ?', profile.email))
         ?? createUser(db, { email: profile.email, name: profile.name });
   }
   ```

4. In `public/app.js`, `api()` already throws on errors. Add one line to send people to your login
   page on a 401: `if (res.status === 401) location.href = '/auth/google';`
5. Use HTTPS in production and set `cookie: { secure: true, httpOnly: true, sameSite: 'lax' }`.

## Keep your existing plants

Your current plants belong to user 1. Give that user your login email **before** you first sign in,
and the login above will find it. Run this SQL once – locally with
`sqlite3 data/plants.db`, or on Vercel in the Turso dashboard's SQL console (Storage → your
database → Open in Turso):

```sql
UPDATE users SET email = 'you@example.com' WHERE id = 1;
```

No other migration is needed.
