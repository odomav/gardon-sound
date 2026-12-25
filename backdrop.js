// slow moving layer behind the cards
(() => {
  const c = document.createElement('canvas');
  c.className = 'backdrop';
  c.setAttribute('aria-hidden', 'true');
  document.body.prepend(c);
  const x = c.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, last = 0;
  // phones get a lighter layer: fewer pixels and fewer frames, so they stay cool
  const phone = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const size = () => {
    const d = phone ? .75 : 1;
    if (phone && c.width && innerWidth === W) return; // the address bar sliding is not a resize
    W = innerWidth; H = innerHeight;
    c.width = W * d; c.height = H * d;
    x.setTransform(d, 0, 0, d, 0, 0);
    paint(last / 1000);
    cover();
  };
  // sound waves travelling across the room
  const paint = (t) => {
    x.clearRect(0, 0, W, H);
    const shift = scrollY * .12;
    for (let band = 0; band < 4; band++) {
      const base = ((band + .5) * H / 4 - shift % (H / 4) + H) % H;
      for (let k = 0; k < 5; k++) {
        x.beginPath();
        for (let px = -10; px <= W + 10; px += 10) {
          const env = Math.pow(Math.sin(px / W * Math.PI * 1.6 + t * .35 + band * 1.9), 2);
          const y = base + Math.sin(px * .012 - t * 1.4 + k * .55 + band) * (10 + 46 * env) * (1 - k * .14);
          px < 0 ? x.moveTo(px, y) : x.lineTo(px, y);
        }
        x.strokeStyle = `rgba(214,180,112,${.3 - k * .05})`;
        x.lineWidth = 1.2;
        x.stroke();
      }
    }
  };
  // The strips above and below the floating bars hide scrolling content, but show
  // the same background, so no solid band appears across the page.
  const strips = [...document.querySelectorAll('canvas.mask')];
  const page = getComputedStyle(document.body).backgroundColor;
  const cover = () => strips.forEach((el) => {
    const h = el.clientHeight;
    if (!h || !W) return;
    const d = c.width / W, sh = Math.round(h * d);
    if (el.width !== c.width || el.height !== sh) { el.width = c.width; el.height = sh; }
    const g = el.getContext('2d');
    g.fillStyle = page;
    g.fillRect(0, 0, el.width, el.height);
    const from = el.classList.contains('mask-b') ? c.height - sh : 0;
    g.drawImage(c, 0, from, c.width, sh, 0, 0, el.width, sh);
  });
  const tick = (now) => {
    if (now - last > (phone ? 110 : 45) && !document.hidden) { last = now; paint(now / 1000); cover(); }
    requestAnimationFrame(tick);
  };
  addEventListener('resize', size);
  const begin = () => { size(); if (!still) requestAnimationFrame(tick); };
  addEventListener('load', () => setTimeout(begin, 200), { once: true });
})();
