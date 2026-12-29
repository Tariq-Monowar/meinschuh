# FeetF1rst customer site

The page a shop's customers design their Maßschuh on, live in 3D: pick a shoe, choose leather and colours part by part,
see it turn at once, get help from an assistant.

Code: https://github.com/Tariq-Monowar/meinschuh · Site (development): https://meinschuh.feetf1rst.tech

## Where it belongs

| project | who works with it | built with |
|---|---|---|
| **customer** (this one) | the shop's customers | Preact + Vite, files only |
| partner | the shops: customer records, orders, catalogue | Next.js |
| admin | FeetF1rst: 3D models, designs, overview of customer visits | Next.js |
| backend | the API of all three | Express |

It is a project of its own because it has other users than the partner app: customers get their own address, their own
access that ends by itself, and an app that holds nothing but the shoe. It can also be released without touching the
app the shops work in.

## Why Preact and Vite

**What the page needs:** nearly everything on it happens in the browser. The 3D shoe is drawn by the customer's graphics
chip, and there is nothing for a search engine to read (it is opened with a link of the shop and is `noindex`). So a
server that builds pages (Next.js) would do no useful work here, but would need memory and a process that must keep
running. The goal was a site that runs well on the smallest server: 1 CPU core, 1 GB RAM.

**Preact instead of React.** Same components, hooks and JSX, much less to download:

| gzip | |
|---|---|
| React 19 + React DOM | 60 KB |
| Preact 11 + its React layer (`preact/compat`) | 10 KB |

The page came from the partner app, which is React. With Preact its components, and libraries such as `motion` and
`lucide-react`, run as they are: the code still imports from `react`, and the build puts Preact there
(`@preact/preset-vite`). Whoever knows React can work here, and going back to React would be a change of the build, not
of the code.

**Vite instead of Next.js.** `npm run build` makes a folder of files, and that folder is the whole site:

- nginx sends the files, already packed (`.gz` is made by the build). No Node process runs on the server.
- The parts are loaded when they are needed: the start page is about 97 KB (gzip, without fonts and photos), the 3D
  engine (177 KB) comes only when a shoe is shown in 3D.
- File names change with their content, so a browser keeps them for a year and still gets every new version at once.
- The build writes the page's Content Security Policy: it runs only its own scripts and talks only to the API and to the
  storage of the pictures and 3D files.

| | address | API |
|---|---|---|
| local | http://localhost:3004 | development |
| dev | https://meinschuh.feetf1rst.tech | https://development.backend.feetf1rst.tech |
| live | not set up yet | https://backend.feetf1rst.tech |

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

Every partner has an address of their own, open for everybody: `https://<site>/theo`. The backend makes it once from the
business name (else the name, else `fachgeschaeft-<city>`), it is unique and stays the same (`customer_page_address`).
`src/lib/router.tsx` puts it in front of every page; `/theo/<shoe>/gestalten` is a page inside it.

There is no login. The partner app makes a link (`backend/module/v3/customer_access`): `https://<site>/theo?zugang=<token>`.
`src/lib/zugang.ts` takes it once and keeps a customer login (role `CUSTOMER`) for 7 days; the token leaves the address.

- personal link (copied, mail, WhatsApp): one browser only
- the partner's address, QR code, website: every browser gets its own access (older QR codes with a token still work)
- preview link of the partner: usable for 10 minutes, runs two hours, not counted as a customer

The backend lets `CUSTOMER` into a few routes only; all of them are in `src/lib/api.ts`. A new request needs `"CUSTOMER"`
in the route's `verifyUser(...)`, and its answer must not hold anything a customer should not see.

## Good to know

- `src/lib/shoe3d/`: the 3D engine, a copy of `partner/lib/shoe3d` (also in admin). When it changes there, copy it again.
- `vite.config.ts` holds the CSP. A new outside address (script, API) has to be added there.
- Catalogue photos are made small by the partner app (`VITE_IMAGE_SERVER`); if it is away, the originals are loaded.
