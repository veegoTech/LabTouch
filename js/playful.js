/**
 * LabTouch — Fun Classroom Interactive Playground (Zero Dependencies)
 * Unmissable, joyful interactions designed to delight school students:
 *  1. Twinkling cursor sparkle trail + colorful sky click-ripples
 *  2. Zero-asset Web Audio API sound FX ("pop", "chime", "boing", "launch") with Sound toggle
 *  3. Interactive "LabBot" corner mascot buddy (cycles silly moods, shares facts, triggers celebrations)
 *  4. Screen-wide flying Rocket Launch animation with rainbow puff trail
 *  5. Playful Flip-Card "Quick Fun Fact / Riddle" strip below the Studio bar
 *  6. Floating Hero stickers, 3D Subject card tilt, Flask logo wiggle & confetti bursts
 *
 * Strictly respects prefers-reduced-motion: reduce and uses safe DOM creation (textContent).
 */

const COLORS = ['#0ea5e9', '#ff6b4a', '#fbbf24', '#34d399', '#a78bfa', '#f472b6'];
const SPARKLES = ['✦', '★', '●', '✧'];

const FUN_CARDS = [
  { q: 'Which planet spins backwards compared to most planets?', a: 'Venus! On Venus, the Sun rises in the west and sets in the east. 🪐' },
  { q: 'How many hearts does an octopus have?', a: 'Three hearts! Two pump blood to the gills, and one pumps it to the body. 🐙' },
  { q: 'What never gets wetter, no matter how much it rains?', a: 'The ocean! Or a rainbow — wait, a classic riddle answer is water itself! 🌊' },
  { q: 'Which food never spoils — even after 3,000 years?', a: 'Honey! Its low water and acidic chemistry keep bacteria away. 🍯' },
  { q: 'How tall is the Eiffel Tower in summer vs winter?', a: 'Up to 15 cm taller in summer because heat makes iron expand! 🗼' },
  { q: 'Which number is the only even prime number?', a: '2! Every other even number can be divided by 2. 🔢' },
  { q: 'What color is a polar bear’s skin under its white fur?', a: 'Black! It absorbs heat from sunlight while clear fur traps warmth. 🐻‍❄️' },
  { q: 'What has keys that open no locks, space without a room, and lets you enter?', a: 'A computer keyboard! ⌨️' },
];

const BUDDY_LINES = [
  { face: '🤖', msg: 'Beep boop! Ready to discover something cool?' },
  { face: '🤩', msg: 'Whoa! That click felt super sparkly!' },
  { face: '🧪', msg: 'High five! Let’s mix curiosity + fun!' },
  { face: '🚀', msg: '3… 2… 1… Brain blast off!' },
  { face: '🥳', msg: 'Woohoo! You found my happy dance!' },
];

let soundEnabled = true;
let audioCtx = null;

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getAudio() {
  if (!soundEnabled || typeof window === 'undefined') return null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

export function playFunSound(kind = 'pop') {
  const ctx = getAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'pop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === 'boing') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.24);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (kind === 'launch') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.45);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.52);
    } else {
      // cheerful chime
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        o.connect(g);
        g.connect(ctx.destination);
        const t = now + i * 0.07;
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.start(t);
        o.stop(t + 0.24);
      });
      return;
    }
  } catch {
    // ignore audio errors
  }
}

export function showCheerToast(text) {
  if (typeof document === 'undefined' || !text) return;
  const old = document.querySelector('.fun-toast');
  if (old) old.remove();
  const toast = document.createElement('div');
  toast.className = 'fun-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = text;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 260);
  }, 2100);
}

export function burstConfetti(x, y, count = 24) {
  if (prefersReducedMotion() || typeof document === 'undefined') return;
  const originX = Number.isFinite(x) ? x : window.innerWidth / 2;
  const originY = Number.isFinite(y) ? y : window.innerHeight * 0.35;

  const layer = document.createElement('div');
  layer.className = 'fun-confetti-layer';
  layer.setAttribute('aria-hidden', 'true');

  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = i % 3 === 0 ? 'fun-confetti is-dot' : 'fun-confetti';
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const dist = 60 + Math.random() * 140;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 55;
    const rot = Math.round((Math.random() - 0.5) * 580);
    p.style.left = `${originX}px`;
    p.style.top = `${originY}px`;
    p.style.background = COLORS[i % COLORS.length];
    p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
    p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
    p.style.setProperty('--rot', `${rot}deg`);
    p.style.animationDelay = `${(Math.random() * 0.08).toFixed(2)}s`;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1200);
}

/**
 * Fly a cheerful mini rocket straight across the viewport with rainbow puffs!
 */
