# Phase 2.3 branding and preloader review checkpoint

Implemented on `foundation/security-audit` for manual owner review. No commit, push, deployment, production change, backend change or owner database migration/reset was performed. Phase 3 has not started.

## Preview

- Frontend: http://localhost:3001
- Login: http://localhost:3001/login
- Internal Admin: http://localhost:3001/admin/internal
- Products Admin: http://localhost:3001/admin/products
- Backend: http://127.0.0.1:8083
- Existing owner database remains `blitz-new-dev-testing`.

The canonical frontend, PHP and existing mail worker remain running. No private configuration or encryption key was changed. Ordinary navigation, authentication and the mail worker retain their existing configuration and policies.

## Asset inspection and centralized variants

Inspected the supplied artwork before implementation:

| Variant            | Actual asset                                     | Usage                                                                                              |
| ------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `light-background` | `src/assets/blitz-new-logo.png`                  | Light public navigation, mobile drawer, light application headers and equivalent existing surfaces |
| `dark-background`  | `src/assets/logo-white-main.png`                 | Footer, dark authentication branding, administrative sidebars and administrative mobile drawer     |
| `icon`             | `public/portfolio/brand/blitz-new-logo-icon.png` | Document-entry preloader; existing portfolio icon compositions remain untouched                    |

`BrandImage` and `Logo` in `src/components/layout/Logo.tsx` provide the common asset selection. Existing `light`/`dark` aliases remain compatible, while updated dark placements explicitly use `dark-background`. Selection follows the actual surface rather than global theme state. The former constructed icon-plus-text treatment on light navigation was replaced by the supplied complete full-color artwork.

No supplied artwork was redrawn, recolored, cropped or modified. Images use `object-fit: contain`, explicit intrinsic proportions and controlled container dimensions. Artificial white rectangles, padding fields and decorative frames were removed from the shared web logo. Normal dark sidebar/footer logos are 160px high, compact sidebar logos 56px, authentication mobile logos 112px and light header logos 64px. These sizes reflect the square proportions of the supplied full-logo files; there is no separately fabricated wordmark.

The new white asset was already supplied by the owner. The pre-existing deletion of `src/assets/logo-white2.png` was preserved, not restored. No client, project, partner or technology logo was replaced.

## Web interface audit

- Shared public desktop/sticky header and the light mobile drawer use the complete full-color logo.
- Shared footer uses the transparent white logo directly on navy.
- Login, recovery, reset, activation, two-factor enrollment/challenge, recovery-code and security screens share the corrected dark AuthLayout branding.
- Internal and Products Admin sidebars, collapsed sidebars and dark mobile navigation use the white variant. Their navigation, tables, statistics, authorization and account menus were preserved.
- Existing subscriber verification pages inherit the corrected AuthLayout. Other existing light application shells inherit the complete light-background logo without activating their contained future modules.
- Public homepage, services, industries, contact, portfolio and project pages retain their layouts and shared header/footer. Portfolio hero sunburst animation and client/project graphics remain unchanged.

The separate `src/portfolio/components/Brand.tsx` is used by the dedicated print publication, not the shared web navigation. It and the print artwork were deliberately left unchanged. The existing downloadable PDF was not regenerated; its SHA-256 hash matched before and after this checkpoint.

## Preloader design

The fixed document-entry overlay is predominantly white, with a smooth elliptical navy fade originating just below the bottom-left corner. Top-left, center, top and right stay bright. The dark and transitional area occupies a small corner region; there is no hard diagonal boundary. The design reuses `--brand-dark` and `--brand-orange`, with warm amber highlights and white/neutral blending stops. Visual review was performed on desktop and mobile captures.

The official sunburst remains the primary graphic, centered in the bright region, without a square/circle/frame. It scales responsively from 132px to 180px, with a restrained uppercase brand caption. Explicit dimensions/aspect ratio reserve its space before the asset loads.

The one-shot ignition uses a gentle 3% entrance scale and controlled low-contrast opacity pulses, then settles. A brief warm finishing glow appears when hydration is ready. No high-contrast strobe, random flashing, recurring aggressive logo pulse or extra animation dependency was introduced. On fast/cached loads, the long ignition is intentionally abbreviated by genuine readiness rather than delaying the application to finish decorative animation.

