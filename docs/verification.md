# ArtHQ verification and activation status

Production audit: **68/100, risky for a paid launch**, because the deployed payment capture/refund journey has not yet passed end to end. The public website, reviewed publishing, Geraki, Google callback repair and three scoped offers are deployed. **Checkout is enabled in Razorpay test mode.** This is not live-payment activation or an assertion that every external acceptance check is complete.

Verified on 28 November 2026 using ECC production audit, security review, browser QA, market research and verification workflows. Source and private data were not uploaded to a third-party audit service. The Chrome MCP browser was unavailable; Playwright used the installed Chromium override.

## Latest changes and results

The owner saved the approved business address/refund policy and approval flag. `/api/site` now reports `checkoutAvailable: true`, `paymentMode: "test"`, and three published packages. Runtime Secret Manager values match the local test credentials; Razorpay’s Orders API accepts them with HTTP 200. There is no separate frontend checkout switch.

The owner delegated creation of three website/app offers following market research. [The evidence and pricing assumptions](market-analysis.md) distinguish platform subscriptions from one-time implementation fees. The published Starter Website (₹9,999), Business Storefront (₹29,999) and Web App Starter (₹74,999) use the existing administrator settings API. The publication preserved the saved address, policies, approval, booking-credit setting and contact email. [The catalogue snapshot](offers/launch-packages.json) is reference data, not a startup seed.

The public Services section, Geraki and booking read the same saved packages. An anonymous customer’s chosen offer/service now survives sign-in; the reproduced login handoff previously dropped it. A strict helper rejects external/malformed/duplicate return targets and validates bounded booking parameters. Preselection requires a matching published offer. A real MiniMax M3 reply returned all three current starting prices without thinking output. An accessibility check exposed a pre-existing Services heading gap; an intermediate heading now supplies the correct hierarchy.

A reproduced admin defect caused package saves to publish unsubmitted Settings edits; overview refreshes could also discard those edits. Settings drafts now survive refreshes and failed saves, are scoped to the signed-in UID, and publish only when Save settings succeeds. Package actions use saved settings; settings saves preserve the latest packages. The form shows missing saved checkout requirements and unsaved-change guidance.

## Local verification

| Check | Result |
| --- | --- |
| Runtime/tooling | Node 22.23.5; pnpm 9.15.9 |
| TypeScript | Passed |
| Production build | Passed; no large-chunk warning |
| Unit/API | **118 passed**, ten files; provider diagnostics, approved OAuth-host isolation, redirect-result concurrency, CSP, authorization, generation and payment regressions |
| Auth/Firestore integration | **Nine passed** on demo emulators; account recovery/revocation, Google linking with preserved UID/claims, cross-user denial, payment and job races, milestone/refund workflow |
| Browser regression | **All 66 passed** on desktop/mobile after the final Services heading fix; offers, prices, unpublished-offer hiding, service selection, keyboard access, error recovery and existing product journeys |
| Offer validation | All three catalogue records passed `packageSchema`; unique IDs and valid service IDs/prices |
| Dependency audit | Zero known advisories across installed production/development dependencies |
| Public asset secret check | 13 files checked against the three configured server AI/payment secrets; zero matches |
| Diff review | No whitespace errors |

Browser APIs/identities and payment-provider responses in local suites are mocked. The emulator workflow uses real Firebase emulator transactions and a simulated provider, including concurrent checkout/capture replay and exact milestone arithmetic. These checks do not establish deployed provider capture, refund or real email delivery. Coverage and Core Web Vitals were not measured; there is no standalone lint task or committed screenshot baseline. Visual regression remains INCONCLUSIVE; representative screenshots and axe checks do not establish full accessibility conformance.

## Current releases and recovery

| Surface | Current | Previous |
| --- | --- | --- |
| Firebase Hosting | `5d7711811932f683`, 28 Nov 08:07 UTC; offer selection retained through authentication | `18eaa569cf293a1e`, 07:53 UTC; public offers and safe nonce recovery |
| Cloud Run | `rafalwebcraft-api-00007-gvj`, `asia-south1` | `rafalwebcraft-api-00006-dgd` |
| Backend build | `8ef0f7b9-d859-4170-897d-c09bb85bdc3b` | Earlier builds retained in Cloud Build |
| Backend image | `asia-south1-docker.pkg.dev/arthq-tech/arthq/api:cb8c006c5c694faa` | Previous revision retained |

Hosting serves https://arthq-tech.web.app and https://arthq.tech; API forwarding still targets the existing backend. These frontend releases require no new API. The backend image’s fallback frontend predates the latest Hosting UI; Firebase Hosting is the canonical website. Existing content/settings were backed up before release and offer publication, including a separate snapshot after the owner saved approved policies. No order, article or policy migration was required.

Restore the previous Hosting version through release history while retaining `/api/**` forwarding. Rebuild with an empty same-origin host list only if reverting that auth configuration; retain existing OAuth client credentials and registered callbacks. Backend rollback, queue controls, secrets and incident procedures are in [operations](operations.md). Published offers can be unpublished through Admin → Packages without altering existing orders.

The unchanged backend image previously passed non-root startup, JSON authorization denial, frontend/TLS smoke checks and an image gate with zero high/critical findings. Its retained findings are 21 medium, 12 low and two unknown package findings; no severity suppression was used. This frontend release did not build or rescan a new container. See [the container audit](container-audit.md).

## Deployed Google acceptance

The original cross-domain Chromium callback loss was reproduced, rather than inferred from popup opening. Both replacement callback URIs are now registered with the project’s OAuth client, and only the two approved HTTPS hosts select same-origin Firebase helpers. Hosting CSP permits the helper while retaining frame denial for application pages and `same-origin-allow-popups`.

