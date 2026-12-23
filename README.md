# FeetF1rst customer site

The page a partner's customers design their Maßschuh on, live in 3D. Its own project on its own address, so no login of
the partner app can ever be reached from here.

**Preact + Vite.** The build is a folder of files; nginx sends them. No Node process runs on the server: no RAM and next
to no CPU, the 3D runs in the customer's browser.

| | address | API |
|---|---|---|
| local | http://localhost:3004 | development |
| dev | https://development.meinschuh.feetf1rst.tech | https://development.backend.feetf1rst.tech |
| live | https://meinschuh.feetf1rst.tech | https://backend.feetf1rst.tech |

```bash
npm ci
cp .env.example .env     # read when building
npm run dev              # port 3004
npm run lint && npm run build
```

## Deploy

Build on your computer, never on the server (building is the only thing that needs RAM):

```bash
npm run build
rsync -a dist/assets/ root@SERVER:/var/www/customer/assets/   # new files first, open pages keep their old ones
rsync -a dist/ root@SERVER:/var/www/customer/
```

First time only: `deploy/nginx.conf`. For live set both variables of `.env` to the live addresses before building.

## How a customer gets in

There is no login. The partner app makes a link (`backend/module/v3/customer_access`): `https://<site>/?zugang=<token>`.
`src/lib/zugang.ts` takes it once and keeps a customer login (role `CUSTOMER`) for 7 days; the token leaves the address.

- personal link (copied, mail, WhatsApp): one browser only
- QR code / website link: every browser gets its own access
- preview link of the partner: usable for 10 minutes, runs two hours, not counted as a customer

The backend lets `CUSTOMER` into a few routes only; all of them are in `src/lib/api.ts`. A new request needs `"CUSTOMER"`
in the route's `verifyUser(...)`, and its answer must not hold anything a customer should not see.

## Good to know

- Code imports from `react`; the build puts Preact there (`@preact/preset-vite`).
- `src/lib/shoe3d/`: the 3D engine, a copy of `partner/lib/shoe3d` (also in admin). When it changes there, copy it again.
- `vite.config.ts` holds the CSP. A new outside address (script, API) has to be added there.
- Catalogue photos are made small by the partner app (`VITE_IMAGE_SERVER`); if it is away, the originals are loaded.
