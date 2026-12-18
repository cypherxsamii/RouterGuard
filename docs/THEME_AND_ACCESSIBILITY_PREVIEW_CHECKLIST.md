# RouterGuard theme and accessibility preview checklist

Use this checklist on the exact Cloudflare Pages preview commit before approving a UI release. Automated contrast checks cover a small set of core semantic color pairs; they do not replace visual browser testing.

## Theme and readability
- [ ] User workspace: switch dark to light to dark; the selected theme remains readable after navigation.
- [ ] Admin login and admin workspace: switch both themes independently.
- [ ] Check headings, body copy, secondary labels, placeholders, form controls, disabled controls, links, warnings, success states, tables and dialogs.
- [ ] Confirm focus indicators are visible with keyboard navigation in both themes.
- [ ] Confirm text remains readable at 200% browser zoom and at narrow mobile widths.
- [ ] Confirm no horizontal overflow at 320px, 375px, 768px and desktop widths.

## Navigation and account journeys
- [ ] Public welcome page: About, Contact, Pricing information, Login, Create account and Guest entry.
- [ ] Login and signup use their own URLs; browser Back and Forward restore the expected page.
- [ ] Authenticated user can reach the main workspace; signed-out access to /app does not expose the workspace.
- [ ] Sign out returns the user to the login screen.
- [ ] Admin portal remains separate from public signup and user workspace.

## Motion and assistive technology
- [ ] Enable operating-system Reduce motion; decorative animation is reduced or disabled.
- [ ] Keyboard-only: every interactive control is reachable and has a visible focus state.
- [ ] Form errors and status messages are announced and remain visible long enough to read.
- [ ] Images and icon-only buttons have appropriate alternative text or accessible names.

## Release evidence
- [ ] npm test and npm run build pass for the exact preview commit.
- [ ] User and admin Cloudflare Pages preview deployments both succeed.
- [ ] Record the tested commit SHA and preview URLs in the PR.
- [ ] Keep the change unpublished until the owner confirms browser testing and explicitly approves the merge.

## Expandable mobile workspace navigation
- [ ] At 320px and 375px widths, the workspace header exposes a clearly labelled navigation toggle.
- [ ] Open the navigation and confirm all section names, including Settings, About and Contact Us, are visible.
- [ ] Confirm the current section is announced as the current page and the toggle exposes its expanded state.
- [ ] Select a section and confirm the drawer closes and the selected section appears in the workspace.
- [ ] Close the drawer using the backdrop and the Escape key.
- [ ] Confirm desktop navigation remains unchanged at widths above 700px.
