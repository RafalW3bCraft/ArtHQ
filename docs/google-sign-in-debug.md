# Google callback repair — 28 November 2026

The owner reproduced `auth/popup-closed-by-user` after Hosting release `f25f44f7ec70a305`. The earlier popup-opening/cancellation checks did not exercise Google's return path and did not establish successful sign-in.

ECC browser QA, security review and verification workflows were used. The ECC Chrome MCP could not launch because `/opt/google/chrome/chrome` is missing; its supported Playwright fallback exercised Chromium and Firefox. No real Google credentials were entered, no valid provider credential was forged, and no account was created by these probes.

## Reproduction and diagnosis

Before the repair, the website used `arthq-tech.firebaseapp.com` as its auth domain while users visited `arthq-tech.web.app` or `arthq.tech`. Their auth helper storage was cross-origin.

A controlled Chromium probe opened Google and then returned a deliberately invalid OAuth code through the real Firebase callback. On `arthq-tech.web.app`, the original cross-domain helper closed the popup, the SDK reported `auth/popup-closed-by-user`, and no `accounts:signInWithIdp` request followed. In the same browser, changing only the browser's served auth configuration to the site's own domain and permitting its helper iframe delivered the callback: Firebase received the invalid code and rejected it with HTTP 400, and the SDK reported `auth/invalid-credential`. This isolates the lost callback to the cross-origin handoff; it is consistent with browser storage isolation. Firefox's controlled invalid-code callback reached Firebase with the original configuration, so the failure is browser-dependent.

The same-site provider request initially exposed a second, definite blocker: Google returned `redirect_uri_mismatch` for `https://arthq-tech.web.app/__/auth/handler`. Firebase's authorized domains alone do not register Google OAuth redirect URIs. The available cloud credentials can inspect Firebase configuration but cannot edit this Google OAuth client. Its registration was subsequently updated by the owner in [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients?project=arthq-tech).

The implementation follows [Firebase's same-origin auth-domain guidance](https://firebase.google.com/docs/auth/web/redirect-best-practices). A separate, fresh authorization-page check confirmed `redirect_uri_mismatch` for both proposed production callbacks, including `arthq.tech`.

The committed operator probe independently failed on the current `arthq-tech.web.app` release (`callbackDelivered: false`, `sameOriginHelper: false`, `auth/popup-closed-by-user`) and passed callback delivery on `https://arthq-tech.firebaseapp.com` (`callbackDelivered: true`, `sameOriginHelper: true`). The latter already has its registered provider callback and can be used as a temporary account-site workaround. These probes use no real Google identity and do not certify successful account login.

## Callback repair

- Explicitly approved HTTPS hosts select their own auth domain via `VITE_FIREBASE_AUTH_SAME_ORIGIN_HOSTS`. Unregistered hosts, lookalike domains and HTTP origins retain the configured fallback.
- Hosting and Express CSP permit the site's own Firebase iframe while retaining frame-ancestor denial and `same-origin-allow-popups`.
- A failed/blocked popup offers an explicit full-page Google sign-in or account-link action when same-origin configuration supports it. Closing a popup never automatically redirects the user.
- The login page consumes redirect results, refreshes linked users/tokens, handles safe return errors and shares pending results across StrictMode consumers.
- The closed-window message no longer assumes that the user closed it; provider responses and credentials remain hidden.
- Screenshot review found the floating Geraki launcher covering the mobile recovery button. It is hidden on `/login`; chat remains available on the existing project/public flows.
- `pnpm verify:google-browser` tests the actual callback with a deliberately invalid code. Opening Google's form alone cannot pass this probe. A passing probe proves callback delivery/rejection, not a completed real-account login.

## Activation and rollback

Keep existing OAuth redirect URIs and add both:

```text
https://arthq-tech.web.app/__/auth/handler
https://arthq.tech/__/auth/handler
```

After registration, verify that Google accepts both exact URIs, then build with `VITE_FIREBASE_AUTH_SAME_ORIGIN_HOSTS=arthq-tech.web.app,arthq.tech` and deploy Hosting. Add the corresponding public build argument when rebuilding the backend image. Do not activate an unregistered host or silently fall back to another OAuth client. Localhost requires its own registered callback and HTTPS/proxy setup before using same-origin redirect recovery; the production host list does not enable localhost redirects.

Run `SITE_URL=https://arthq-tech.web.app pnpm verify:google-browser` and repeat for `https://arthq.tech`; set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` when using an installed browser override. `GOOGLE_PROBE_BROWSER=firefox` selects Firefox. The probe emits only safe flags/reference codes; it never prints OAuth URLs, state, credentials or provider response bodies. Then have the account holder complete Google sign-in and verify the intended UID, protected route and sign-out.

On 28 November the owner completed registration. Fresh, separate Google authorization checks accepted both callback URIs without `redirect_uri_mismatch`. The selected administrator account is now email-verified and has `google.com` linked, with its UID and administrator claim preserved. Deployment and live callback results are recorded in [verification](verification.md).

## Verification

| Check | Evidence |
| --- | --- |
| Build/types | Passed under Node 22.23.5; production assets also built with both proposed same-origin hosts enabled |
| Unit/API | 114 tests passed across nine files, including approved-host isolation, return-result concurrency/recovery and CSP protection |
| Targeted Google browser behavior | 18 desktop/mobile cases passed for popup errors, explicit redirect recovery, linking and return navigation/errors |
| Browser regression | All 58 cases passed again after the mobile overlap fix, including six breakpoint samples of the recovery UI and keyboard activation |
| Responsive recovery UI | 375/768/1440 screenshots reviewed; no overflow or axe violations; keyboard activation checked. Initial review found the launcher overlap described above |
| Dependencies/secrets | Dependency audit: zero known vulnerabilities; all three configured server secrets absent from public build assets |
| Auth/Firestore emulators | Nine tests passed in the preceding repair; no storage/auth backend change in this patch |
| Coverage/lint/vitals | Coverage and Core Web Vitals not measured; no standalone lint task |
| Visual comparison | INCONCLUSIVE: no committed screenshot baseline. Responsive screenshot inspection does not establish pixel regression or full accessibility conformance |
| Target acceptance | Initial cross-domain callback failed; both replacement OAuth registrations now pass. See the deployed callback results in [verification](verification.md). Owner account linkage and verified email were independently confirmed through Firebase administration |

The OAuth registration gate is satisfied. The controlled callback probe establishes transport and safe rejection of an invalid credential; the owner completed the real Google account interaction. Full payment production acceptance is tracked separately in [verification](verification.md).

Rollback after activation: restore the preceding Hosting release or rebuild with an empty `VITE_FIREBASE_AUTH_SAME_ORIGIN_HOSTS`; retain the existing Google client/provider credentials and callback registrations. No account, claim, content or payment migration is required.


## Activated release

Hosting release `8c2d45ac5a723932` activated the callback repair after both Google registrations passed. The following release `18eaa569cf293a1e` adds safe `auth/missing-or-invalid-nonce` guidance, the published offers section and the Services heading fix. Final controlled **full-page** recovery checks pass on both production domains: provider acceptance, first-party helper, callback delivery, return to the login page and safe rejection of the deliberately invalid test code. The nonce failure remains rejected; no OAuth validation was disabled. Both the real owner’s Google linkage/verified email and its existing administrator claim were confirmed independently. Latest local checks: 118 unit/API tests, nine emulator tests and all 66 browser tests passed. Hosting release `5d7711811932f683` subsequently preserves the chosen service/offer through authentication with strictly validated internal return paths. These results do not certify payment-provider capture or external notification delivery.