export function launchMiniRocket() {
  if (prefersReducedMotion() || typeof document === 'undefined') return;
  playFunSound('launch');
  const rocket = document.createElement('div');
  rocket.className = 'fun-rocket';
  rocket.setAttribute('aria-hidden', 'true');
  rocket.textContent = '🚀';
  document.body.appendChild(rocket);

  const puffTimer = setInterval(() => {
    const rect = rocket.getBoundingClientRect();
    const puff = document.createElement('span');
    puff.className = 'fun-puff';
    puff.style.left = `${rect.left + rect.width * 0.35}px`;
    puff.style.top = `${rect.top + rect.height * 0.72}px`;
    puff.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
    document.body.appendChild(puff);
    setTimeout(() => puff.remove(), 550);
  }, 45);

  setTimeout(() => {
    clearInterval(puffTimer);
    rocket.remove();
  }, 1150);
}

/**
 * 1. Twinkling cursor sparkle trail + click ripple rings.
 */
function mountSparkleTrail() {
  if (prefersReducedMotion()) return;
  let lastSparkle = 0;
  document.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - lastSparkle < 55) return;
    if (e.pointerType && e.pointerType !== 'mouse') return;
    lastSparkle = now;

    const s = document.createElement('span');
    s.className = 'fun-cursor-sparkle';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = SPARKLES[Math.floor(Math.random() * SPARKLES.length)];
    s.style.left = `${e.clientX}px`;
    s.style.top = `${e.clientY}px`;
    s.style.color = COLORS[Math.floor(Math.random() * COLORS.length)];
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 620);
  });

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('button, input, textarea, select, a, summary')) return;
    const ring = document.createElement('span');
    ring.className = 'fun-click-ripple';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = `${e.clientX}px`;
    ring.style.top = `${e.clientY}px`;
    ring.style.borderColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 560);
    playFunSound('pop');
  });
}

/**
 * 2. Floating sound FX toggle pill inside top toolbar.
 */
function mountSoundToggle() {
  const toolbar = document.querySelector('.toolbar-controls');
  if (!toolbar || document.getElementById('fun-sound-toggle')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'fun-sound-toggle';
  btn.className = 'btn-sound-pill';
  btn.setAttribute('aria-pressed', 'true');
  btn.textContent = '🔊 Sounds';
  btn.title = 'Toggle playful sound effects';
  btn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
    btn.classList.toggle('is-muted', !soundEnabled);
    btn.textContent = soundEnabled ? '🔊 Sounds' : '🔇 Muted';
    if (soundEnabled) playFunSound('chime');
  });
  toolbar.prepend(btn);
}

/**
 * 3. Floating Interactive LabBot Mascot Buddy (bottom-right corner).
 */
function mountLabBotBuddy() {
  if (document.getElementById('fun-buddy')) return;
  const wrap = document.createElement('div');
  wrap.id = 'fun-buddy';
  wrap.className = 'fun-buddy-wrap';

  const menu = document.createElement('div');
  menu.className = 'fun-buddy-menu';
  menu.hidden = true;

  const speech = document.createElement('p');
  speech.className = 'fun-buddy-speech';
  speech.textContent = BUDDY_LINES[0].msg;
  menu.appendChild(speech);

  const acts = document.createElement('div');
  acts.className = 'fun-buddy-actions';

  const confettiBtn = document.createElement('button');
  confettiBtn.type = 'button';
  confettiBtn.className = 'buddy-mini-btn';
  confettiBtn.textContent = '🎉 Confetti';
  confettiBtn.addEventListener('click', () => {
    playFunSound('chime');
    burstConfetti(window.innerWidth * 0.5, window.innerHeight * 0.4, 38);
    showCheerToast('Woohoo! Confetti party! 🎉');
  });

  const rocketBtn = document.createElement('button');
  rocketBtn.type = 'button';
  rocketBtn.className = 'buddy-mini-btn';
  rocketBtn.textContent = '🚀 Rocket!';
  rocketBtn.addEventListener('click', () => {
    launchMiniRocket();
    showCheerToast('Blast off! Keep exploring! 🚀');
  });

  const jokeBtn = document.createElement('button');
  jokeBtn.type = 'button';
  jokeBtn.className = 'buddy-mini-btn';
  jokeBtn.textContent = '🎲 Fun Fact';
  jokeBtn.addEventListener('click', () => {
    playFunSound('boing');
    const card = FUN_CARDS[Math.floor(Math.random() * FUN_CARDS.length)];
    speech.textContent = `${card.q} — ${card.a}`;
  });

  acts.append(confettiBtn, rocketBtn, jokeBtn);
  menu.appendChild(acts);

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'fun-buddy-fab';
  fab.setAttribute('aria-label', 'Click LabBot for fun surprises');
  fab.textContent = '🤖';

  let lineIdx = 0;
  fab.addEventListener('click', () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    lineIdx = (lineIdx + 1) % BUDDY_LINES.length;
    const item = BUDDY_LINES[lineIdx];
    fab.textContent = item.face;
    if (opening) {
      speech.textContent = item.msg;
      playFunSound('boing');
      const r = fab.getBoundingClientRect();
      burstConfetti(r.left + r.width / 2, r.top, 14);
    }
    fab.classList.remove('is-wiggle');
    void fab.offsetWidth;
    fab.classList.add('is-wiggle');
  });

  wrap.append(menu, fab);
  document.body.appendChild(wrap);
}