- Fresh Google authorization checks accept both exact production callback URIs without `redirect_uri_mismatch`.
- Deployed controlled popup probes on both domains deliver a deliberately invalid OAuth code to Firebase and receive rejection; both report first-party helper storage and successful callback delivery.
- Four popup/cancellation checks at widths 375/1440 on both domains passed with recovery controls, safe references, no page/CSP errors, no axe violations and no overflow on release `8c2d45ac5a723932`.
- Full-page recovery on the final release also passes on **both domains**: provider acceptance, same-origin helper, callback delivery, return to `/login`, and safe rejection guidance. One deliberate invalid-code path produces `auth/missing-or-invalid-nonce`; that known failure now has a safe recovery message. Nonce/state validation was not bypassed.
- On final release `5d7711811932f683`, a further real full-page callback probe on `arthq-tech.web.app` retained the selected app service/package in its return URL and showed safe rejection of the invalid code. Both domains also passed anonymous offer → login context checks at widths 375/1440.
- Firebase administration independently confirms the selected owner UID `3WS0M7DrwTVs3TmkQYZet9d3d4l2` has a verified email, `google.com` linkage and its administrator claim. The owner completed the real account interaction. Agent probes used no Google password or valid provider credential and do not substitute for the owner’s sign-in/sign-out acceptance.

[The Google debugging record](google-sign-in-debug.md) retains reproduction, browser-dependent behavior, activation and rollback details. Temporary operator signing access was removed after session creation; session credentials were held only in memory during checks and were not saved in repository files. Operator browser/process sessions were closed after verification.

## Other deployed acceptance

| Area | Evidence |
| --- | --- |
| API forwarding | Hosted health, readiness, settings and content return successful, schema-checked JSON |
| Administrator readiness | Storage, Featherless, Razorpay, policies, packages and generation all report configured |
| Geraki | Both pinned models previously returned real responses; a fresh MiniMax M3 response accurately returned all three current offer prices |
| Reviewed articles | Three reviewed generated articles remain published and reachable; [bodies/provenance](articles/README.md) retained |
| Generation | Three topic jobs and a manually polled W3C feed candidate completed; 20 feed entries were imported |
| Draft privacy | Attributed feed draft remains unpublished and public HTTP 404 |
| Worker idempotency | Real authenticated duplicate Cloud Tasks delivery preserved a reviewed article byte for byte |
| Queue | `arthq-articles`, `asia-south1`; concurrency one; at most three automatic attempts |
| Authorization | Anonymous admin/worker calls denied; worker verifies Google OIDC caller/audience; database direct-client denial deployed |
| Offers release acceptance | Final hosted main asset matches the local build byte for byte; three cards/prices and correct app-service links pass on both domains at 375/1440, with no axe violations, overflow, page errors or API failures |
| Prior live browser coverage | 45 read-only route/viewport checks plus article/admin checks; no recorded missing headings, overflow, page/API errors in those sweeps |
| Monitoring | Two HTTPS/JSON uptime checks and two incident policies; owner reports external alert-delivery acceptance. Google Cloud policies still have no attached notification channels |

## Deployed payment acceptance

Test key authentication and matching deployed secrets pass. Earlier signed synthetic webhook checks returned 200 and forged signatures returned 400. A prior real provider order opened checkout at desktop/mobile widths and remained unpaid. Those checks establish configuration and presentation only.

The current acceptance run created one explicitly labelled QA project through the real hosted booking form: `1705e8de-ebe5-4f71-af30-7bf5fd58d695`. It uses the published Starter offer and owner-selected account. Its ₹500 booking produced a real Razorpay **test** order and reached provider test-card authentication using documented test data and a fictional phone number. At the latest inspection the application milestone is `pending`, the provider payment is `created`, and no captured payment is recorded. No real card, phone number or real-money payment was supplied. The card flow remained at authentication; its provider frames include hCaptcha. The owner was asked to resume this same pending order in a normal browser. The automated checkout window was closed before that handoff. Do not mark this journey passed or approve/release milestones until the provider confirms capture.

## Remaining completion evidence

- Complete the real test-mode booking → signed callback/capture → approval → 40%/30% release → reconciliation/refund journey and observe actual provider webhook delivery/replay. The automated checkout remained at provider authentication; its frame inventory included an hCaptcha verification screen. A normal-browser owner test is required. A read-only diagnostic found only provider-owned unsafe-response-header warnings, not an ArtHQ CSP frame violation; the application policy was not widened to suppress those warnings. Emulator and signed-synthetic evidence is recorded separately.
- A deployed public Geraki reply has not been exercised in this release; local moderation, delayed-reply visibility and retry tests pass. A real public-reply acceptance check remains separate from the successful private Geraki price comparison.
- The owner reports account/email and external alert checks complete. Agent-executed real verification/reset delivery is not independently established by emulator tests. The two Google Cloud policies need attached verified channels if they are intended to deliver alerts; an external service may be the owner’s active alert path.
- CI configuration includes types, build, unit/API, browser/emulator suites, dependency checks, runtime smoke and a pinned container scanner. A remote green CI run has not been verified in this workspace. Do not infer CI status from local results.
- Lower-severity container findings and the absence of a committed visual baseline remain documented limits. No claim of formal accessibility/security certification is made.
- Historical `content` and `blog_posts` collections were initially empty; no legacy articles were recovered or deleted. Existing publications and settings are retained.
- Local ADC/service-account credentials remain absent. Local service checks fail in a controlled way; hosted checks run independently. Public Firebase browser configuration is not a server credential.

The paid production completion gate remains open until the real payment acceptance above passes. Test checkout and published offers are active; live payment credentials have not been enabled.
