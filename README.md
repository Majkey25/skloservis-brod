# Skloservis Brod

[![Site checks](https://github.com/Majkey25/skloservis-brod/actions/workflows/site.yml/badge.svg)](https://github.com/Majkey25/skloservis-brod/actions/workflows/site.yml)
[![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)](https://astro.build)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)](.nvmrc)
[![Pages CMS](https://img.shields.io/badge/Pages_CMS-configured-111827)](.pages.yml)
[![Last commit](https://img.shields.io/github/last-commit/Majkey25/skloservis-brod)](https://github.com/Majkey25/skloservis-brod/commits/main)

Website for **SKLOSERVIS-BROD s.r.o.**, a custom glass workshop in Uherský Brod, Czech Republic. Built with static Astro pages, validated bilingual business content and a Pages CMS configuration.

Production address: [www.skloservis-brod.cz](https://www.skloservis-brod.cz/). The [source repository](https://github.com/Majkey25/skloservis-brod) uses GitHub Actions and GitHub Pages with this custom domain. The [github.io address](https://majkey25.github.io/skloservis-brod/) redirects to the custom domain; preview builds remain separate `noindex` artifacts.

## Included

- Czech and English home, product, service, gallery, contact and legal pages, preserving existing Czech product addresses.
- Responsive layouts, instant language switching, an animated theme switch and persistent manual choices, with reduced-motion support.
- A first-visit entrance that starts after the page has painted, expandable company text that types itself in, and a consent-first map panel.
- Editable weekly opening hours, Czech public-holiday closures, dated exceptions and scheduled information, attention and warning notices, evaluated using Europe/Prague dates.
- Local optimized photographs that expand beyond their frames on hover or focus, a keyboard-accessible gallery viewer and CMS gallery fields.
- Service and product cards that turn over on mouse hover, with a button for keyboard and touch, plus scroll reveals and counting annual figures that stay readable without JavaScript or with reduced motion.
- Google Maps loaded only after visitor consent, with an external map link available without JavaScript.
- Google and Firmy.cz ratings with check dates and profile links, plus selected Google reviews quoted verbatim, all editable in the CMS without loading third-party widgets.
- Phone/email copying and a direct enquiry form with product-specification guidance.
- Build-time content validation and focused tests for dates, schedules and invalid content.
- GitHub Actions checks for formatting, TypeScript, tests and the static build, followed by Pages publication for successful pushes to `main`.

CMS forms and content validation are configured. CMS sign-in, account permissions and a live save-to-deployment round-trip require an authorized account. Enquiries use Web3Forms with validation, a sending state, a one-minute deadline and preserved input on failure. The optional public `web3forms_access_key` selects a form and its verified recipient; without a key the form is hidden. Phone and email are encoded in HTML to reduce basic scraping; contact buttons decode them on interaction. This is not encryption: public profiles, public source code and its history, and browser execution still expose the details. Without JavaScript the form is hidden and a public business listing remains available. Relay acceptance alone does not establish inbox delivery.

## Stack

| Layer      | Technology                                    |
| ---------- | --------------------------------------------- |
| Site       | Astro, static output                          |
| Types      | Strict TypeScript                             |
| Content    | YAML, validated schemas, Pages CMS            |
| Images     | Local assets, Astro image pipeline and Sharp  |
| Checks     | Astro check, Node.js test runner and Prettier |
| Deployment | GitHub Actions and GitHub Pages               |

## Local development

Use Node.js 24.

```sh
npm ci
npm run dev
npm run format:check
npm run check
npm test
npm run build
```

Measure every built page and its sections at mobile and desktop widths with an installed Chrome:

```sh
node scripts/measure-performance.mjs dist .reference/performance/before
node scripts/measure-performance.mjs dist .reference/performance/after
node scripts/compare-performance.mjs .reference/performance/before .reference/performance/after
```

Save the baseline before changing and rebuilding the site. Reports preserve the measured HTML and reject reuse of an existing report directory. They include fixed network/CPU profiles, section layouts, asset bytes, screenshots and three mobile homepage Lighthouse runs with DevTools throttling. The comparison checks content, metadata, layout and animation parity; it lists changed screenshot pixels for inspection. Use the optional `lighthouse` argument to repeat only the Lighthouse samples of an existing report. These are local lab measurements, not field INP.

## Editing content

Business content lives in [`src/data`](src/data). The [Pages CMS configuration](.pages.yml) exposes editing forms. See the [Czech editing guide](docs/editace.md) for opening hours, notices and gallery updates. An authorized GitHub account and Pages CMS access are required.

## Which opening hours will visitors see?

For a one-day change, add a dated exception in [hours.yaml](src/data/hours.yaml). Leave the weekly schedule in place. A matching exception also wins on a public holiday.

```mermaid
flowchart TD
    Now["Date in Europe/Prague"] --> Match{"Dated exception?"}
    Match -->|Yes| Special["Use exception slots"]
    Match -->|No| Closed{"Holiday closure applies?"}
    Closed -->|Yes| None["No walk-in hours"]
    Closed -->|No| Week["Use weekday slots"]
```

[The schedule code](src/lib/schedule.ts) includes both boundary dates of an exception. Within a time slot, the opening minute counts and the closing minute does not. A slot of 08:00 to 12:00 therefore shows closed at noon. A [notice](src/data/banners.yaml) can explain a closure, but changing its text alone leaves the hours unchanged.

## Publication

The [Site workflow](.github/workflows/site.yml) verifies pull requests and pushes to `main`. Every push to `main`, including a CMS save that creates a commit there, publishes only after all checks pass. An authorized manual run on `main` can also publish by enabling `publish`; its default is checks only.

Both publication paths deploy the artifact produced by the same run's verification job, without a second build. That job checks the artifact's indexing state before upload. The repository variable `SITE_DEPLOY_TARGET` selects the target. Unset, empty or `preview` builds the noindex preview in `dist`; any other value except `production` fails the run. Only `production` on a `main` push or manual run builds the production site; pull requests always build the preview. Failed validation prevents artifact publication and deployment, leaving the previous successful site online. Pull requests and manual runs on other branches cannot deploy. Future notices and opening-hour exceptions are already included in page data, so their date changes do not require daily scheduled builds. Without JavaScript, dated information remains readable with its validity dates.

The [Czech deployment and domain handover guide](docs/nasazeni.md) covers production configuration, DNS and mail safeguards, verification and rollback. While the custom domain is attached, restore a verified production build for rollback; a preview build uses a different base path and indexing policy.

## Privacy and legal information

The repository includes Czech and English [privacy notices](src/pages/ochrana-osobnich-udaju.md), [cookies and storage information](src/pages/cookies.md), and [company and consumer information](src/pages/pravni-informace.md). No analytics or advertising is configured. Web3Forms receives enquiry data only on submission. Legal notices describe the current implementation; account-specific provider arrangements and operational retention procedures require separate verification.

Supplied photographs and branding belong to their respective rights holders. No open-source media license or stock-video rights are implied.
