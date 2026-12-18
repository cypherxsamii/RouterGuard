# Deploy RouterGuard to Cloudflare Pages

RouterGuard's current web client is a static React/Vite app. This deployment serves the dashboard only; it does not host the Windows local agent and does not upload local network data.

## Git-connected deployment

1. Sign in to Cloudflare and open **Workers & Pages**.
2. Choose **Create application** (if shown), then **Pages** and **Connect to Git**.
3. Authorize Cloudflare to access GitHub and select `cypherxsamii/RouterGuard`.
4. Set the project name to `routerguard` if available. The default hostname will be `routerguard.pages.dev` if that name is available.
5. Set the production branch to `main`.
6. Choose the **React (Vite)** preset, or enter these values manually:

| Setting | Value |
|---|---|
| Root directory | `/` (repository root) |
| Build command | `npm run build` |
| Build output directory | `dist` |

For the **`routerguard-admin`** project, use the same repository and the same root build settings above. Set `VITE_PORTAL=admin` in that project's build environment (Production and Preview as appropriate). Do not set the root directory to an `admin` or `router-guard-admin` subfolder: no such application directory exists. For the **`routerguard`** user project, leave `VITE_PORTAL` unset or set it to `user`. Both projects should set `VITE_API_BASE_URL` to the intended Worker URL; use a dedicated non-production Worker for previews where possible.

7. Select **Save and Deploy**. Cloudflare will build the app and provide its `*.pages.dev` URL.

Cloudflare's Git integration creates production deployments from the configured production branch and preview deployments for other branches / pull requests. If the desired `routerguard.pages.dev` name is unavailable, choose another free project name; no custom domain is required.

## Privacy boundary

- This static milestone does not require Cloudflare D1, Workers secrets, a paid domain, or an API key.
- Do not add router passwords, PCAP files, device inventories, DNS logs, or traffic history as Cloudflare environment variables or uploaded assets.
- The local agent remains on the user's Windows PC. The browser contacts it over loopback (`127.0.0.1`) after one-time pairing.
- Browser permission for local-network access and the exact Pages origin may affect pairing. The agent's allowed origin list must match the actual production origin.

## After deployment

- Confirm the home page loads and the latest production deployment points to the expected `main` commit.
- Test the local-agent pairing from the deployed HTTPS origin, not only from localhost development.
- If browser local-network access is blocked, do not expose port 8765 publicly as a workaround. Fix the browser permission / origin configuration first.
- A deployment URL is not a router-management endpoint; router access remains local-only.

## Official references

- [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/)
- [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/)
- [Vite static deployment guide](https://vite.dev/guide/static-deploy.html)

## Separate user and admin portals

Create two Pages projects from this repository:

- User site: project `routerguard`, build command `npm run build`, output `dist`, environment variable `VITE_PORTAL=user`.
- Admin site: project `routerguard-admin`, same build/output, environment variable `VITE_PORTAL=admin`.

For both projects set `VITE_API_BASE_URL` to the deployed RouterGuard Worker URL. The project names are suggestions; Cloudflare `pages.dev` names are available only if not already claimed. Set the exact final hostnames in the Worker `APP_ORIGINS` comma-separated allowlist and redeploy the Worker. Do not treat a separate hostname as the authorization boundary: the Worker checks the session, server role and MFA.

The default local build uses the user portal. To preview the admin build, set `VITE_PORTAL=admin` in the build environment. Public user signup is enabled in the Worker configuration. Before inviting users, verify the deployed Worker readiness response, real OTP delivery, password setup, sign-in, password recovery and admin MFA with a dedicated non-production account. Admin registration remains closed; admin roles are assigned only through the operator provisioning procedure.
