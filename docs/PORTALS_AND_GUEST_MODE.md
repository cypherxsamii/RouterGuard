# User website and Guest Mode

## Deployment model

The user-facing website is a Vite application deployed on Cloudflare Pages. Configure the build with `VITE_PORTAL=user`, the build command `npm run build`, and output directory `dist`. Set `VITE_API_BASE_URL` to the intended account API URL for preview and non-production deployments.

## User access and guest mode

- The website opens the branded welcome screen.
- Continue as guest opens the existing local workspace without creating an account or sending information to the account API.
- The current workspace contains clearly labelled illustrative/demo rows and does not imply a live router connection.
- Account sign-in and the email-OTP → password-setup registration flow are implemented in the user website.
- Public registration is controlled by the Worker `ALLOW_PUBLIC_SIGNUP` setting. It is enabled in the pending release configuration and becomes active only after the approved release is merged and the Worker is deployed.
- Public registrations receive the server-assigned standard user role. Privileged roles are never accepted from public registration input.
- Do not treat successful static builds as proof of OTP delivery or authenticated browser sessions; verify these end-to-end before announcing signup as live.
- Do not store router credentials, packet captures, DNS history or traffic history in D1.

## Preview isolation

The frontend uses the production account API fallback only on the exact production website hostnames. Preview deployments and all other hosts fail closed when `VITE_API_BASE_URL` is absent. Configure a dedicated non-production API target before testing account flows in a preview. Never point a preview build at production data.

## Account security

The Settings screen includes profile name/photo updates, password changes and authenticator-based two-step verification. Setup keys and recovery codes are displayed locally for the account owner. Security notifications can include public IP, approximate location and device/browser context where available.

## Current limitations

This milestone provides the user-facing account flow and preview API isolation. It does not establish real inbox delivery or authenticated browser behavior until the owner completes end-to-end tests with the deployed email sender and account API. Dashboard network/device rows remain illustrative; the local agent does not yet perform router logins, packet capture, active scans or router configuration changes.
