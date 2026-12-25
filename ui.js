// Reading progress, and a clean edge so content never slides past the floating bars.
(() => {
  const header = document.querySelector('.top');
  if (!header) return;
  const make = (cls) => { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); return el; };
  make('mask'); make('mask mask-b');
  const bar = make('progress');
  const measure = () => {
    document.documentElement.style.setProperty('--mask', `${Math.round(header.offsetHeight + (innerWidth <= 640 ? 14 : 24))}px`);
    const tabs = document.querySelector('.tabbar');
    document.documentElement.style.setProperty('--mask-b', tabs && tabs.offsetHeight ? `${Math.round(tabs.offsetHeight + 16)}px` : '0px');
    update();
  };
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0})`;
  };
  document.querySelectorAll('.cta-call').forEach((el) => el.addEventListener('pointermove', (e) => {
    const b = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - b.left}px`);
    el.style.setProperty('--my', `${e.clientY - b.top}px`);
  }));
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  new ResizeObserver(measure).observe(document.body);
  measure();
})();
