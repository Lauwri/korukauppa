// Parallaksi: taustan talvimaisema liukuu hitaasti ylöspäin, kun sivua vieritetään.
// Kuva on 12 % ikkunaa korkeampi, ja se kulkee tuon matkan sivun alusta loppuun.
// Vain transform muuttuu, joten liike pysyy kevyenä myös puhelimessa.

const image = document.querySelector<HTMLElement>('[data-backdrop]');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

if (image) {
  let active = false;
  let queued = false;

  const draw = () => {
    queued = false;
    if (!active) return;
    const range = document.documentElement.scrollHeight - window.innerHeight;
    const p = range > 0 ? Math.min(1, Math.max(0, window.scrollY / range)) : 0;
    const extra = image.offsetHeight - (image.parentElement?.parentElement?.clientHeight ?? window.innerHeight);
    image.style.transform = `translate3d(0, ${(-p * Math.max(0, extra)).toFixed(1)}px, 0)`;
  };

  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  const start = () => {
    active = !calm.matches;
    document.documentElement.classList.toggle('parallax', active);
    if (active) draw();
    else image.style.transform = '';
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('load', request);
  calm.addEventListener('change', start);
  start();
}
