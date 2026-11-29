# ArtHQ launch offers: market comparison and decision

Researched 28 November 2026 using public vendor price pages and the existing ArtHQ service catalogue. This is a small comparison of advertised offers, not a market-size study or independent validation of competitors’ delivery quality. Prices can change; promotional subscriptions and one-time development fees are different purchase models.

The owner requested an entry-level offer and three website/app offers. The working interpretation is three total offers: Starter Website, Business Storefront, and Web App Starter. This is an agency service catalogue; it does not introduce a drag-and-drop website generator or claim that three customer applications have already been built.

## Evidence

| Comparison | Advertised price and scope | Implication for ArtHQ |
| --- | --- | --- |
| [Hostinger India](https://www.hostinger.com/in/website-builder) | Premium website builder: ₹149/month with 48 months prepaid (₹7,152), renewing at ₹449/month on the observed page | A budget customer can choose DIY. ArtHQ should sell scoped implementation and handover rather than compare its one-time build fee directly with a promotional monthly rate |
| [Shopify India](https://www.shopify.com/in/pricing) | Basic: ₹1,499/month on annual billing or ₹1,994/month on monthly billing | A store’s platform subscription is separate from implementation. A storefront proposal must identify recurring provider costs |
| [Setuware](https://setuware.in/pricing) | Advertises landing pages from ₹4,999, Website Build from ₹14,999, web application development from ₹49,999, and mobile development from ₹74,999; excludes GST and external services | Public starting prices span very different scopes. A small entry offer needs explicit page limits; a web-app offer should not imply a native app-store delivery |
| [Struxa India](https://struxa.in/pricing/?region=india) | Website implementation starts at ₹19,900 before its stated GST; separates external-provider bills and defines scope before delivery | Clear inclusions, change boundaries and handover are credible differentiators; “unlimited” custom development is a poor launch promise |
| [Visora](https://visoratechnologies.com/pricing/) | Starter site up to five pages: ₹14,999; ecommerce up to 50 products: ₹49,999; simple web apps: ₹74,999–₹1,24,999; its listed India prices exclude GST | Keep ArtHQ’s low-price offer smaller. Catalogue size, screens and roles distinguish a modest storefront/MVP from a broader custom build |

These are vendor assertions about their own services. They do not establish a national average, actual transaction prices, conversion rates or ArtHQ’s achievable margins. Inexpensive DIY tools are a meaningful alternative for a customer who can supply their own time; a fully custom project will need a larger quote when these scopes do not fit.

## Recommended catalogue

The following are **ArtHQ pricing and scope recommendations**, not externally verified market facts. The owner delegated offer creation. Exact scope, dates and the complete payable project total are agreed before approval; the application does not add a separate tax calculation. Applicable tax must be included in that agreed total. External platform, domain, hosting, email/API and gateway charges are separate and identified in the proposal.

| Offer | Starting project price | Customer and boundary | Planning estimate |
| --- | --- | --- | --- |
| Starter Website · Tier 1 | ₹9,999 | Independent professional/local business; up to three English pages, one enquiry form and WhatsApp link, one revision round; no store, accounts or custom admin | 7–10 working days after approved content and scope |
| Business Storefront | ₹29,999 | Small business/shop; up to six pages and 20 supplied products, an existing commerce platform and one gateway; excludes marketplace and custom ERP | 3–4 weeks after approved content and scope |
| Web App Starter | ₹74,999 | One operational workflow; up to five primary browser screens, two roles and one data model; excludes native app stores, multi-tenant SaaS billing and complex integrations | 5–7 weeks after workflow/scope approval |

[The typed catalogue payload](offers/launch-packages.json) contains the complete inclusions, support windows and exclusions. Plans are starting points: no package grants Geraki permission to approve scope or publish changes. The owner-approved refund policy and business details remain separate saved settings and are preserved when packages are published.

### Commercial sanity check

Illustrative capacity assumptions, not observed costs: ₹500 per delivery hour, with 30% of that labour budget reserved for QA/rework. A 12-hour Starter allowance implies ₹7,800 before other operating costs; a 35-hour Storefront allowance implies ₹22,750; a 90-hour Web App allowance implies ₹58,500. Compared with the recommended prices, the remaining amounts are ₹2,199, ₹7,249 and ₹16,499 respectively **before** tax, sales/support time, provider fees and overhead. This is not a profit forecast. If actual effort exceeds those allowances, narrow the scope or reprice before approval. A substantially custom ecommerce implementation does not fit the Storefront allowance.

Do not advertise guaranteed rankings, leads, revenue, unlimited revisions or a delivery date before inputs are ready. Estimate ongoing provider costs in the written proposal, retain client-owned accounts and obtain approval for changes outside scope. Reassess pricing after the first three completed projects using recorded delivery/support hours and actual running costs.

## Fit with this codebase

- Offers use the existing `ServicePackage` schema, administrator API and Firestore settings record; there is no new billing subsystem.
- Starter and Storefront map to `websites`; Web App maps to `apps`. Published offers appear in Geraki’s allowed package context and the booking selector.
- The ₹500 booking is credited toward the first 30% milestone when the saved `bookingCredited` setting is enabled. Admin approval still sets the final scope and total; later 40%/30% milestones retain the existing release controls.
- Only explicitly published records enter `/api/site`. Draft offers remain administrator-only. Existing settings, articles, orders and payment credentials must be preserved.
- Publication is additive. A new public offers section uses the same records as booking, so the advertised price and selectable package cannot drift into separate hardcoded catalogues. Its links preserve the chosen service and package through sign-in; only supported internal return paths and a published matching package are accepted.

## Verification and recovery

Validate the payload against `packageSchema`, publish through the authenticated administrator settings API after backing up saved settings, then confirm the public API and browser catalogue. Check website/app selection, draft hiding, mobile layout, keyboard access, error states and booking compatibility. Real test-mode capture/refund acceptance is tracked in [verification](verification.md).

To stop new sales, unpublish a package in Admin → Packages; retain the record/ID and existing orders. The catalogue JSON is an auditable snapshot, not a startup seed: deploying code must never overwrite administrator-edited business settings or offers.
