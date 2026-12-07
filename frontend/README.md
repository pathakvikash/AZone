This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## MCP and Orrery

AZone is an [Orrery](https://dev-chat-beta.vercel.app) app: chat agents can search its products. Served by this Next.js app (the one deployed to Vercel):

- `GET /.well-known/orrery-app.json`: the manifest (public, no secret).
- `POST /mcp`: read-only MCP endpoint with tools `search_products` (query, category, min_price, max_price, limit up to 25) and `get_product` (id). Public product data only; every input is validated and capped.
- Auth is `orrery-jwks`: Orrery signs each call (ES256) and the app verifies it against `https://dev-chat-beta.vercel.app/.well-known/jwks.json`. There is no secret to store or copy. Optional env: `ORRERY_URL` (if Orrery moves to a custom domain), `PUBLIC_BASE_URL` (default `https://a-zone.vercel.app`).
- Code: `src/orrery/` (copy of the `orrery-app-kit` modules; the Express helper is removed and `.js` import suffixes dropped for webpack), tools in `src/orrery/azone.ts`. Data comes from `getProducts` (the backend API when `NEXT_PUBLIC_API_BASE_URL` is set, else `productsdb.json`).
- Tests: `npm test`.

**Register it in Orrery** (owner, no secret needed): open <https://dev-chat-beta.vercel.app/settings/apps?add=https%3A%2F%2Fa-zone.vercel.app>, wait for "Check app" to list the two tools, then click "Approve and add". Or paste `https://a-zone.vercel.app` into the add-app box on that page.
