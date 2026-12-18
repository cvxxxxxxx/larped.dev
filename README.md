# larped

React profile studio at `/dashboard` with public bios at `/<handle>`. The original owner profile stays at `/cvx/`.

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

## Studio and sign-in

The public Google web client ID lives in `wrangler.json`. Authorize `https://larped.xyz` as a JavaScript origin in Google Auth Platform and make the app available to its intended audience. The popup flow needs no client secret. For local Google sign-in use a development web client authorized for your localhost origin and set `GOOGLE_CLIENT_ID` in `.dev.vars`.

The Worker verifies Google's ID token, consumes a single-use login nonce and issues a revocable seven-day session. Ownership uses the Google subject. The verified owner email matches a server-side digest and claims the reserved cvx profile. Admins can hide or restore a profile from Studio.

The editor accepts direct HTTPS media and social links. External audio needs CORS support for live spectrum analysis. The player falls back to ordinary audio playback when the host blocks CORS. Lyrics accept plain text or one LRC timestamp per line. Media referenced by URL stays on its original host.

Separate Cloudflare rate-limit bindings protect API traffic and writes. The counter ignores recognized bots, Cloudflare's Tor signal and any ASN listed in the optional comma-separated Worker variable `EXCLUDED_VIEW_ASNS`. It counts eligible networks once per profile and UTC day. Cloudflare's managed edge DDoS protection applies to traffic routed through the service. Proxy classification is partial.

Run `npm test` on Node 22.22+ for the Worker authentication, ownership and counter regressions.
