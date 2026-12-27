# RouterGuard CWMP practical test checklist

This checklist validates the existing **read-only** CWMP path. It does not enable router configuration changes, Wi-Fi changes, device blocking, DNS changes, QoS, firewall rules, reboot or restore.

## Before starting

- Use a router you own or are explicitly authorized to administer.
- Confirm the router and ISP permit the owner to configure a CWMP/TR-069 ACS. Do not overwrite an ISP-managed ACS or change provider provisioning without permission.
- Confirm the latest RouterGuard Worker and Pages release intended for testing is deployed. A green GitHub merge/CI run alone does not deploy production.
- Confirm the Worker health/readiness checks and account session/MFA work in the intended environment.
- Sign in to RouterGuard with an account that has authenticator MFA enabled.
- Save/select the browser-local router profile that represents this exact router. Do not use a profile name or manually entered model as proof of identity.
- Record the router's exact manufacturer, product class/model, serial, hardware revision and software/firmware version privately. Never put serials, passwords, cookies, Authorization headers or config backups in GitHub issues or test logs.

## HS8145C5 live TR-069 screenshot evidence (2026-12-27)

The owner-provided live router page showed ACS Management enabled, Periodic Inform enabled, a 43200-second interval, blank ACS URL/username fields, and both Connection Request username/password fields marked required. The previously inspected saved XML backup reported CWMP disabled; these are different snapshots, so the live page is the newer indication but neither snapshot proves a successful authenticated Inform.

RouterGuard currently supports device-initiated HTTPS Inform and read-only polling. It does not yet implement an ACS-to-CPE Connection Request callback. Therefore the HS8145C5 candidate's credential issuance remains paused while the observed form requires callback credentials. Do not copy ACS credentials into Connection Request fields, invent credentials, or Apply partial settings. Continue only after callback support is implemented and tested or the ISP confirms those fields are optional on the exact firmware. Do not change ISP-managed settings without authorization.

## Stage A — enrollment and identity

1. Open Network overview → Router discovery and follow the ACS enrollment details shown by RouterGuard.
2. In the router's own authorized management interface, configure only the owner-approved ACS connection details supplied by RouterGuard. Keep the router's existing ISP settings intact unless the ISP explicitly authorizes a change.
3. Save/apply the router's CWMP settings using its own UI. Allow the router to initiate its outbound ACS connection; RouterGuard does not connect inbound to the private LAN.
4. Return to RouterGuard and refresh the enrollment status.
5. Confirm the enrollment is connected and the last authenticated Inform is fresh (within five minutes).
6. Confirm DeviceInfo is present and fresh (within five minutes), and its manufacturer agrees with the authenticated Inform identity.
7. Confirm exact serial identity is bound to the enrollment. A missing or mismatched serial must remain not ready.
8. Confirm model, hardware revision and firmware are router-reported values. Do not treat a family-name match or manually typed profile values as tested support.

**Pass:** the selected enrollment shows fresh authenticated identity evidence with no evidence reasons.

**Fail/stop:** no ACS contact, stale/future timestamps, missing DeviceInfo, mismatched serial/manufacturer/product class, or expired enrollment. Record the visible safe error reason; do not bypass the gate.

## Stage B — dashboard telemetry

