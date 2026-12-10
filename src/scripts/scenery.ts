// Parallaksi: taustan talvimaisema liikkuu hitaammin kuin sivun sisältö, ja sen kerrokset
// (tähdet, kaukaiset vaarat, kuuset ja poro, etualan lehdet) kukin omaa vauhtiaan.
// Lisäksi kuvien ja osioiden hopeiset lehtikoristeet leijuvat hieman sisällön perässä.
// Vain transform ja translate muuttuvat, joten liike pysyy kevyenä myös puhelimessa.

const box = document.querySelector<HTMLElement>('[data-backdrop]');
let layers = Array.from(document.querySelectorAll<HTMLElement>('[data-layer]'));
const stock = document.querySelector<HTMLTemplateElement>('template[data-layers]');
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
    // Alussa kuva on jo hieman ylhäällä, jotta poro mahtuu näkyviin kokonaan.
    const lift = extra * 0.3;
    const room = extra - lift;
    // Matka jakautuu kolmeen osaan: sivun alussa maisema liikkuu selvästi,
    // keskellä hitaasti ja lopun aukiolla taas selvästi.
    const top = Math.min(y * 0.5, room * 0.5);
    const left = Math.max(0, range - y);
    const end = room * 0.38 * (1 - Math.min(1, left / (view * 1.6)));
    const middle = room * 0.12 * p;
    const travel = top + end + middle;
    for (const layer of layers) {
      // Etuala kulkee koko matkan, taaemmat kerrokset vain osan: siitä syntyy syvyys.
      const speed = Number(layer.dataset.layer) || 1;
      layer.style.transform = `translate3d(0, ${(-lift - travel * speed).toFixed(1)}px, 0)`;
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

  // Kerrokset otetaan käyttöön vasta, kun liike on sallittu. Yhtenäinen kuva näkyy siihen asti,
  // ja vaihto tehdään kerralla kun kaikki kerrokset on ladattu, jottei mikään ilmesty erikseen.
  let layering = false;
  const addLayers = () => {
    if (layering || !stock) return;
    layering = true;
    box.append(stock.content.cloneNode(true));
    const added = Array.from(box.querySelectorAll<HTMLImageElement>('.layer img'));
    const ready = (img: HTMLImageElement) =>
      img.complete && img.naturalWidth > 0
        ? img.decode().catch(() => undefined)
        : new Promise<void>((resolve, reject) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => reject(new Error('layer')), { once: true });
          });
    Promise.all(added.map(ready))
      .then(() => {
        layers = added;
        document.documentElement.classList.add('layered');
        request();
      })
      .catch(() => {
        // Jos jokin kerros ei lataudu, pysytään yhtenäisessä kuvassa.
        box.querySelectorAll('.layer').forEach((el) => el.remove());
      });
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
      if (layering && layers.length > 1) document.documentElement.classList.add('layered');
      if (watcher) drifters.forEach((el) => watcher.observe(el));
      else drifters.forEach((el) => near.add(el));
      addLayers();
      draw();
    } else {
      watcher?.disconnect();
      near.clear();
      box.querySelectorAll<HTMLElement>('[data-layer]').forEach((layer) => (layer.style.transform = ''));
      // Liike pois: palataan yhtenäiseen, paikallaan pysyvään kuvaan.
      document.documentElement.classList.remove('layered');
      drifters.forEach((el) => (el.style.translate = ''));
    }
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('load', request);
  calm.addEventListener('change', start);
  start();
}
