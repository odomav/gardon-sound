// Reading progress, and a clean edge so content never slides past the floating bars.
(() => {
  const header = document.querySelector('.top');
  if (!header) return;
  // scroll progress lives along the bottom edge of the nav card
  const bar = document.createElement('div');
  bar.className = 'progress';
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = '<i></i>';
  header.appendChild(bar);
  const measure = () => {
    update();
  };
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty('--p', max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0);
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
    const intro = () => setTimeout(() => draw().finished.then(() => setTimeout(() => { if (!held) fade(); }, 700)).catch(() => {}), 600);
    if (document.documentElement.classList.contains('ready') || !document.documentElement.classList.contains('boot')) intro();
    else addEventListener('page-ready', intro, { once: true });
  });
})();

// cards rise into place as you reach them
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const cards = [...document.querySelectorAll('main > section')]
    .filter((el) => el.getBoundingClientRect().top > innerHeight * .92);
  const seen = new IntersectionObserver((entries) => {
    let n = 0;
    entries.forEach((e) => {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      seen.unobserve(e.target);
      e.target.style.transitionDelay = `${Math.min(n++, 3) * 50}ms`;
      e.target.classList.add('in');
      setTimeout(() => { e.target.classList.remove('reveal', 'in'); e.target.style.transitionDelay = ''; }, 800);
    });
  }, { rootMargin: '0px 0px 80px 0px' });
  cards.forEach((el) => { el.classList.add('reveal'); seen.observe(el); });
})();

// the fade under the nav grows in over the first stretch of scrolling
(() => {
  const nav = document.querySelector('.top');
  if (!nav) return;
  const root = document.documentElement.style;
  const measure = () => root.setProperty('--nav-end', `${(parseFloat(getComputedStyle(nav).top) || 0) + nav.offsetHeight}px`);
  const fade = () => root.setProperty('--fade', Math.min(1, Math.max(0, scrollY / 70)).toFixed(2));
  addEventListener('scroll', fade, { passive: true });
  addEventListener('resize', measure);
  measure();
  fade();
})();

// buttons answer the moment a finger lands, and stay pressed long enough to see
(() => {
  const what = 'a.cta, .btn, button, summary, .tabbar a, [role="button"]:not(g)';
  let held = null, since = 0;
  const release = () => {
    const el = held;
    if (!el) return;
    held = null;
    setTimeout(() => el.classList.remove('pressed'), Math.max(0, 140 - (performance.now() - since)));
  };
  addEventListener('pointerdown', (e) => {
    release();
    held = e.target.closest?.(what);
    if (held) { since = performance.now(); held.classList.add('pressed'); }
  }, { passive: true });
  ['pointerup', 'pointercancel', 'scroll'].forEach((t) => addEventListener(t, release, { passive: true }));
})();
// the call button plays a little level meter inside itself on hover
document.querySelectorAll('.cta-call').forEach((btn) => {
  const meter = document.createElement('i');
  meter.className = 'eq';
  meter.setAttribute('aria-hidden', 'true');
  meter.innerHTML = Array.from({ length: 22 }, (_, n) => `<b style="animation-delay:-${((n * 37) % 90) / 100}s;animation-duration:${.55 + ((n * 7) % 5) / 10}s"></b>`).join('');
  btn.appendChild(meter);
});

// the call button effect runs for as long as the mouse is over it; a tap or keyboard focus plays it briefly
document.querySelectorAll('.cta-call').forEach((btn) => {
  let timer = 0, over = false;
  const rest = () => { clearTimeout(timer); btn.classList.remove('live'); };
  const brief = () => { rest(); btn.classList.add('live'); timer = setTimeout(rest, 1600); };
  btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over = true; rest(); btn.classList.add('live'); } });
  btn.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { over = false; rest(); } });
  btn.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') brief(); });
  btn.addEventListener('focus', () => { if (!over && btn.matches(':focus-visible')) brief(); });
  addEventListener('pageshow', () => { over = false; rest(); });
});

// show the page once the type and the pictures you see first are ready (never wait long)
(() => {
  const root = document.documentElement;
  const go = () => requestAnimationFrame(() => { root.classList.add('ready'); dispatchEvent(new Event('page-ready')); });
  if (!root.classList.contains('boot')) return;
  const parsed = document.readyState === 'loading' ? new Promise((r) => addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
  const picture = (img) => img.decode ? img.decode().catch(() => {}) : Promise.resolve();
  parsed.then(() => {
    const first = [...document.querySelectorAll('.top img, .slides img.on, .consultation-intro > img')].map(picture);
    document.querySelectorAll('link[rel="preload"][as="image"]').forEach((l) => {
      if (l.href && (!l.media || matchMedia(l.media).matches)) { const i = new Image(); i.src = l.href; first.push(picture(i)); }
    });
    if (document.fonts) first.push(document.fonts.ready);
    Promise.race([Promise.all(first), new Promise((r) => setTimeout(r, 1300))]).then(go);
  });
})();

// inside each card the pieces follow one another, and the service drawings play when seen
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const below = (el) => el.getBoundingClientRect().top > innerHeight * .92;
  const watch = (els, fn, options) => {
    const seen = new IntersectionObserver((entries) => {
      let n = 0;
      entries.forEach((e) => {
        if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
        seen.unobserve(e.target);
        fn(e.target, Math.min(n++, 5));
      });
    }, options);
    els.forEach((el) => seen.observe(el));
  };
  const parts = [...document.querySelectorAll('main > section > h2, main > section > p, .run li, .rows article, .qa .faq, .duo article, .curtain .btn')].filter(below);
  parts.forEach((el) => el.classList.add('cue-in'));
  watch(parts, (el, n) => {
    el.style.setProperty('--d', `${n * 90}ms`);
    el.classList.add('on');
    // hand the element back to its own styles (hover, press) once it has landed
    setTimeout(() => el.classList.remove('cue-in', 'on'), 1500 + n * 90);
  }, { rootMargin: '0px 0px -24px 0px' });
  const art = [...document.querySelectorAll('.art')];
  art.forEach((el) => el.classList.add('wait'));
  const play = (el) => { el.classList.remove('play', 'wait'); el.getBoundingClientRect(); el.classList.add('play'); };
  watch(art, (el, n) => setTimeout(() => play(el), n * 160), { threshold: .6 });
  art.forEach((el) => el.closest('article').addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && el.classList.contains('play')) play(el); }));
})();
