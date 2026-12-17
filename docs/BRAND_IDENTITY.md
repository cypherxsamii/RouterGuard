# RouterGuard brand identity

## Official mark

- Source artwork supplied by the project owner.
- Optimized WebP copy: `public/routerguard-logo.webp` (320 × 320).
- Use this same mark consistently across the user portal, admin portal, authentication screens, dashboard navigation, favicon, and account emails.
- Keep the artwork proportional with `object-fit: contain`; do not stretch, recolor, crop, or replace it with a generic shield icon.

## Account email direction

The verification and password-reset templates use a premium dark navy layout with blue/teal accents, an inline RouterGuard logo, clear action button, expiry notice, security explanation, and branded footer. Both HTML and plain-text alternatives are provided.

Templates:
- `createVerificationEmail`
- `createPasswordResetEmail`

The templates return `inlineLogoContentId: "routerguard-logo"`. The future Gmail API sender must attach the logo as an inline MIME image with Content-ID `<routerguard-logo>` and a matching image content type. Do not rely only on a remote image URL: some email clients block remote images by default.

## Delivery and security status

- The templates are implemented; no message is sent by this code yet.
- Gmail delivery must use OAuth 2.0 and the narrow `gmail.send` scope, with refresh token/client secrets stored only as Cloudflare Worker secrets.
- Do not store a Gmail password or Google App Password in the repository, frontend, D1, logs, or email templates.
- Verification and reset links must be generated server-side, single-purpose, single-use, short-lived, and must not expose passwords.
- Before enabling public signup, test Gmail delivery, link expiry/replay, mobile rendering, dark/light mode behavior, and plain-text fallback.
