(() => {
  const canvas = document.querySelector('#house');
  if (!canvas) return;
  const g = canvas.getContext('2d');
  const go = document.querySelector('.go');
  const mute = document.querySelector('.mute');
  const caption = document.querySelector('#house-caption');
  const rows = [...document.querySelectorAll('.cues li')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const FONT = '"Archivo", system-ui, sans-serif';

  // The plan is drawn on a 1000 x 900 grid. Seating arcs share one centre near the stage.
  const W = 1000, H = 900, CX = 500, CY = 40;
  const at = (r, a) => [CX + Math.sin(a) * r, CY + Math.cos(a) * r];
  const tiers = [
    { name: 'Orchestra', from: 205, to: 468, step: 16.5, max: .78 },
    { name: '1st mezzanine', from: 522, to: 582, step: 15, max: .73 },
    { name: '2nd mezzanine', from: 634, to: 694, step: 15, max: .66 },
    { name: '3rd mezzanine', from: 746, to: 808, step: 15.5, max: .57 }
  ];
  const seats = [];
  tiers.forEach((tier) => {
    for (let r = tier.from; r <= tier.to; r += tier.step) {
      const edges = [-tier.max, -.4, -.135, .135, .4, tier.max];
      for (let i = 0; i < 5; i++) {
        // Aisles are a fixed width, and each section is filled with whole seats only.
        const a0 = edges[i] + (i ? 9 / r : 0), a1 = edges[i + 1] - (i < 4 ? 9 / r : 0);
        const count = Math.floor((a1 - a0) * r / 12.4);
        const pad = ((a1 - a0) - (count - 1) * 12.4 / r) / 2;
        for (let k = 0; k < count; k++) {
          const a = a0 + pad + k * 12.4 / r;
          const [x, y] = at(r, a);
          if (tier.from < 300 && i === 2 && r > 395 && r < 452 && Math.abs(a) < .085) continue; // mix position
          seats.push({ x, y, r, a, t: tiers.indexOf(tier) });
        }
      }
    }
  });

  // face: the direction a speaker points, in radians from +x. spread: half its coverage angle.
  const down = Math.PI / 2;
  const speakers = [];
  const add = (group, r, a, face, spread, reach) => { const [x, y] = at(r, a); speakers.push({ group, x, y, face, spread, reach }); };
  const put = (group, x, y, face, spread, reach) => speakers.push({ group, x, y, face, spread, reach });
  put('L', 296, 166, down - .22, .62, 640); put('C', 500, 156, down, .75, 720); put('R', 704, 166, down + .22, .62, 640);
  [-.52, -.18, .18, .52].forEach((a) => add('front', 184, a, down - a, .8, 130));
  put('sub', 388, 172, down, 1.5, 430); put('sub', 612, 172, down, 1.5, 430);
  [[300, -.87], [420, -.87], [300, .87], [420, .87]].forEach(([r, a]) => add('side', r, a, a < 0 ? .25 : Math.PI - .25, .65, 230));
  [-.52, -.2, .2, .52].forEach((a) => add('under', 494, a, down - a, .7, 150));
  [-.48, 0, .48].forEach((a) => add('delay1', 608, a, down - a, .72, 170));
  [-.42, 0, .42].forEach((a) => add('delay2', 720, a, down - a, .72, 170));
  [-.45, -.15, .15, .45].forEach((a) => add('rear', 838, a, -down - a, .7, 250));
  add('rear', 690, -.73, -.2, .7, 240); add('rear', 690, .73, Math.PI + .2, .7, 240);

  const cues = [
    { color: [224, 190, 120], from: 'C', fire: ['L', 'C', 'R', 'under', 'delay1', 'delay2'], waves: 2, gain: 1,
      text: 'House chime. The delays wait for the mains, so the top mezzanine hears it from the stage.' },
    { color: [132, 168, 220], from: 'C', fire: ['L', 'R', 'sub', 'side', 'rear'], waves: 4, gain: 1,
      text: 'Thunder starts upstage, shakes the subs, then answers from the rear.' },
    { color: [128, 205, 154], from: 'R', fire: ['R', 'side', 'front'], only: (s) => s.x > 505, waves: 2, gain: 1,
      text: 'A phone rings stage left. Only that side of the house fires, so it sounds like it is over there.' },
    { color: [226, 142, 122], from: 'C', fire: ['C', 'front', 'under', 'delay1', 'delay2'], waves: 1, gain: .8,
      text: 'An actor whispers. Fills and delays carry it to the last row without it ever getting loud.' },
    { color: [202, 154, 232], from: 'rear', fire: ['rear'], timing: () => 0, waves: 2, gain: 1,
      text: 'A knock behind the audience. Only the rear speakers fire, so heads turn to the back of the house.' },
    { color: [255, 236, 190], from: 'C', fire: ['L', 'C', 'R', 'sub', 'front', 'side', 'under', 'delay1', 'delay2', 'rear'], together: true, waves: 1, gain: 1,
      text: 'The long throws from the stage fire first and the closer speakers wait, so every seat is hit at the same moment.' }
  ];
  const SPEED = 330;
  // the longest throw sets the moment everything lands
  const LONGEST = 720;
  const src = (key) => speakers.find((s) => s.group === key);
  const firing = (cue) => speakers.filter((s) => cue.fire.includes(s.group) && (!cue.only || cue.only(s)));
  // Each speaker fires when the sound from the source would have reached it.
  cues.forEach((cue) => {
    const o = src(cue.from);
    cue.list = firing(cue).map((s) => ({ s, delay: cue.together ? (LONGEST - s.reach) / SPEED : cue.timing ? cue.timing(s) : Math.hypot(s.x - o.x, s.y - o.y) / SPEED }));
    cue.hit = seats.map((p) => {
      let best = Infinity;
      cue.list.forEach(({ s, delay }) => {
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        let off = Math.abs(Math.atan2(p.y - s.y, p.x - s.x) - s.face);
        if (off > Math.PI) off = 2 * Math.PI - off;
        if (d < s.reach && off < s.spread) best = Math.min(best, delay + d / SPEED);
      });
      return cue.together ? LONGEST / SPEED : best;
    });
    cue.end = Math.max(...cue.list.map((c) => c.delay + c.s.reach / SPEED)) + cue.waves * .3 + 2;
  });

  let next = 0, live = null, start = 0, frame = 0, sound = true, audio;

  function label(text, x, y, color = '#b9b1a1', size = 15, align = 'center') {
    g.font = `600 ${px(size)}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = color; g.fillText(text, x, y);
  }

  // ---- 3D model ----
  // X runs across the house, Y runs from the stage to the back wall, Z is height.
  const PITCH = 1.02, YAW = -.17, DIST = 2600;
  const rake = [[190, 488, 0, 30], [505, 598, 78, 100], [617, 710, 130, 156], [729, 848, 186, 218]];
  const floor = (r) => {
    const t = rake.find((q) => r <= q[1]) || rake[3];
    return t[2] + (t[3] - t[2]) * Math.max(0, Math.min(1, (r - t[0]) / (t[1] - t[0])));
  };
  const plan = (px, py, z) => [px - 500, py - 150, z];
  const polar = (r, a, z = floor(r)) => { const [x, y] = at(r, a); return plan(x, y, z); };
  const height = (sp) => ({ L: 168, C: 196, R: 168, front: 20, sub: 12 }[sp.group] ?? floor(Math.hypot(sp.x - CX, sp.y - CY)) + (sp.group === 'side' ? 70 : sp.group === 'rear' ? 42 : 62));

  let view = { s: 1, x: 0, y: 0 }, cssW = 0, cssH = 0, dpr = 1;
  const raw = ([X, Y, Z]) => {
    const dy0 = Y - 330, dz = Z - 60;
    const rx = X * Math.cos(YAW) - dy0 * Math.sin(YAW), ry = X * Math.sin(YAW) + dy0 * Math.cos(YAW);
    const up = dz * Math.cos(PITCH) - ry * Math.sin(PITCH), near = ry * Math.cos(PITCH) + dz * Math.sin(PITCH);
    const k = DIST / (DIST - near);
    return [rx * k, -up * k];
  };
  const pr = (v) => { const [x, y] = raw(v); return [x * view.s + view.x, y * view.s + view.y]; };
  const path = (points, close = true) => {
    g.beginPath();
    points.forEach((v, i) => { const [x, y] = pr(v); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    if (close) g.closePath();
  };
  const shape = (points, fill, stroke, width = 1) => {
    path(points);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
  };
  const line = (a, b, stroke, width = 1) => { path([a, b], false); g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); };
  const arc = (r, a0, a1, z, n = 36) => Array.from({ length: n + 1 }, (_, i) => polar(r, a0 + (a1 - a0) * i / n, z === undefined ? floor(r) : z));

  const EDGE = 'rgba(214,200,170,.5)', FAINT = 'rgba(214,200,170,.2)', GOLD = '#e0be78';

  // A box turned to face a plan direction, drawn with three shades.
  function box(cx, cy, z, w, d, h, turn, lit) {
    const c = Math.cos(turn), s = Math.sin(turn);
    const q = (u, v, zz) => [cx + u * c - v * s, cy + u * s + v * c, zz];
    const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const tint = lit ? `rgb(${live.color})` : null;
    const sides = [0, 1, 2, 3].map((i) => {
      const a = corners[i], b = corners[(i + 1) % 4];
      return { pts: [q(...a, z), q(...b, z), q(...b, z + h), q(...a, z + h)], depth: pr(q((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z))[1], i };
    }).sort((m, n) => m.depth - n.depth);
    sides.slice(2).forEach((f) => shape(f.pts, tint || (f.i % 2 ? '#241f19' : '#342c21'), lit ? '#fff' : GOLD, .8));
    shape(corners.map((k) => q(...k, z + h)), tint || '#4a3f2d', lit ? '#fff' : GOLD, .8);
  }

  function ground() {
    for (let x = -550; x <= 550; x += 110) line([x, -170, -2], [x, 770, -2], 'rgba(201,171,114,.07)');
    for (let y = -170; y <= 770; y += 94) line([-550, y, -2], [550, y, -2], 'rgba(201,171,114,.07)');
    g.setLineDash([10, 5, 2, 5]); line([0, -170, 0], [0, 770, 0], 'rgba(224,190,120,.3)'); g.setLineDash([]);
  }

  function stage() {
    const front = Array.from({ length: 25 }, (_, i) => { const u = i / 24; return [-238 + 476 * u, -4 + Math.sin(u * Math.PI) * 30]; });
    const top = [[-238, -150, 30], ...front.map(([x, y]) => [x, y, 30]), [238, -150, 30]];
    for (let i = 0; i < 24; i++) shape([[...front[i], 0], [...front[i + 1], 0], [...front[i + 1], 30], [...front[i], 30]], '#17130e');
    path(front.map(([x, y]) => [x, y, 0]), false); g.strokeStyle = EDGE; g.lineWidth = 1; g.stroke();
    shape(top, '#221d16', EDGE);
    [-119, 0, 119].forEach((x) => line([x, -150, 30], [x, -12, 30], FAINT));
    [-105, -60].forEach((y) => line([-238, y, 30], [238, y, 30], FAINT));
    // proscenium: two towers and a header beam
    [-258, 258].forEach((x) => box(x, -8, 0, 22, 22, 214, 0));
    shape([[-269, 3, 192], [269, 3, 192], [269, 3, 214], [-269, 3, 214]], 'rgba(52,44,33,.55)', GOLD, .8);
    shape([[-269, -19, 214], [269, -19, 214], [269, 3, 214], [-269, 3, 214]], 'rgba(74,63,45,.55)', GOLD, .8);
  }

  function deck(i) {
    const t = tiers[i], r0 = rake[i][0], r1 = rake[i][1], edge = t.max + .035;
    const near = arc(r0, -edge, edge), far = arc(r1, edge, -edge);
    if (i) {
      const under = arc(r0, -edge, edge, floor(r0) - 24);
      shape([...near, ...under.slice().reverse()], '#2a241b', EDGE, .8);
      [-edge, -.4, -.135, .135, .4, edge].forEach((a) => line(polar(r0, a, floor(r0) - 24), polar(r0, a, 0), 'rgba(214,200,170,.13)'));
    }
    shape([...near, ...far], i ? 'rgba(17,15,11,.96)' : '#100e0a', EDGE, .9);
    const mine = seats.map((p, n) => n).filter((n) => seats[n].t === i);
    const tile = (n) => {
      const { r, a } = seats[n], da = 3.7 / r;
      [[r - 3.6, a - da], [r - 3.6, a + da], [r + 3.6, a + da], [r + 3.6, a - da]].forEach(([rr, aa], k) => { const [x, y] = pr(polar(rr, aa, floor(rr) + 3)); k ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.closePath();
    };
    g.beginPath(); mine.forEach(tile); g.fillStyle = '#5a5140'; g.fill();
    if (!live) return;
    const t0 = (performance.now() - start) / 1000, moving = !still.matches, bins = [[], [], [], [], [], []];
    mine.forEach((n) => {
      if (live.hit[n] === Infinity) return;
      let lit = .9 * live.gain;
      if (moving) { const age = t0 - live.hit[n]; if (age <= 0) return; lit = (.34 + .66 * Math.exp(-age * 1.3)) * Math.min(1, age * 9) * live.gain; }
      bins[Math.min(5, Math.floor(lit * 6))].push(n);
    });
    bins.forEach((list, b) => { if (!list.length) return; g.beginPath(); list.forEach(tile); g.fillStyle = `rgba(${live.color},${(b + 1) / 6})`; g.fill(); });
  }

  function waves(t) {
    live.list.forEach(({ s, delay }) => {
      const radius = (t - delay) * SPEED;
      if (radius <= 14 || radius > s.reach) return;
      g.beginPath(); let pen = false;
      for (let k = 0; k <= 30; k++) {
        const a = s.face - s.spread + s.spread * 2 * k / 30, x = s.x + Math.cos(a) * radius, y = s.y + Math.sin(a) * radius;
        const r = Math.hypot(x - CX, y - CY), th = Math.atan2(x - CX, y - CY);
        if (r < 170 || r > 850 || Math.abs(th) > .82) { pen = false; continue; }
        const [px, py] = pr(plan(x, y, floor(r) + 9));
        pen ? g.lineTo(px, py) : g.moveTo(px, py); pen = true;
      }
      g.strokeStyle = `rgba(${live.color},${.85 * (1 - radius / s.reach)})`; g.lineWidth = 1.8; g.stroke();
    });
  }

  function cabinet(sp, t, moving) {
    const hit = live && live.list.find((c) => c.s === sp);
    const on = Boolean(hit) && (!moving || (t > hit.delay && t < hit.delay + 1.2));
    const [x, y] = plan(sp.x, sp.y, 0), z = height(sp), turn = sp.face - down;
    if (sp.group === 'L' || sp.group === 'R' || sp.group === 'C') {
      const n = sp.group === 'C' ? 3 : 6;
      line([x, y, z + 11], [x, y, 236], 'rgba(214,200,170,.45)');
      for (let k = n - 1; k >= 0; k--) box(x, y + (n - 1 - k) * 1.6, z - (n - 1 - k) * 13 + 0, 26, 14, 11, turn, on);
      return;
    }
    if (sp.group === 'sub') return box(x, y + 8, 0, 34, 24, 20, turn, on);
    if (sp.group !== 'front') line([x, y, floor(Math.hypot(sp.x - CX, sp.y - CY))], [x, y, z], 'rgba(214,200,170,.35)');
    box(x, y, z, 17, 11, sp.group === 'front' ? 8 : 12, turn, on);
  }

  function mix() {
    const r = 424, z = floor(r);
    const [x, y] = polar(r, 0);
    box(x, y, z, 74, 44, 6, 0);
    box(x, y - 8, z + 6, 54, 16, 11, 0);
  }

  function text(str, x, y, color, align, weight = 600, size = 12) {
    g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(11,10,8,.92)'; g.strokeText(str, x, y);
    g.fillStyle = color; g.fillText(str, x, y);
  }

  // Callouts sit in two tidy columns with leader lines, as on a drawing sheet.
  function callouts() {
    const small = cssW < 540;
    const L = src('L'), R = src('R');
    const left = [['Line array', plan(L.x, L.y, 150)], ['Side fills', plan(...at(300, -.87), floor(300) + 76)], ['1st mezzanine', polar(552, -.66)], ['2nd mezzanine', polar(662, -.6)], ['3rd mezzanine', polar(790, -.52)]];
    const right = [['Subs', plan(612, 180, 18)], ['FOH mix', polar(424, .05, floor(424) + 16)], ['Delays', polar(608, .48, floor(608) + 68)], ['Delays', polar(720, .42, floor(720) + 68)], ['Rear surrounds', polar(838, .45, floor(838) + 48)]];
    [[small ? [left[0]] : left, -1], [small ? [right[1]] : right, 1]].forEach(([list, side]) => {
      let last = -99;
      list.map(([name, v]) => ({ name, p: pr(v) })).sort((a, b) => a.p[1] - b.p[1]).forEach(({ name, p }) => {
        const y = Math.max(p[1], last + 20); last = y;
        g.font = `600 ${small ? 10.5 : 12}px ${FONT}`;
        const w = g.measureText(name).width, x = side < 0 ? 10 : cssW - 10, end = side < 0 ? x + w + 7 : x - w - 7;
        g.strokeStyle = 'rgba(224,190,120,.55)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(end, y); g.lineTo(end - side * 10, y); g.lineTo(p[0], p[1]); g.stroke();
        g.fillStyle = GOLD; g.beginPath(); g.arc(p[0], p[1], 2.2, 0, 7); g.fill();
        text(name, x, y, '#eee6d4', side < 0 ? 'left' : 'right', 600, small ? 10.5 : 12);
      });
    });
    const [sx, sy] = pr([0, -62, 32]);
    text('Stage', sx, sy, '#f4efe5', 'center', 700, small ? 12 : 15);
  }

  function draw(now) {
    const t = live ? (now - start) / 1000 : 99;
    const moving = Boolean(live) && !still.matches;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cssW, cssH);
    ground(); stage();
    speakers.filter((s) => 'LCR'.includes(s.group) && s.group.length === 1).forEach((s) => cabinet(s, t, moving));
    speakers.filter((s) => s.group === 'sub' || s.group === 'front').forEach((s) => cabinet(s, t, moving));
    tiers.forEach((tier, i) => {
      deck(i);
      if (i === 0) mix();
    });
    if (moving) waves(t);
    speakers.filter((s) => ['side', 'under', 'delay1', 'delay2', 'rear'].includes(s.group)).sort((a, b) => a.y - b.y).forEach((s) => cabinet(s, t, moving));
    callouts();
    frame = moving && t < live.end ? requestAnimationFrame(draw) : 0;
  }

  // Fit the whole model to the canvas, leaving room for the label columns.
  function resize() {
    cssW = canvas.clientWidth;
    dpr = Math.min(devicePixelRatio || 1, 2);
    const hull = [[-269, -8, 232], [269, -8, 232], [-238, -150, 30], [238, -150, 30]];
    rake.forEach(([r0, r1], i) => [-.82, -.4, 0, .4, .82].forEach((a) => { const q = Math.max(-tiers[i].max - .035, Math.min(tiers[i].max + .035, a)); hull.push(polar(r0, q), polar(r1, q, floor(r1) + 55)); }));
    const xs = hull.map((v) => raw(v)[0]), ys = hull.map((v) => raw(v)[1]);
    // Width sets the scale; the canvas is then only as tall as the model needs.
    const side = cssW < 540 ? 6 : 58, top = cssW < 540 ? 10 : 22;
    const s = (cssW - side * 2) / (Math.max(...xs) - Math.min(...xs));
    cssH = Math.round((Math.max(...ys) - Math.min(...ys)) * s + top * 2);
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    view = { s, x: cssW / 2 - (Math.max(...xs) + Math.min(...xs)) / 2 * s, y: cssH / 2 - (Math.max(...ys) + Math.min(...ys)) / 2 * s };
    draw(performance.now());
  }

  // Every effect is synthesised here, so there are no audio files to load.
  function play(index) {
    if (!sound) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio ||= new Ctx(); audio.resume();
    const now = audio.currentTime, out = audio.createGain();
    out.gain.value = .35;
    const pan = audio.createStereoPanner ? audio.createStereoPanner() : null;
    if (pan) { pan.pan.value = index === 2 ? .7 : 0; out.connect(pan).connect(audio.destination); } else out.connect(audio.destination);
    const tone = (freq, at0, len, vol) => {
      const o = audio.createOscillator(), e = audio.createGain();
      o.frequency.value = freq;
      e.gain.setValueAtTime(.0001, now + at0);
      e.gain.exponentialRampToValueAtTime(vol, now + at0 + .015);
      e.gain.exponentialRampToValueAtTime(.0001, now + at0 + len);
      o.connect(e).connect(out); o.start(now + at0); o.stop(now + at0 + len + .05);
    };
    const noise = (len, type, freq, shape) => {
      const n = Math.floor(audio.sampleRate * len), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { last = (last + .08 * (Math.random() * 2 - 1)) / 1.02; d[i] = (type === 'lowpass' ? last * 4 : Math.random() * 2 - 1) * shape(i / n); }
      const node = audio.createBufferSource(), f = audio.createBiquadFilter();
      node.buffer = buf; f.type = type; f.frequency.value = freq; node.connect(f).connect(out); node.start();
    };
    if (index === 0) [784, 659, 523].forEach((f, i) => tone(f, i * .34, 1.1, .5));
    if (index === 1) noise(3.6, 'lowpass', 260, (p) => Math.min(1, p * 14) * Math.pow(1 - p, 1.6) * (.7 + .3 * Math.sin(p * 40)) * 2.2);
    if (index === 2) for (const at0 of [0, 1.3]) for (let i = 0; i < 14; i++) { tone(1320, at0 + i * .05, .06, .25); tone(1650, at0 + i * .05, .06, .18); }
    if (index === 4) [0, .32, .64].forEach((at0) => { tone(150, at0, .2, .9); tone(95, at0, .24, .8); });
    if (index === 5) [65, 130, 196, 262, 330, 392].forEach((f) => tone(f, LONGEST / SPEED, 2.2, .22));
    if (index === 3) noise(1.5, 'bandpass', 2400, (p) => .22 * Math.pow(Math.abs(Math.sin(p * Math.PI * 4)), 2) * (1 - p * .5));
  }

  function standby() {
    rows.forEach((row, i) => (i === next ? row.setAttribute('aria-current', 'step') : row.removeAttribute('aria-current')));
  }
  // tap any line in the cue list to run it
  rows.forEach((row, i) => { row.tabIndex = 0; row.setAttribute('role', 'button');
    const run = () => { next = i; go.click(); };
    row.addEventListener('click', run);
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } });
  });
  go.addEventListener('click', () => {
    live = cues[next]; start = performance.now();
    rows.forEach((row, i) => row.classList.toggle('fired', i === next));
    caption.textContent = live.text;
    play(next);
    next = (next + 1) % cues.length;
    standby();
    cancelAnimationFrame(frame); frame = requestAnimationFrame(draw);
    if (innerWidth < 900) canvas.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'center' });
  });
  mute.addEventListener('click', () => {
    sound = !sound;
    mute.textContent = sound ? 'Sound on' : 'Sound off';
    mute.setAttribute('aria-pressed', String(!sound));
    if (!sound) { audio?.close(); audio = null; }
  });
  addEventListener('resize', resize);
  document.fonts?.ready.then(resize);
  standby(); resize();
})();
