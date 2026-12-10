// Parallaksi: sivu kulkee hopeisia kuusia pitkin latvasta juurelle.
// Kuuset liikkuvat hitaammin kuin sisältö, tähdet vielä hitaammin, ja poro nousee esiin vasta matkan lopussa.
// Vain transform muuttuu, joten liike pysyy kevyenä myös puhelimessa.

const scenery = document.querySelector<HTMLElement>('[data-scenery]');
const clearing = document.querySelector<HTMLElement>('[data-clearing]');
const tree = document.querySelector<HTMLElement>('[data-scenery-tree]');
const deer = document.querySelector<HTMLElement>('[data-scenery-deer]');
const stars = document.querySelector<HTMLElement>('[data-scenery-stars]');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

if (scenery && clearing && tree && deer) {
  let active = false;
  let queued = false;
  let travel = 0;

  const measure = () => {
    const view = scenery.clientHeight;
    // Lopussa puu on paikallaan (tyvi aukiolla). Alussa latvan pitää näkyä ikkunan yläosassa.
    const topAtEnd = tree.offsetTop;
    travel = Math.max(0, view * 0.05 - topAtEnd);
  };

  const draw = () => {
    queued = false;
    if (!active) return;
    // Matka on kuljettu, kun aukion alareuna (alapalkin yläreuna) on ikkunan alareunassa.
    const range = clearing.offsetTop + clearing.offsetHeight - window.innerHeight;
    const p = range > 0 ? Math.min(1, Math.max(0, window.scrollY / range)) : 1;
    // Lyhyillä sivuilla puu ei saa liikkua sisältöä nopeammin.
    const distance = Math.min(travel, Math.max(0, range) * 0.85);
    const rest = 1 - p;
    tree.style.transform = `translate3d(0, ${(rest * distance).toFixed(1)}px, 0)`;
    deer.style.transform = `translate3d(0, ${(rest * distance * 2.4).toFixed(1)}px, 0)`;
    if (stars) stars.style.transform = `translate3d(0, ${(rest * distance * 0.5).toFixed(1)}px, 0)`;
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
      measure();
      draw();
    } else {
      tree.style.transform = '';
      deer.style.transform = '';
      if (stars) stars.style.transform = '';
    }
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', () => {
    if (!active) return;
    measure();
    request();
  });
  window.addEventListener('load', () => {
    if (!active) return;
    measure();
    request();
  });
  calm.addEventListener('change', start);
  start();
}
