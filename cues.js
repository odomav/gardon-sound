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
          seats.push({ x, y });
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
      text: 'An actor whispers. Fills and delays carry it to the last row without it ever getting loud.' }
  ];
  const SPEED = 330;
  const src = (key) => speakers.find((s) => s.group === key);
  const firing = (cue) => speakers.filter((s) => cue.fire.includes(s.group) && (!cue.only || cue.only(s)));
  // Each speaker fires when the sound from the source would have reached it.
  cues.forEach((cue) => {
    const o = src(cue.from);
    cue.list = firing(cue).map((s) => ({ s, delay: Math.hypot(s.x - o.x, s.y - o.y) / SPEED }));
    cue.hit = seats.map((p) => {
      let best = Infinity;
      cue.list.forEach(({ s, delay }) => {
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        let off = Math.abs(Math.atan2(p.y - s.y, p.x - s.x) - s.face);
        if (off > Math.PI) off = 2 * Math.PI - off;
        if (d < s.reach && off < s.spread) best = Math.min(best, delay + d / SPEED);
      });
      return best;
    });
    cue.end = Math.max(...cue.list.map((c) => c.delay + c.s.reach / SPEED)) + cue.waves * .3 + 2;
  });

  let next = 0, live = null, start = 0, frame = 0, scale = 1, sound = true, audio;
  const px = (n) => Math.max(n, 9.5 / scale);

  function label(text, x, y, color = '#b9b1a1', size = 15, align = 'center') {
    g.font = `600 ${px(size)}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = color; g.fillText(text, x, y);
  }

  function room() {
    g.strokeStyle = 'rgba(201,171,114,.07)'; g.lineWidth = 1 / scale;
    for (let x = 0; x <= W; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y <= H; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.setLineDash([9, 6, 2, 6]); g.strokeStyle = 'rgba(201,171,114,.22)';
    g.beginPath(); g.moveTo(CX, 8); g.lineTo(CX, H - 8); g.stroke(); g.setLineDash([]);
    // walls
    g.strokeStyle = 'rgba(226,208,170,.6)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(250, 8); g.lineTo(250, 142); g.lineTo(212, 190); g.lineTo(18, 560);
    g.lineTo(...at(848, -.6));
    g.arc(CX, CY, 852, down + .59, down - .59, true);
    g.lineTo(982, 560); g.lineTo(788, 190); g.lineTo(750, 142); g.lineTo(750, 8); g.stroke();
    // stage, apron and nested proscenium arches
    g.fillStyle = '#1b1712';
    g.beginPath(); g.moveTo(262, 8); g.lineTo(738, 8); g.lineTo(738, 140); g.quadraticCurveTo(500, 196, 262, 140); g.fill();
    [236, 206, 176, 146].forEach((r, i) => {
      g.strokeStyle = `rgba(201,171,114,${.5 - i * .1})`; g.lineWidth = 2;
      g.beginPath(); g.ellipse(CX, 136, r, r * .5, 0, Math.PI, 0); g.stroke();
    });
    label('Stage', 500, 108, '#efe8da', 22);
    label('Stage right', 330, 34, '#8f887a', 13); label('Stage left', 670, 34, '#8f887a', 13);
    // balcony fronts
    g.strokeStyle = 'rgba(226,208,170,.45)'; g.lineWidth = 2;
    tiers.slice(1).forEach((t) => { g.beginPath(); g.arc(CX, CY, t.from - 13, down + t.max + .03, down - t.max - .03, true); g.stroke(); });
    // mix position
    const [mx, my] = at(424, 0);
    g.strokeStyle = '#e0be78'; g.lineWidth = 1.6; g.strokeRect(mx - 34, my - 24, 68, 46);
    g.fillStyle = '#e0be78'; g.fillRect(mx - 24, my - 6, 48, 10);
    label('FOH mix', mx, my + 13, '#e0be78', 13);
  }

  function names() {
    [[491, -.69], [491, -.34], [603, -.25], [715, -.23]].forEach(([r, a], i) => {
      const [x, y] = at(r, a);
      g.save(); g.translate(x, y); g.rotate(-a); label(tiers[i].name, 0, 0, '#d8cfbc', 14); g.restore();
    });
  }

  function cabinet(s, on) {
    g.save(); g.translate(s.x, s.y); g.rotate(s.face - down);
    const w = s.group === 'sub' ? 26 : 'LCR'.includes(s.group) ? 24 : 17, h = s.group === 'sub' ? 18 : 'LCR'.includes(s.group) ? 15 : 11;
    g.fillStyle = on ? `rgb(${live.color})` : '#0d0b09';
    g.strokeStyle = on ? '#fff' : '#e0be78'; g.lineWidth = 1.6;
    g.beginPath();
    if (s.group === 'sub') g.rect(-w / 2, -h / 2, w, h);
    else { g.moveTo(-w * .34, -h / 2); g.lineTo(w * .34, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.closePath(); }
    g.fill(); g.stroke(); g.restore();
  }

  function tags() {
    const ms = (s) => Math.round(Math.hypot(s.x - 500, s.y - 156) * .17 * .885);
    const put2 = (text, x, y, align = 'center') => label(text, x, y, '#e0be78', 13, align);
    put2('L', 272, 160, 'right'); put2('C', 500, 137); put2('R', 728, 160, 'left');
    put2('Subs', 612, 193); put2('Front fills', 340, 196, 'right');
    put2('Side fills', 178, 340); put2('Side fills', 822, 340);
    put2(`${scale < .5 ? 'Delay' : 'Under-balcony delay'} ${ms(src('under'))} ms`, 500, 537);
    put2(`Delay 1, ${ms(src('delay1'))} ms`, 500, 626);
    put2(`Delay 2, ${ms(src('delay2'))} ms`, 500, 738);
    put2('Rear surrounds', 500, 864);
  }

  function draw(now) {
    const t = live ? (now - start) / 1000 : 99;
    const moving = live && !still.matches;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    const k = canvas.width / W; g.setTransform(k, 0, 0, k, 0, 0);
    room();
    if (moving) {
      live.list.forEach(({ s, delay }) => {
        for (let w = 0; w < live.waves; w++) {
          const radius = (t - delay - w * .3) * SPEED;
          if (radius <= 6 || radius > s.reach) continue;
          const fade = 1 - radius / s.reach;
          g.fillStyle = `rgba(${live.color},${.07 * fade})`;
          g.beginPath(); g.moveTo(s.x, s.y); g.arc(s.x, s.y, radius, s.face - s.spread, s.face + s.spread); g.fill();
          g.strokeStyle = `rgba(${live.color},${.75 * fade})`; g.lineWidth = 2.6;
          g.beginPath(); g.arc(s.x, s.y, radius, s.face - s.spread, s.face + s.spread); g.stroke();
        }
      });
    }
    seats.forEach((p, i) => {
      let lit = 0;
      if (live && live.hit[i] !== Infinity) {
        if (!moving) lit = .9 * live.gain;
        else {
          const age = t - live.hit[i];
          if (age > 0) lit = (.3 + .7 * Math.exp(-age * 1.3)) * Math.min(1, age * 9) * live.gain;
        }
      }
      g.fillStyle = '#4d4637'; g.fillRect(p.x - 3.9, p.y - 3.9, 7.8, 7.8);
      if (lit) { g.fillStyle = `rgba(${live.color},${lit})`; g.fillRect(p.x - 4.4, p.y - 4.4, 8.8, 8.8); }
    });
    speakers.forEach((s) => {
      const hit = live && live.list.find((c) => c.s === s);
      cabinet(s, Boolean(hit) && (!moving || (t > hit.delay && t < hit.delay + 1.2)));
    });
    names(); tags();
    frame = moving && t < live.end ? requestAnimationFrame(draw) : 0;
  }

  function resize() {
    const width = canvas.clientWidth;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(width * H / W * dpr);
    scale = width / W;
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
    if (index === 3) noise(1.5, 'bandpass', 2400, (p) => .22 * Math.pow(Math.abs(Math.sin(p * Math.PI * 4)), 2) * (1 - p * .5));
  }

  function standby() {
    rows.forEach((row, i) => (i === next ? row.setAttribute('aria-current', 'step') : row.removeAttribute('aria-current')));
  }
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
