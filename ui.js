// Reading progress, and a clean edge so content never slides past the floating bars.
(() => {
  const header = document.querySelector('.top');
  if (!header) return;
  const make = (cls) => { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); return el; };
  const bar = make('progress');
  const lite = matchMedia('(max-width: 900px), (pointer: coarse)');
  if (lite.matches) { make('mask'); make('mask mask-b'); }
  const measure = () => {
    document.documentElement.style.setProperty('--mask', `${Math.round(header.offsetHeight + (innerWidth <= 640 ? 14 : 24))}px`);
    const tabs = document.querySelector('.tabbar');
    document.documentElement.style.setProperty('--mask-b', tabs && tabs.offsetHeight ? `${Math.round(tabs.offsetHeight + 16)}px` : '0px');
    update();
  };
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0})`;
    // clip content at the floating bars, so the background stays visible around them
    if (lite.matches) return; // phones use two plain strips instead, which scroll smoothly
    const css = getComputedStyle(document.documentElement);
    const top = parseFloat(css.getPropertyValue('--mask')) || 0;
    const bottom = parseFloat(css.getPropertyValue('--mask-b')) || 0;
    document.querySelectorAll('main, .foot, body > footer').forEach((el) => {
      const box = el.getBoundingClientRect();
      const t = Math.max(0, top - box.top);
      const b = Math.max(0, box.bottom - (innerHeight - bottom));
      el.style.clipPath = t || b ? `inset(${t}px 0 ${b}px 0)` : '';
    });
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

// header: outline draws from top centre down both sides; replays on hover
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.cta-book').forEach((btn) => {
    const svg = btn.querySelector('.trace');
    const [right, left] = svg.querySelectorAll('path');
    let held = false;
    const shape = () => {
      const w = btn.offsetWidth, h = btn.offsetHeight, r = 11, m = w / 2;
      if (!w) return;
      right.setAttribute('d', `M${m} 1H${w - 1 - r}A${r} ${r} 0 0 1 ${w - 1} ${1 + r}V${h - 1 - r}A${r} ${r} 0 0 1 ${w - 1 - r} ${h - 1}H${m}`);
      left.setAttribute('d', `M${m} 1H${1 + r}A${r} ${r} 0 0 0 1 ${1 + r}V${h - 1 - r}A${r} ${r} 0 0 0 ${1 + r} ${h - 1}H${m}`);
    };
    const fade = () => svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: 'forwards' });
    const draw = () => {
      shape();
      svg.getAnimations().forEach((a) => a.cancel());
      return [right, left].map((p) => {
        p.getAnimations().forEach((a) => a.cancel());
        return p.animate([{ strokeDashoffset: 101 }, { strokeDashoffset: 0 }], { duration: still ? 1 : 900, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
      })[0];
    };
    const enter = () => { held = true; draw(); };
    const leave = () => { held = false; fade(); };
    btn.addEventListener('pointerenter', enter);
    btn.addEventListener('focus', enter);
    btn.addEventListener('pointerleave', leave);
    btn.addEventListener('blur', leave);
    addEventListener('resize', shape);
    setTimeout(() => draw().finished.then(() => setTimeout(() => { if (!held) fade(); }, 700)).catch(() => {}), 600);
  });
})();

// cards rise into place as you reach them
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const cards = [...document.querySelectorAll('main > section, .foot, main article, .run li, .how li')]
    .filter((el) => el.getBoundingClientRect().top > innerHeight * .92);
  const seen = new IntersectionObserver((entries) => {
    let n = 0;
    entries.forEach((e) => {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      seen.unobserve(e.target);
      e.target.style.transitionDelay = `${Math.min(n++, 4) * 90}ms`;
      e.target.classList.add('in');
      setTimeout(() => { e.target.classList.remove('reveal', 'in'); e.target.style.transitionDelay = ''; }, 1400);
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  cards.forEach((el) => { el.classList.add('reveal'); seen.observe(el); });
})();
