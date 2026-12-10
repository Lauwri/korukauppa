# Kivenkajo

A small web shop for handmade jewellery. The site is static, hosted on GitHub Pages, and every text, price and photo can be edited in a browser without touching code.

- **Site:** https://lauwri.github.io/korukauppa/
- **Editor's guide in Finnish:** [OHJE.md](OHJE.md)

## How it works

| Part | What it does |
| --- | --- |
| [Astro](https://astro.build) | Builds the pages from the content files and shrinks photos automatically. |
| `src/content/` and `src/data/` | The content: one Markdown file per product, gemstone, blog post and text page, plus two JSON files for shop settings and landing page texts. |
| [Pages CMS](https://pagescms.org) | A free, hosted editing screen for those files. Configured in `.pages.yml`. |
| GitHub Actions | Rebuilds and publishes the site about two minutes after every change (`.github/workflows/deploy.yml`). |

## One-time setup

### 1. Switch on GitHub Pages

Repository **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then open **Actions → Julkaise sivusto → Run workflow** (or push any change).

### 2. Import the product photos

The 25 products were imported from tori.fi with their texts and prices. The 33 photos are listed in `scripts/tori-photos.json` and still need to be downloaded once. Either:

- open **Actions → Hae korukuvat torista → Run workflow**, which downloads them, commits them and republishes the site, or
- run `npm install && npm run import:photos` on your own computer and commit the new files.

Until then every product shows a coloured gemstone placeholder. Afterwards `scripts/import-tori-photos.mjs`, `scripts/tori-photos.json` and `.github/workflows/import-photos.yml` can be deleted.

### 3. Set up editing (Pages CMS)

1. Go to https://app.pagescms.org and sign in with GitHub.
2. Install the Pages CMS GitHub App on this repository when asked.
3. Open the repository in Pages CMS. The menu shows **Korut**, **Kivet ja helmet**, **Blogi**, **Sivut** and **Kaupan asetukset**.
4. Under **Collaborators**, invite your mother's email address. She gets a sign-in link by email and does not need a GitHub account.

### 4. Switch on ordering

The cart collects an order and sends it by email. Nothing is charged on the site. Until an address is configured the cart says the shop opens soon.

1. Create a free access key at https://web3forms.com using the email address that should receive the orders.
2. In Pages CMS open **Kaupan asetukset → Tilaukset** and paste the key into **Tilauslomakkeen avain**.
3. Fill in **Sähköpostiosoite** if the address should be shown in the footer. With only the email address and no key, the cart opens the customer's own email program instead.
4. Check the delivery methods and prices in the same place. The current ones (3 € letter, free pickup) are placeholders.

### 5. Optional: instant card and MobilePay payment

Each product has a **Maksulinkki** field. Paste a [Stripe Payment Link](https://stripe.com/payments/payment-links) there and the product page shows an **Osta heti** button next to the cart button. For one-of-a-kind pieces, limit the link to one payment in Stripe, turn on address collection and add a shipping rate. Mark the product **Myyty** in Pages CMS after a sale.

### 6. Optional: own domain

Add the domain under **Settings → Pages → Custom domain**. The build picks up the new address by itself.

## Before telling the world

These were written as sensible defaults and should be read by the shop owner first:

- Shop name **Kivenkajo** (change it in **Kaupan asetukset**; `public/og.png`, the picture shown when the site is shared, has the name drawn into it and needs replacing if the name changes).
- **Tarina** page, the three blog posts and the gemstone descriptions.
- **Toimitus ja palautus** and **Tietosuoja** pages. They are templates, not legal advice.
- Delivery methods, prices and the payment instructions.

## Working on the code

```sh
npm install
npm run dev      # http://localhost:4321/korukauppa/
npm run build    # builds into dist/
```

Requires Node 22.23.4 or newer.

- Colours, fonts and spacing: the variables at the top of `src/styles/global.css`.
- Header, footer, product card: `src/components/`.
- Pages: `src/pages/`. Landing page texts live in `src/data/home.json`.
- Content fields are defined twice and must match: `src/content.config.ts` (the site) and `.pages.yml` (the editor).
- Photos uploaded in the editor go to `src/assets/uploads/` and are referenced as `/uploads/name.jpg`.
