# RouterGuard browser preview, owner testing and stable publication

RouterGuard follows an owner-approved release gate. A feature is not published to the public production site until the owner has tested the browser preview and approved publication.

## 1. Build a test candidate
- Develop the feature on a dedicated branch and open a pull request to `main`.
- CI must pass. Both Cloudflare Pages preview deployments (user and admin) must build successfully for the exact PR commit.
- Do not merge the PR to `main` yet. Production must remain on the last approved stable build.

## 2. Owner tests the feature in a browser
- Open the Cloudflare Pages preview URL for the user portal and, where relevant, the admin portal.
- Verify the preview belongs to the exact PR commit. Treat it as a test build, not the live stable site.
- Test the new feature on desktop and mobile-sized browser windows, both dark and light themes, navigation and browser Back/Forward, and any relevant account flows.
- Use test accounts and safe test data. Never use real router credentials or make production router changes during preview testing.
- Report bugs and observations. The developer fixes them on the same branch; each new commit must pass CI and produce fresh successful preview deployments. Repeat browser testing.

## 3. Owner approval is required
- Do not merge or publish merely because CI passes or a preview deploys.
- Wait until the owner explicitly confirms that browser testing is successful and approves publication.
- If the owner finds a bug or does not approve, keep the candidate unpublished and continue fixing/testing.

## 4. Publish the stable build
- After explicit approval, merge the tested PR into `main`.
- Cloudflare Pages deploys the production user and admin sites from their configured production branch.
- Verify both production deployments succeeded before announcing the stable release.
- Publish the matching GitHub Release and release notes after production deployment is confirmed.

## Important distinctions
- A Cloudflare PR preview is the browser-test environment. It is separate from the public production deployment.
- A GitHub Release marked **Pre-release** is only release metadata/download distribution; by itself it does not create a separate hosted web app preview.
- The current Update Center checks published GitHub releases; it is not yet an in-app beta-channel switcher or rollback manager.
- The Windows local-agent auto-updater is not implemented. Do not auto-update the agent until signed artifacts, signature verification, rollback and a secure installer exist.
- Cloudflare PR previews must be enabled for both Pages projects. Preview URLs may be access-controlled by Cloudflare settings.