/**
 * 4. Playful Flip-Card "Quick Brain Teaser / Fun Fact" strip below the studio card.
 */
function mountFunFactStrip() {
  const studio = document.getElementById('studio');
  if (!studio || document.getElementById('fun-fact-strip')) return;

  let idx = Math.floor(Math.random() * FUN_CARDS.length);
  let flipped = false;

  const section = document.createElement('section');
  section.id = 'fun-fact-strip';
  section.className = 'fun-strip-section';

  const container = document.createElement('div');
  container.className = 'container';

  const strip = document.createElement('div');
  strip.className = 'fun-strip-card';

  const badge = document.createElement('span');
  badge.className = 'fun-strip-badge';
  badge.textContent = '✨ Mystery Flip Card';

  const flipBtn = document.createElement('button');
  flipBtn.type = 'button';
  flipBtn.className = 'fun-flip-card';

  const qText = document.createElement('span');
  qText.className = 'fun-flip-text';
  const hint = document.createElement('span');
  hint.className = 'fun-flip-hint';

  function renderCard() {
    const c = FUN_CARDS[idx];
    flipBtn.classList.toggle('is-flipped', flipped);
    qText.textContent = flipped ? c.a : c.q;
    hint.textContent = flipped ? 'Tap to see question ↺' : 'Tap to flip for the answer! 👇';
  }
  renderCard();

  flipBtn.append(qText, hint);
  flipBtn.addEventListener('click', () => {
    flipped = !flipped;
    renderCard();
    if (flipped) {
      playFunSound('chime');
      const r = flipBtn.getBoundingClientRect();
      burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 18);
    } else {
      playFunSound('pop');
    }
  });

  const rollBtn = document.createElement('button');
  rollBtn.type = 'button';
  rollBtn.className = 'fun-roll-btn';
  rollBtn.textContent = '🎲 Roll Next';
  rollBtn.addEventListener('click', () => {
    idx = (idx + 1) % FUN_CARDS.length;
    flipped = false;
    renderCard();
    playFunSound('boing');
    rollBtn.classList.remove('is-spin');
    void rollBtn.offsetWidth;
    rollBtn.classList.add('is-spin');
  });

  strip.append(badge, flipBtn, rollBtn);
  container.appendChild(strip);
  section.appendChild(container);
  studio.insertAdjacentElement('afterend', section);
}

