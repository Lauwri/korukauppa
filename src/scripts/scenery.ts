// Parallaksi: taustan talvimaisema liikkuu hitaammin kuin sivun sisältö, ja sen kerrokset
// (tähdet, kaukaiset vaarat, kuuset ja poro, etualan lehdet) kukin omaa vauhtiaan.
// Lisäksi kuvien ja osioiden hopeiset lehtikoristeet leijuvat hieman sisällön perässä.
// Vain transform ja translate muuttuvat, joten liike pysyy kevyenä myös puhelimessa.

const box = document.querySelector<HTMLElement>('[data-backdrop]');
const layers = Array.from(document.querySelectorAll<HTMLElement>('[data-layer]'));
const drifters = Array.from(document.querySelectorAll<HTMLElement>('[data-drift]'));
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

if (box && layers.length) {
  let active = false;
  let queued = false;
  const near = new Set<HTMLElement>();

  // Vain näkyvillä olevia koristeita liikutetaan.
  const watcher =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const el = entry.target as HTMLElement;
              if (entry.isIntersecting) near.add(el);
              else near.delete(el);
            }
            request();
          },
          { rootMargin: '25% 0px' },
        )
      : null;

  const draw = () => {
    queued = false;
    if (!active) return;
    const view = window.innerHeight;
    const y = Math.max(0, window.scrollY);
    const range = document.documentElement.scrollHeight - view;
    const p = range > 0 ? Math.min(1, y / range) : 0;
    // Kerrokset ovat ikkunaa korkeampia: tämän verran niillä on varaa liikkua.
    const extra = Math.max(0, layers[0].offsetHeight - box.clientHeight);
    // Matka jakautuu kolmeen osaan: sivun alussa maisema liikkuu selvästi,
    // keskellä hitaasti ja lopun aukiolla taas selvästi.
    const top = Math.min(y * 0.34, extra * 0.45);
    const left = Math.max(0, range - y);
    const end = extra * 0.4 * (1 - Math.min(1, left / (view * 1.6)));
    const middle = extra * 0.15 * p;
    const travel = top + end + middle;
    for (const layer of layers) {
      const speed = Number(layer.dataset.layer) || 1;
      layer.style.transform = `translate3d(0, ${(-travel * speed).toFixed(1)}px, 0)`;
    }
    for (const el of near) {
      const frame = el.parentElement;
      if (!frame) continue;
      const rect = frame.getBoundingClientRect();
      const fromCentre = rect.top + rect.height / 2 - view / 2;
      const rate = Number(el.dataset.drift) || 0.06;
      const up = Number(el.dataset.driftUp) || 26;
      const down = Number(el.dataset.driftDown) || 26;
      const shift = Math.min(down, Math.max(-up, -fromCentre * rate));
      el.style.translate = `0 ${shift.toFixed(1)}px`;
    }
  };

  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  const start = () => {
    active = !calm.matches;
    document.documentElement.classList.toggle('parallax', active);
    if (active) {
      if (watcher) drifters.forEach((el) => watcher.observe(el));
      else drifters.forEach((el) => near.add(el));
      draw();
    } else {
      watcher?.disconnect();
      near.clear();
      layers.forEach((layer) => (layer.style.transform = ''));
      drifters.forEach((el) => (el.style.translate = ''));
    }
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('load', request);
  calm.addEventListener('change', start);
  start();
}
