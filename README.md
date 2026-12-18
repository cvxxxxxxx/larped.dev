# larped

React + TypeScript frontend and Cloudflare Worker for `larped.xyz/cvx`.

## Production deployment (existing Worker)

The repository targets the **existing `larped-dev` Cloudflare Worker** and preserves the existing `larped.xyz` custom domain. Do not remove the Worker or edit DNS. A Cloudflare account administrator must connect this repository to the Worker through **Workers & Pages → larped-dev → Settings → Builds → Connect**.

Production branch: `main`. Root directory: `/`. Build command: `npm run build`. Deploy command: `npm run deploy`. Use Node 22 or newer and an API token limited to the intended Cloudflare account with Worker deployment and D1 edit access. The deploy script creates/reuses `larped-profile-views`, applies migrations, imports the prior genuine count once if it can be reached, sets a secret signing key only when missing, and deploys to the existing custom domain. Do not put a Cloudflare token or runtime signing key in this public repository.

## Local development

```sh
npm ci
npm run build
npx wrangler d1 migrations apply DB --local
npx wrangler dev
```

For realistic visit recording locally, place `VIEW_SIGNING_KEY` in untracked `.dev.vars`; deployed visits are protected by a runtime secret, network/day deduplication and a short-lived signed ticket. The owner has a separate 200-view starting bonus. Media assets are copied into the built Worker static asset directory. When an original asset is missing from the checkout, the build restores it from the previously published profile and checks its SHA-256 hash before using it.