function mountHeroStickers() {
  const artCard = document.querySelector('.hero-art-card');
  if (!artCard || artCard.querySelector('.hero-sticker')) return;

  const stickers = [
    { emoji: '🚀', label: 'Blast off into learning!', cls: 'stk-tl', rocket: true },
    { emoji: '⭐', label: 'Gold star curiosity!', cls: 'stk-tr' },
    { emoji: '🔬', label: 'Experiment time!', cls: 'stk-bl' },
    { emoji: '🎨', label: 'Learn visually!', cls: 'stk-br' },
  ];

  stickers.forEach((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hero-sticker ${s.cls}`;
    btn.setAttribute('aria-label', s.label);
    btn.title = s.label;
    btn.textContent = s.emoji;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const rect = btn.getBoundingClientRect();
      btn.classList.remove('is-popping');
      void btn.offsetWidth;
      btn.classList.add('is-popping');
      burstConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2, 18);
      if (s.rocket) launchMiniRocket();
      else playFunSound('chime');
      showCheerToast(`${s.emoji} ${s.label}`);
    });
    artCard.appendChild(btn);
  });
}

function mountCardTilt() {
  if (prefersReducedMotion()) return;
  const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if (!finePointer) return;
  document.querySelectorAll('.explore-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(700px) rotateX(${(-py * 6).toFixed(2)}deg) rotateY(${(px * 6).toFixed(2)}deg) translateY(-5px)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

function mountLogoBubbles() {
  const logo = document.querySelector('.brand-logo');
  if (!logo) return;
  const cheers = [
    'Bubbling with ideas! 🧪',
    'Ready for an experiment? ✨',
    'Curiosity level: 100%! 🚀',
    'Science & fun unlocked! 🎉',
  ];
  let idx = 0;
  logo.style.cursor = 'pointer';
  logo.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    const rect = logo.getBoundingClientRect();
    logo.classList.remove('is-wiggle');
    void logo.offsetWidth;
    logo.classList.add('is-wiggle');
    playFunSound('boing');
    burstConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2, 20);
    showCheerToast(cheers[idx % cheers.length]);
    idx += 1;
  });
}

function mountCelebrationDelegation() {
  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const unifiedBtn = target.closest('#unified-lesson-btn');
    if (unifiedBtn) {
      const r = unifiedBtn.getBoundingClientRect();
      burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 26);
      launchMiniRocket();
      return;
    }

    const doneBtn = target.closest('.uw-footer-nav .btn-teal');
    if (doneBtn && !doneBtn.classList.contains('is-completed')) {
      const r = doneBtn.getBoundingClientRect();
      playFunSound('chime');
      burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 22);
      showCheerToast('Section completed! Keep going! ⭐');
    }

    const submitAsmt = target.closest('.asmt-submit-btn');
    if (submitAsmt) {
      const r = submitAsmt.getBoundingClientRect();
      playFunSound('chime');
      burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 22);
    }
  });
}

/**
 * 5. True Interactive 3D Hero Stage (mouse/touch tilt + glare + depth parallax + double-click 360° flip!)
 */
function mountInteractive3DHero() {
  const artCard = document.querySelector('.hero-art-card');
  if (!artCard || artCard.dataset.tilt3dBound === 'true') return;
  artCard.dataset.tilt3dBound = 'true';
  artCard.classList.add('is-3d-stage');

  // Glossy cursor-following sheen overlay
  const glare = document.createElement('div');
  glare.className = 'hero-3d-glare';
  glare.setAttribute('aria-hidden', 'true');
  artCard.appendChild(glare);

  // Subtle interactive hint pill
  const hint = document.createElement('span');
  hint.className = 'hero-3d-badge';
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = '3D · Move or Double-Click!';
  artCard.appendChild(hint);

  if (prefersReducedMotion()) return;

  let targetRx = 0;
  let targetRy = 0;
  let curRx = 0;
  let curRy = 0;
  let rafId = null;
  let hovering = false;

  const animate = () => {
    curRx += (targetRx - curRx) * 0.14;
    curRy += (targetRy - curRy) * 0.14;
    artCard.style.transform = `perspective(1100px) rotateX(${curRx.toFixed(2)}deg) rotateY(${curRy.toFixed(2)}deg)`;
    if (hovering || Math.abs(targetRx - curRx) > 0.05 || Math.abs(targetRy - curRy) > 0.05) {
      rafId = requestAnimationFrame(animate);
    } else {
      artCard.style.transform = '';
      rafId = null;
    }
  };

  const applyPointer = (clientX, clientY) => {
    const rect = artCard.getBoundingClientRect();
    const px = (clientX - rect.left) / rect.width;
    const py = (clientY - rect.top) / rect.height;
    targetRy = (px - 0.5) * 22; // ±11 deg
    targetRx = -(py - 0.5) * 18; // ±9 deg
    glare.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    glare.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    glare.style.opacity = '1';
    if (!rafId) rafId = requestAnimationFrame(animate);
  };

  artCard.addEventListener('pointerenter', () => {
    hovering = true;
    artCard.classList.add('is-tilting');
  });
  artCard.addEventListener('pointermove', (e) => {
    applyPointer(e.clientX, e.clientY);
  });
  artCard.addEventListener('pointerleave', () => {
    hovering = false;
    targetRx = 0;
    targetRy = 0;
    glare.style.opacity = '0';
    artCard.classList.remove('is-tilting');
    if (!rafId) rafId = requestAnimationFrame(animate);
  });

  // Double-click for celebratory 360° 3D flip!
  artCard.addEventListener('dblclick', (e) => {
    if (e.target instanceof Element && e.target.closest('.hero-sticker')) return;
    artCard.classList.remove('is-3d-flip');
    void artCard.offsetWidth;
    artCard.classList.add('is-3d-flip');
    playFunSound('chime');
    const r = artCard.getBoundingClientRect();
    burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 28);
    showCheerToast('3D Spin! Keep exploring! ✨');
  });
}

export function initPlayfulInteractions() {
  mountSoundToggle();
  mountSparkleTrail();
  mountHeroStickers();
  mountInteractive3DHero();
  mountFunFactStrip();
  mountCardTilt();
  mountLogoBubbles();
  mountLabBotBuddy();
  mountCelebrationDelegation();
}
