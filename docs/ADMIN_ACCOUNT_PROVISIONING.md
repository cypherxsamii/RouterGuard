# First Admin Account Provisioning

RouterGuard intentionally has no public admin registration or public role-promotion endpoint.

## 1. Create and verify the owner account

1. Deploy the user portal and Worker changes.
2. Open the user portal and register the owner email address.
3. Complete the email verification link.
4. Sign in, then enroll an authenticator in Account Security.
5. Sign out after confirming TOTP works.

The admin portal login uses the same Better Auth account database. Do not create a second password in the admin portal. The owner chooses a unique password during user registration; it must not match the Gmail password or `BETTER_AUTH_SECRET`.

## 2. Promote only the verified, MFA-protected owner

An operator with authorized Cloudflare D1 access must first inspect the exact row:

```sql
SELECT id, email, emailVerified, twoFactorEnabled, role
FROM user
WHERE lower(email) = lower('cypherxsamii@gmail.com');
```

Proceed only if exactly one row is returned, `emailVerified = 1`, and `twoFactorEnabled = 1`. Then run this narrowly scoped update:

```sql
UPDATE user
SET role = 'admin'
WHERE lower(email) = lower('cypherxsamii@gmail.com')
  AND emailVerified = 1
  AND twoFactorEnabled = 1
  AND role = 'user';
```

Run the SELECT again and confirm the role is now `admin`. If the schema uses different identifiers or the preconditions are not met, stop and inspect the actual D1 schema; do not weaken the conditions.

Use Cloudflare Dashboard D1 Console or Wrangler with an authorized account. Never put database credentials, passwords, TOTP codes, or recovery codes in chat, source control, or frontend environment variables.

## 3. Sign in to Admin Console

Open the separate admin Pages URL, sign in with the same owner email and password, then enter the authenticator code. The Worker independently checks the server-side `admin` role and enabled TOTP before returning admin status.

## Security notes

- Admin registration remains closed to the public.
- Passwords are handled by Better Auth and are never stored in plaintext by RouterGuard.
- Do not share the owner's password or MFA secrets with anyone.
- Keep a second trusted owner recovery process documented before adding more admins.
