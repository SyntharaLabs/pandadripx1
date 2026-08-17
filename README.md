# Panda Drip X1P

Private source backup of the production site at **https://pandadripx1.vercel.app**.

## Production snapshot

- Production deployment: `dpl_CtGAiMgJCCH6Z3DXaSU1JBsntiwE`
- Dashboard: `/drip/`
- Network: X1 Mainnet
- Asset: canonical Token-2022 X1P
- Snapshot date: 2026-08-17

## Repository layout

- `index.html`, `styles.css`, `script.js` — public landing page
- `drip/` — production Panda Drip dashboard artifact
- `api/x1p-market.js` — read-only market endpoint
- `vercel.json` — production headers and CSP
- `*.test.js` — regression gates
- `RELEASE-MANIFEST.json` — source inventory and SHA-256 identity

## Verify

```bash
node --test panda-drip-content.test.js
node --test ecosystem-links.test.js
```

The dashboard artifact in `drip/` was built from the reviewed X1P Mainnet candidate and is deployable as part of this Vercel project root.

## Safety

No private keys, wallet secrets, `.env` files, `.vercel` project metadata, generated provider output, or local credentials are stored in this repository.
