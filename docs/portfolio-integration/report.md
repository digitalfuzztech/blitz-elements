# Portfolio integration

Implemented locally; no commit, push, deployment, DNS change or hosting change was performed. The standalone source and its running server were left untouched.

## Architecture and audit

The destination uses npm, React 19, TypeScript, TanStack Start/Router file routing, Vite, Tailwind 4, Motion, Cloudflare/Nitro and a separate Apache/PHP shared-hosting packaging workflow. Public routes share PublicLayout, Navbar, AnnouncementBar, Footer and existing site chrome. Existing backend, environment files and public homepage were preserved. The initial Git status was clean. Contact information and logo assets changed concurrently during implementation; those changes were preserved.

The source is Next.js 16 with React 19, TypeScript, local Manrope fonts, custom CSS, Intersection Observer, Web Animations and native dialog. Reviewed Phase 3, 3.1 and 3.2 reports and integration guidance. Baseline browser captures cover both applications at desktop/mobile; all eight live source detail pages were opened. Native component adaptation avoids a second application, proxy, iframe or Next dependency.

## Migrated implementation

src/portfolio contains the complete source homepage, reusable project detail composition, ScreenshotGallery, ToolMarks, Brand, MotionExperience, company/services/project/team/technology data and the 16-sheet publication. Next routing, metadata and environment helpers were replaced with TanStack routes and local asset helpers. All original sections, disclaimers and the latest Dreamworld Tour entry remain. Travel Nepal is absent from active data and has no valid detail route.

CSS selectors and custom properties are scoped beneath .portfolio-scope. Keyframes are namespaced. Local Manrope assets are used only on portfolio pages; main typography is preserved. Styles are route head stylesheets, with separate publication CSS. Bright cream hero, orange Growth, navy second section, transparent official artwork, original section compositions and nested entrance/continuous sunburst wrappers are preserved. Main global header/footer are used once. Portfolio appears in desktop/mobile menu configuration and Company footer navigation; nested-route active state uses native router behavior. Existing global scroll progress is retained.

Assets reside under public/portfolio/{brand,fonts,logos,projects,tools,downloads}. Existing main header assets remain unchanged by this migration. No node_modules, source QA recordings or build caches were copied into public. Some historical unused source images remain in the copied projects directory; cleanup was rejected by automatic approval review, and they are not referenced by active content.

## Routes and SEO

/portfolio and /portfolio/projects/{nepal-heaven,easyev-nepal,umanga-nepal,gamepills,aarogya,flybidesh,flash-flights,dreamworld-tour} are native public routes. Unknown slugs invoke TanStack notFound. Print is a separate /portfolio/print route outside PublicLayout, with noindex/nofollow metadata. Project-specific titles, descriptions, Open Graph URLs and production canonicals use the existing pageSeo helper and https://blitzelement.com. public/sitemap.xml enumerates existing public routes plus portfolio; regenerate with npm run generate:sitemap. Existing robots rules are preserved.

## Motion and accessibility

Original lightweight effects are retained, including reveals, marquee pause controls, project previews, workflow, approach and button interactions. Route-dependent observer/listener cleanup is preserved. Continuous artwork runs separately on the image, with entrance on its wrapper, and reduced motion disables it. Browser checks verify changing transforms after 16.5 seconds, infinite animation styling, reduced-motion animation none, all eight screenshot dialogs and Escape dismissal. Native dialog retains browser focus containment/restoration. This is targeted accessibility verification, not a full assistive-technology audit.

## Publication

Download: /portfolio/downloads/Blitz-Elements-Company-Portfolio.pdf. The original approved PDF was restored byte-for-byte after exercising generation. PyMuPDF inspection found 16 pages, selectable text on every page, 11 hyperlinks and zero localhost hyperlinks. npm run generate:portfolio-pdf uses Playwright and /portfolio/print on localhost:8082 by default; PORTFOLIO_URL can override the integrated origin. Generation actually ran successfully with 16 sheets and image/overflow validation. Generated review PDF and sheet captures are under docs/portfolio-integration/pdf. The script overwrites the integrated publication when deliberately run; it never writes to the standalone project.

## Verification and artifacts

- npm run typecheck passed.
- npm test: 11 tests passed.
- npm run build passed for Cloudflare/Nitro.
- npm run build:shared-hosting passed: 49 prerendered public pages.
- npm run test:shared-hosting passed: public routes, platform shells, redirects, 404s, private paths and assets.
- Portfolio-specific ESLint passed after formatting and correcting the named route component.
- Repository-wide lint executed and failed with existing unrelated formatting/style violations; see lint.log. No blanket formatting of unrelated code was performed.
- npm run test:portfolio drives the integrated app with every port 3000 request blocked. checks.json records eight widths (1920,1440,1280,1024,768,430,390,360), no horizontal overflow, no broken loaded images, desktop continuous motion, reduced motion, eight successful detail responses/dialogs/Escape and no page errors.
- Baseline and review1 screenshots plus browser interaction recordings are stored alongside this report. review2 captures provide a second full-page desktop/mobile review and additional motion/main-route/download checks where recorded in review2.json.

## Deployment and maintenance

No additional production runtime is required. Shared-hosting route enumeration includes the nine portfolio pages and a print shell; packaging accepts PDF and XML assets. Generated Apache rules retain real unknown-route 404 behavior. Deploy only after separate approval using the project's existing process; do not upload server/private build directories. Cloudflare uses existing Start routing. No production settings were modified.

Playwright is the only new development dependency. npm install also refreshed compatible lockfile resolutions; review package-lock.json before merging. No animation library or Next dependency was added. Existing npm audit findings were reported by installation and were not force-upgraded.

Limitations: complete manual verification of every existing form/backend integration, all keyboard/screen-reader combinations, mobile download handling on physical devices and external website operation has not been established. Existing contact/social/staffing/attribution/tool verification caveats remain; no operational booking/payment claims were added. Dreamworld /tours remains historically unverified. Source capture/research scripts are not needed at runtime; future screenshot refresh can be performed separately. Some unused source images remain as described above.

## Local preview

Integrated app: http://localhost:8082/
Portfolio: http://localhost:8082/portfolio
Example detail: http://localhost:8082/portfolio/projects/dreamworld-tour
Publication: http://localhost:8082/portfolio/print
PDF: http://localhost:8082/portfolio/downloads/Blitz-Elements-Company-Portfolio.pdf
Read-only source reference remains http://localhost:3000/.

Second review completed: continuous motion passed on desktop and mobile after 16 seconds; homepage, contact, services, solutions and products returned 200; Travel Nepal returned 404; PDF returned 200 with application/pdf. See review2.json.
