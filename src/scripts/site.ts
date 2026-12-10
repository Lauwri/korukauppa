import { readCart, addToCart, inCart, basePath } from './cart';

// ----- Ostoskorin laskuri -----
function updateCount() {
  const n = readCart().length;
  document.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((el) => {
    el.textContent = String(n);
    el.hidden = n === 0;
  });
}

// ----- "Lisää ostoskoriin" -painikkeet -----
function syncButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-add-to-cart]').forEach((btn) => {
    const added = inCart(btn.dataset.id ?? '');
    btn.dataset.state = added ? 'added' : 'idle';
    const label = btn.querySelector<HTMLElement>('[data-label]') ?? btn;
    label.textContent = added ? (btn.dataset.labelAdded ?? 'Ostoskorissa') : (btn.dataset.labelIdle ?? 'Lisää ostoskoriin');
  });
}

let toastTimer: number | undefined;
function toast(text: string) {
  const el = document.querySelector<HTMLElement>('[data-toast]');
  const textEl = document.querySelector<HTMLElement>('[data-toast-text]');
  if (!el || !textEl) return;
  textEl.textContent = text;
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 4500);
}

document.addEventListener('click', (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-add-to-cart]');
  if (!btn) return;
  const id = btn.dataset.id ?? '';
  if (inCart(id)) {
    window.location.href = `${basePath()}/ostoskori/`;
    return;
  }
  addToCart({
    id,
    title: btn.dataset.title ?? '',
    price: Number(btn.dataset.price ?? 0),
    image: btn.dataset.image ?? '',
    url: btn.dataset.url ?? '',
  });
  toast('Lisätty ostoskoriin');
});

document.addEventListener('cart:change', () => {
  updateCount();
  syncButtons();
});
window.addEventListener('storage', () => {
  updateCount();
  syncButtons();
});
window.addEventListener('pageshow', () => {
  updateCount();
  syncButtons();
});
updateCount();
syncButtons();

// ----- Mobiilivalikko -----
const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const header = document.querySelector<HTMLElement>('[data-header]');
function setMenu(open: boolean) {
  document.documentElement.classList.toggle('menu-open', open);
  toggle?.setAttribute('aria-expanded', String(open));
  if (open && header) {
    document.documentElement.style.setProperty('--header-bottom', `${header.getBoundingClientRect().bottom}px`);
  }
  document.body.style.overflow = open ? 'hidden' : '';
}
toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setMenu(false);
});
window.matchMedia('(min-width: 821px)').addEventListener('change', () => setMenu(false));

// ----- Yläpalkin viiva vierittäessä -----
if (header) {
  const onScroll = () => header.classList.toggle('is-stuck', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

// ----- Sisällön pehmeä esiintulo -----
const revealEls = document.querySelectorAll<HTMLElement>('[data-reveal]');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-in'));
}