1. Select the same saved router profile used for the enrollment.
2. Open Devices. Confirm only router-reported connected-host rows appear. Compare a small sample against the router's own client list.
3. Check that missing hostnames/IPs/MACs are shown as unavailable rather than fabricated, and that the bounded result count is respected.
4. Check Wi-Fi inventory counts. These are counts only; no SSID names, passwords or configuration controls should appear.
5. Open Live Traffic. Confirm Ethernet interface names/status and cumulative byte/packet counters are shown when available.
6. Allow at least two successful authenticated counter samples. Confirm rates appear only after two valid cumulative samples. First sample, missing counters, stale intervals or counter reset must not invent a rate.
7. Compare interface totals with the router's own status page. Document that totals may include all devices and are not per-device attribution.
8. Wait for a refresh and verify the displayed update timestamp advances. Stop polling or background the page and confirm stale snapshots are withheld after the freshness limit.
9. Switch to another saved router profile and back. Confirm data from the previous profile is cleared and never displayed under the new profile.
10. Verify browser-local traffic history separately from the current server snapshot: it must be isolated by router profile, retain no more than 288 samples per router, and discard samples older than 24 hours.
11. Switch profiles repeatedly and confirm one router's history never appears in another router's chart. Expire/revoke the enrollment and confirm its associated local history is pruned according to the implemented cleanup behavior.
12. Sign out or let the session expire. Confirm telemetry is no longer accessible. Re-test with MFA disabled only in a safe test account; the page must show the MFA requirement and no telemetry.

**Pass:** device inventory, Wi-Fi counts and interface counters match the selected authenticated enrollment, remain fresh/profile-scoped, and display no sample/demo data.

## Stage C — failure and privacy checks

- Disconnect or disable CWMP on the test router (only if safe), then confirm RouterGuard reports missing/stale telemetry rather than continuing to present old data as live.
- Test an expired enrollment, mismatched profile and stale DeviceInfo using automated fixtures/tests, not by altering production database records.
- Confirm no router password, router cookie, Basic Authorization value, serial number or raw device payload is written to browser local storage, application logs, D1 or GitHub.
- Inspect browser storage: only the documented, bounded traffic-rate history may be retained locally; it must be keyed per router, capped at 288 samples/24 hours, and must not contain raw device inventories, credentials, cookies or router configuration payloads.
- Confirm no Worker route acts as a proxy into the user's LAN and no local PC agent/localhost relay is installed or required.
- Confirm the command authorization endpoint remains fail-closed for actual writes. A preflight response is not proof of command execution.

## Results to record

Keep a private test note with:

- Date/time and RouterGuard release/commit tested.
- Router manufacturer, exact model, hardware revision and firmware (store serial privately; redact it in any shared report).
- ISP-customized firmware identifier, if visible.
- Whether owner-managed ACS configuration was available.
- Enrollment state and safe reason text.
- Device inventory comparison result.
- Ethernet interface/counter comparison result.
- Wi-Fi count result.
- Freshness, profile-switch, MFA and logout results.
- Browser-local history isolation, 288-sample cap, 24-hour retention and expiry/revocation cleanup results.
- Browser and OS versions, plus any browser/network errors.
- Known limitations and screenshots with secrets/serials/device identifiers redacted.

## Acceptance boundary

Passing this checklist proves only the tested read-only CWMP telemetry behavior for that exact router/firmware and test setup. It does not prove other models, all features, packet inspection, per-device bandwidth attribution or router write controls. Promote a capability to available only after independent exact-model, firmware and hardware-revision evidence plus automated and real-device validation. Keep all write controls disabled until a separate authorization, backup/recovery and command-execution test plan passes.


## Authentication gate checks before router validation

Run these checks with a disposable test account and a non-production test environment. Do not change the production administrator's MFA settings.

- With an account whose authenticator MFA is not enrolled, confirm the dashboard/router telemetry remains inaccessible wherever MFA is required. A password-only login must not be treated as proof of MFA enrollment.
- With MFA enrolled, submit an incorrect authenticator code and confirm no authenticated dashboard session is established.
- Submit a valid code only after the server has issued an MFA challenge; confirm a session is created only after successful verification.
- Sign out, then revisit the dashboard URL directly. Confirm the server-side session check denies access and no cached router telemetry is rendered.
- Expire the test session and repeat the direct dashboard navigation. Confirm the same fail-closed behavior.
- Record the result for each case without recording passwords, OTPs, authenticator seeds, cookies, session tokens or other secrets.

**Pass:** MFA enrollment state is enforced by the server, invalid or absent MFA verification never creates an authenticated session, and logout/expiry prevents dashboard and telemetry access.
