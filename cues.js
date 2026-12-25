(() => {
  const canvas = document.querySelector('#house');
  if (!canvas) return;
  const g = canvas.getContext('2d');
  const go = document.querySelector('.go');
  const mute = document.querySelector('.mute');
  const caption = document.querySelector('#house-caption');
  const rows = [...document.querySelectorAll('.cues li')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // Stage is y = 0..0.16; the house fans out below it. Coordinates are 0..1.
  const seats = [];
  for (let r = 0; r < 13; r++) {
    const radius = .25 + r * .052;
    const half = .62 - r * .012;
    const count = Math.round(radius * half * 2 / .036);
    for (let i = 0; i <= count; i++) {
      const a = -half + i / count * half * 2;
      if (Math.abs(Math.abs(a) - .22) < .025) continue;
      const x = .5 + Math.sin(a) * radius, y = .02 + Math.cos(a) * radius;
      if (x > .03 && x < .97 && y < .97) seats.push({ x, y });
    }
  }
  const cues = [
    { src: [.5, .12], color: [255, 184, 77], waves: 3, gain: 1, text: 'House chime. Every seat knows the show is about to start.' },
    { src: [.5, .02], color: [125, 160, 255], waves: 5, gain: 1, text: 'Thunder from far upstage rolls out over the whole house.' },
    { src: [.14, .11], color: [63, 224, 138], waves: 2, gain: 1, text: 'A phone rings stage left, and it sounds like it is over there.' },
    { src: [.5, .14], color: [255, 143, 128], waves: 1, gain: .75, text: 'An actor whispers. The back row still catches it.' }
  ];
  let next = 0, live = null, start = 0, frame = 0, size = 0, sound = true, audio;

  function draw(now) {
    const t = live ? (now - start) / 1000 : 99;
    g.clearRect(0, 0, size, size);
    g.fillStyle = '#26215f';
    g.beginPath(); g.moveTo(size * .1, 0); g.lineTo(size * .9, 0); g.lineTo(size * .84, size * .13);
    g.quadraticCurveTo(size * .5, size * .19, size * .16, size * .13); g.fill();
    g.fillStyle = '#bdb9d6'; g.font = `600 ${size * .028}px Figtree, sans-serif`; g.textAlign = 'center';
    g.fillText('stage', size * .5, size * .07);
    const c = live, speed = .42;
    if (c && !still.matches) {
      for (let w = 0; w < c.waves; w++) {
        const radius = (t - w * .28) * speed;
        if (radius <= 0 || radius > 1.3) continue;
        g.strokeStyle = `rgba(${c.color},${.5 * (1 - radius / 1.3)})`;
        g.lineWidth = size * .006;
        g.beginPath(); g.arc(c.src[0] * size, c.src[1] * size, radius * size, 0, Math.PI * 2); g.stroke();
      }
    }
    for (const s of seats) {
      let lit = 0;
      if (c) {
        if (still.matches) lit = .9 * c.gain;
        else {
          const d = Math.hypot(s.x - c.src[0], s.y - c.src[1]);
          for (let w = 0; w < c.waves; w++) {
            const age = t - w * .28 - d / speed;
            if (age > 0) lit = Math.max(lit, Math.min(1, age * 8) * Math.exp(-age * 1.1) * c.gain);
          }
          if (t - d / speed > 0) lit = Math.max(lit, .22 * c.gain);
        }
      }
      g.fillStyle = '#3a3680';
      g.beginPath(); g.arc(s.x * size, s.y * size, size * .0105, 0, Math.PI * 2); g.fill();
      if (lit) {
        g.fillStyle = `rgba(${c.color},${lit})`;
        g.beginPath(); g.arc(s.x * size, s.y * size, size * (.0105 + .003 * lit), 0, Math.PI * 2); g.fill();
      }
    }
    frame = live && !still.matches && t < 4.5 ? requestAnimationFrame(draw) : 0;
  }

  function resize() {
    size = canvas.clientWidth;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = size * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    const tone = (freq, at, len, vol) => {
      const o = audio.createOscillator(), e = audio.createGain();
      o.frequency.value = freq;
      e.gain.setValueAtTime(.0001, now + at);
      e.gain.exponentialRampToValueAtTime(vol, now + at + .015);
      e.gain.exponentialRampToValueAtTime(.0001, now + at + len);
      o.connect(e).connect(out); o.start(now + at); o.stop(now + at + len + .05);
    };
    const noise = (len, type, freq, shape) => {
      const n = Math.floor(audio.sampleRate * len), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { last = (last + .08 * (Math.random() * 2 - 1)) / 1.02; d[i] = (type === 'lowpass' ? last * 4 : Math.random() * 2 - 1) * shape(i / n); }
      const src = audio.createBufferSource(), f = audio.createBiquadFilter();
      src.buffer = buf; f.type = type; f.frequency.value = freq; src.connect(f).connect(out); src.start();
    };
    if (index === 0) [784, 659, 523].forEach((f, i) => tone(f, i * .34, 1.1, .5));
    if (index === 1) noise(3.6, 'lowpass', 260, p => Math.min(1, p * 14) * Math.pow(1 - p, 1.6) * (.7 + .3 * Math.sin(p * 40)) * 2.2);
    if (index === 2) for (const at of [0, 1.3]) for (let i = 0; i < 14; i++) { tone(1320, at + i * .05, .06, .25); tone(1650, at + i * .05, .06, .18); }
    if (index === 3) for (let k = 0; k < 1; k++) noise(1.5, 'bandpass', 2400, p => .22 * Math.pow(Math.abs(Math.sin(p * Math.PI * 4)), 2) * (1 - p * .5));
  }

  function standby() {
    rows.forEach((row, i) => i === next ? row.setAttribute('aria-current', 'step') : row.removeAttribute('aria-current'));
  }
  go.addEventListener('click', () => {
    live = cues[next]; start = performance.now();
    rows.forEach((row, i) => row.classList.toggle('fired', i === next));
    caption.textContent = live.text;
    play(next);
    next = (next + 1) % cues.length;
    standby();
    cancelAnimationFrame(frame); frame = requestAnimationFrame(draw);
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
