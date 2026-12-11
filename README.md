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

The 25 products and their 33 photos were imported from tori.fi. The one-off import tools (`scripts/import-tori-photos.mjs`, `scripts/tori-photos.json` and `.github/workflows/import-photos.yml`) are no longer needed and can be deleted.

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

## Background artwork, cut-out photos and silver sprigs

The artwork is in `src/assets/art/originals/`: two silver winter scenes (`maisema-vaaka.png` for wide screens, `maisema-pysty.png` for phones and upright screens) and two silver frames (`kehys-nelio.png`, `kehys-pysty.png`). To change a picture, replace the file under the same name.

`src/components/Backdrop.astro` shows the scene as the page background, fixed to the window, in AVIF and WebP. Content sits on a translucent veil of the page colour so text stays readable. Its strength is `--veil` in `src/styles/global.css`. Just before the footer there is a clearing where the scene shows in full.

Parallax: `scripts/make-layers.py` cuts each scene into four layers in `src/assets/art/layers/` (background with distant hills, stars, spruces with the reindeer, foreground leaves). The layers are cut straight from the original pictures and the gaps behind the moved parts are filled with the surrounding colour, so at rest they look the same as the original. `src/scripts/scenery.ts` moves the layers while the page scrolls. The scene is shown once and never repeats: scrolling slowly travels into it. The distant hills grow a little, the spruces and the reindeer more, and the foreground leaves most until they slide past the edges, and each layer also rises at its own rate. At the bottom of the page the reindeer is seen close up in the open clearing above the footer. The amounts per layer are at the top of `src/components/Backdrop.astro`. The stars twinkle and the leaves sway slightly. To check it on a phone, add `?parallaksi` to the address: a line at the bottom of the screen then says whether the layers are moving, or that the device has reduced motion turned on. The silver sprigs around pictures drift a little behind the content as well. With reduced motion turned on in the visitor's device, the original picture is shown and nothing moves. If a scene picture is replaced, run `python3 scripts/make-layers.py --debug` and update the layer rules at the top of that script (needs `pip install pillow numpy scipy scikit-image`).

`scripts/make-art.py` cuts the two frames into separate corner, edge and star pieces in `src/assets/art/pieces/`. Run it again if the frame pictures change: `pip install pillow numpy && python3 scripts/make-art.py`.

Product photos are shown as cut-outs: the earrings without the photo's own background, on a soft-edged panel (`.soft` in `global.css`) that fades into the scene. The script also fades whatever runs past the left or right edge of a photo, which in practice is the stick the earrings hang on. `scripts/make-cutouts.py` removes the background of every photo used by a product and saves a transparent copy in `src/assets/cutouts/` under the same name. The original photo is never changed. It is still what opens in the zoom view, and it is shown as it is whenever a cut-out does not exist yet.

The workflow "Irrota korukuvien taustat" (`.github/workflows/cutouts.yml`) runs that script whenever a photo or a product is saved, commits the new cut-outs and publishes the site again. A new photo therefore appears as it was taken first and switches to the cut-out a few minutes later. You can also start it by hand from the Actions tab. To run it on your own machine: `pip install "rembg[cpu]==2.0.91" pillow numpy && python3 scripts/make-cutouts.py`.

`src/components/Sprig.astro` places a frame piece on a corner or edge of each picture, behind the cut-out earrings. The place and the piece are picked from the product's id, so they vary from picture to picture but stay the same between builds. Pass `place="tl"` (or `tr`, `bl`, `br`, `left`, `right`) to choose the place yourself.