The custom indicator beneath the mark has a four-pixel track in a twelve-pixel effect area, 180-280px wide according to viewport. An orange-to-amber clipped electrical pulse travels left to right with a sharp bolt-like leading edge. Its position is indeterminate: there is no fabricated percentage, elapsed-progress calculation or `aria-valuenow`. On readiness it resolves into a short finishing illumination and the overlay fades out over 240ms.

## Lifecycle, accessibility and fallbacks

`ApplicationLoader` remains in the root document shell, including SSR/shared-hosting prerender output, so initial loads, reloads, new tabs and direct routes receive the overlay before hydration. The existing component instance stays completed during ordinary client navigation; it does not interrupt dashboard view changes or public SPA navigation.

Readiness is the first animation frame following React hydration. It is not a claim that every image/provider request has completed, and it does not replace the authentication screens' independent session/CSRF readiness checks. The loader does not rotate sessions, change authentication state or influence authorization. There is no multi-second mandatory animation delay.

While active, CSS locks background scrolling. The ready state releases the lock immediately and removes pointer interception while the visual overlay fades. If JavaScript/hydration never initializes, an eight-second CSS-only failsafe both hides the overlay and releases scrolling. A no-script style hides it and restores scrolling directly. A failed icon request can fall back to the existing text identity without holding application readiness hostage to an image request.

Reduced-motion users receive a static logo/energy treatment and immediate/simple removal. Loading status is screen-reader compatible and the indicator is semantically indeterminate. There are no focusable overlay controls, focus trap or permanent document interaction lock.

The loader is omitted from `/portfolio/print` and also hidden in print media. Print scrolling is restored independently. No preloader was inserted into the PDF or publication artwork.

No Hostinger/CDN/WAF/bot/browser-verification mechanism was modified. This is only an application visual overlay after the application's document can be served; it cannot replace an external challenge that precedes that document.

## Files changed

Application code:

- `src/components/layout/Logo.tsx`: centralized supplied asset variants and removal of constructed branding/white fields.
- `src/components/common/ApplicationLoader.tsx`: branded composition, indeterminate energy, image failure handling and print exclusion.
- `src/components/layout/Footer.tsx`: explicit dark-background variant.
- `src/components/platform/AdministrationPage.tsx`: explicit dark sidebar/drawer variants.
- `src/components/platform/AuthLayout.tsx`: transparent white-logo treatment and mobile header height adjustment.
- `src/styles.css`: bright gradient, ignition/energy/exit animations, temporary scroll lock, failure, reduced-motion and print rules.

QA/documentation:

- `scripts/capture-phase23-before.mjs`
- `scripts/capture-phase23-preview.mjs`
- `scripts/test-phase23-branding.mjs`
- This report.

There is no diff under `backend/`, no environment change and no database migration. The original full-color/icon assets, portfolio implementation, print implementation and PDF were not edited.

## Before/after evidence and recording

Artifacts are outside the repository and deployment tree:

