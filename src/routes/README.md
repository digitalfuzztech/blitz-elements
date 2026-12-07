# Routes

TanStack Start uses **file-based routing**. Every `.tsx` file in this directory
defines a route. Do **not** create `src/pages/`, `src/routes/_app/index.tsx`, or
`app/layout.tsx` — those are Next.js / Remix conventions. The only root layout
is `src/routes/__root.tsx`.

## Conventions

| File                     | URL                                                     |
| ------------------------ | ------------------------------------------------------- |
| `index.tsx`              | `/`                                                     |
| `about.tsx`              | `/about`                                                |
| `users/index.tsx`        | `/users`                                                |
| `users/$id.tsx`          | `/users/:id` (dynamic — bare `$`, no curly braces)      |
| `posts/{-$category}.tsx` | `/posts/:category?` (optional segment)                  |
| `files/$.tsx`            | `/files/*` (splat — read via `_splat` param, never `*`) |
| `_layout.tsx`            | layout route (renders children via `<Outlet />`)        |
| `__root.tsx`             | app shell — wraps every page; preserve `<Outlet />`     |

`routeTree.gen.ts` is auto-generated. Don't edit it by hand.

## Multi-product platform areas

`_public.*` preserves the existing marketing URLs under a pathless public layout.
`_auth.*` provides central Blitz Elements account-access pages. `/portal` is My
Products. `app.tsx` is a shared Outlet parent. `app.task-manager.setup.tsx` owns
Task Manager onboarding, while `app.task-manager._business.*` uses its product shell.
`app.whatsapp-ai-chatbot.tsx` is a separate product foundation. Legacy `/app/...`
bookmarks redirect to canonical destinations. `admin.tsx` has a separate staff
policy. See `docs/platform-architecture.md` and `src/lib/route-access.ts` for the
identity/entitlement/product-membership contract. Services remain unconfigured.
