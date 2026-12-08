// ─────────────────────────────────────────────────────────────────────────────
// THE identity seam (constitution Principle II).
//
// Every route gets the current user from `req.user`, which is set from
// resolveUser() below and nowhere else. All database queries are scoped by
// req.user.id, so adding a login later only means changing this file.
//
// Today: no login – everyone is the default local user (id 1).
// Later: see docs/adding-login.md. In short, put your login middleware
// (Passport, Auth.js, Clerk, Cloudflare Access, an OIDC proxy…) in front of the
// app, then return the matching row from the `users` table here, e.g.:
//
//   export function resolveUser(req, db) {
//     const email = req.session?.user?.email;          // set by your login middleware
//     if (!email) return null;                          // → 401
//     return db.prepare('SELECT * FROM users WHERE email = ?').get(email)
//         ?? createUser(db, { email, name: req.session.user.name });
//   }
// ─────────────────────────────────────────────────────────────────────────────
import { DEFAULT_USER_ID } from './db.js';

/**
 * Work out who is making this request.
 * @returns {{id:number,name:string,email:string|null,hemisphere:'north'|'south'}|null}
 *          the user, or null when the request is not signed in (the app answers 401).
 */
export function resolveUser(req, db) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(DEFAULT_USER_ID);
}

/** Helper for later: create a user row (used when someone signs in for the first time). */
export function createUser(db, { name = 'Gardener', email = null, hemisphere = 'north' } = {}) {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO users (name, email, hemisphere) VALUES (?, ?, ?)')
    .run(name, email, hemisphere);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
}