`C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\`

Before implementation, `phase23-before/` captured the existing loader, login branding, footer and both administrative dashboards. The before capture uses actual isolated PHP/MariaDB administrator sessions; no owner password or authenticator was accessed/reset.

After implementation, `phase23-after/` contains:

- `loader-energy-1440.png`, `loader-energy-390.png`: representative energy frames and bright/navy composition.
- `loader-1440.png`, `loader-390.png`: ordinary actual loader frames.
- `login-1440.png`, `login-390.png`: final empty login forms and white authentication logo.
- `forgot-password-1440.png`, `forgot-password-390.png`.
- `footer-1440.png`, `footer-390.png`.
- `internal_admin-1440.png`, `internal_admin-390.png`.
- `products_admin-1440.png`, `products_admin-390.png`.
- `ignition-desktop.webm`: complete actual browser recording under a controlled 1.2-second script-delivery delay, including ignition, traveling energy, finishing fade and usable login page.
- `results.json`: final browser assertion count.

The representative energy screenshots pause the browser's existing CSS pulse at its 450ms frame for consistent visual inspection. The animation recording is unpaused. Network-delay/script-failure simulations exist only in QA and introduce no production delay or authentication bypass. Password/code/QR/recovery secrets are not displayed. Empty public form captures preserve visible eye controls without unnecessary redaction masks. QA artifacts are not copied into production packages.

## Executed verification

| Verification                                         | Result                                                                                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| New real branding/preloader/admin browser suite      | 302 checks passed                                                                                                                  |
| Requested widths                                     | 360, 390, 430, 768, 1024, 1280, 1440, 1920px                                                                                       |
| Loading cases                                        | Normal, cached/reload, direct public/admin/portfolio, back/forward and client navigation                                           |
| Failure/accessibility cases                          | Script/hydration failure, eight-second unlock, failed image, no-script, reduced motion, no fake percentages, no print loader       |
| Branding                                             | Correct light/dark source, transparent backgrounds, prominent sidebar logo, mobile drawer, no broken images or horizontal overflow |
| Existing admin browser suite                         | 68 assertions passed                                                                                                               |
| Existing password change/recovery browser suite      | 8 groups passed                                                                                                                    |
| Real isolated authentication/security DB regressions | 158 + 48 assertions passed                                                                                                         |
| Real isolated administration DB checks               | 51 assertions passed                                                                                                               |
| PHP unit/security and HTTP checks                    | 220 + 19 passed                                                                                                                    |
| Frontend tests                                       | 13 passed                                                                                                                          |
| TypeScript                                           | Passed                                                                                                                             |
| ESLint                                               | Passed; seven existing component-export warnings                                                                                   |
| Standard production build                            | Passed                                                                                                                             |
| Shared-hosting build                                 | Passed                                                                                                                             |
| Deployment/static artifact checks                    | Passed: public routes/shells, redirects, private path/API exclusions and assets                                                    |
| Portfolio regression                                 | Passed; eight projects, galleries/toggles/dialogs, continuous/reduced animation and PDF checks                                     |
| Existing private files and PDF                       | Four SHA-256 comparisons matched                                                                                                   |

Authentication mutations occurred only in the existing explicitly authorized isolated test database, with private test identities and real backend requests. The owner database was not seeded, reset, migrated or used for destructive tests. The initial visual-size assertion measured the deliberate entrance scale before it settled; the assertion now waits for the real animation to settle before checking its final dimensions. No security control or application behavior was weakened to pass QA.

Repeat tests with the separate loopback test frontend on 3002 and its existing private Phase 2 test configuration; keep the owner frontend on 3001. Run `node scripts/test-phase23-branding.mjs` for the new suite and `node scripts/capture-phase23-preview.mjs` for final public captures. Before captures require the pre-change implementation; do not overwrite the saved originals with post-change frames. The fixture factor helper is restricted to the isolated test configuration and uses the maintained authenticator implementation; never use owner identities for these scripts.

Other executed commands include `npm run test:backend`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run build:shared-hosting`, `npm run package:deployment`, `npm run test:shared-hosting`, `npm run test:portfolio`, and the existing isolated foundation/administration/browser suites. No production migration, PDF generation or deployment command was run.

## Preservation and review limitations

Authentication, six-role authority, mandatory two-factor authentication, Remember Me, trusted devices, recovery, CSRF, session-aware navigation, account menus and backend authorization were not rewritten. Existing owner passwords, keys, authenticators, trust and sessions were not reset or intentionally revoked. Existing SMTP settings were untouched. The existing mail worker was found stopped during the final service check and was restored with its unchanged private configuration selectors; only local process metadata was refreshed. Phase 2.3 does not claim new SMTP-delivery verification.

The supplied logos are used with their original transparency and edge artwork. The print publication deliberately retains its established branding/PDF. Screenshots and automated accessibility checks do not replace independent assistive-technology or broader cross-browser review. The application loader cannot customize an external infrastructure challenge. All commercial product, purchase, subscription, onboarding and investigation work remains outside this phase.

The checkpoint is ready for manual visual approval. No commit/push/deployment or Phase 3 development has started.
