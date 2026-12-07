/* =========================================================
   MODULE 0 — helpers
   ========================================================= */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const UI = { locked: false };     
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
};

const Deck = (() => {
  const slides = $$('.slide');
  const dotsBox = $('#dots');
  const counter = $('#counter');
  const bar = $('#progressBar');
  const progress = $('.progress');
  const prevBtn = $('#prevBtn');
  const nextBtn = $('#nextBtn');
  let cur = -1;
  let lastWheel = 0;


  const dots = slides.map((s, i) => {
    const b = document.createElement('button');
    b.className = 'dot';
    b.setAttribute('aria-label', `Go to slide ${i + 1}: ${s.dataset.title}`);
    b.title = s.dataset.title;
    b.addEventListener('click', () => go(i));
    dotsBox.appendChild(b);
    return b;
  });

  // Assign stagger index to animated elements
  slides.forEach(s => $$('[data-anim]', s).forEach((el, i) => el.style.setProperty('--i', Math.min(i, 12))));

  function animateCounters(slide) {
    $$('[data-count]', slide).forEach(el => {
      const end = +el.dataset.count, suf = el.dataset.suffix || '';
      if (reduceMotion) { el.textContent = end + suf; return; }
      const dur = 1400; let t0 = null;
      const tick = t => {
        if (t0 === null) t0 = t;
        const p = Math.min((t - t0) / dur, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf;
        if (p < 1) requestAnimationFrame(tick);
      };
      el.textContent = '0' + suf;
      setTimeout(() => requestAnimationFrame(tick), 350);
    });
  }

  function show(n) {
    if (n < 0 || n >= slides.length || n === cur) return;
    slides.forEach((s, i) => {
      s.classList.toggle('active', i === n);
      s.classList.toggle('past', i < n);
      s.setAttribute('aria-hidden', i === n ? 'false' : 'true');
      if (i === n) s.removeAttribute('inert'); else s.setAttribute('inert', '');
    });
    dots.forEach((d, i) => d.setAttribute('aria-current', i === n ? 'true' : 'false'));
    cur = n;
    slides[n].scrollTop = 0;
    counter.textContent = `${n + 1} / ${slides.length}`;
    const pct = ((n + 1) / slides.length) * 100;
    bar.style.width = pct + '%';
    progress.setAttribute('aria-valuenow', Math.round(pct));
    prevBtn.disabled = n === 0;
    nextBtn.disabled = n === slides.length - 1;
    animateCounters(slides[n]);
    document.dispatchEvent(new CustomEvent('slidechange', { detail: n }));
    try { history.replaceState(null, '', '#' + (n + 1)); } catch (e) { /* ignore */ }
  }

  const go = n => show(n);
  const next = () => show(cur + 1);
  const prev = () => show(cur - 1);

  // Buttons
  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    const t = b.dataset.go;
    if (t === 'next') next();
    else if (t === 'first') show(0);
    else if (t === 'quiz') { show(8); document.dispatchEvent(new Event('quizrestart')); }
  });

  // Keyboard
  document.addEventListener('keydown', e => {
    if (UI.locked || e.altKey || e.ctrlKey || e.metaKey) return;
    const scrollable = slides[cur].scrollHeight > slides[cur].clientHeight + 2;
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': next(); break;
      case 'ArrowLeft': case 'PageUp': prev(); break;
      case 'ArrowDown': if (!scrollable) { e.preventDefault(); next(); } break;
      case 'ArrowUp': if (!scrollable) { e.preventDefault(); prev(); } break;
      case ' ': if (!e.target.closest('button, a, input, [role="button"]')) { e.preventDefault(); next(); } break;
      case 'Home': show(0); break;
      case 'End': show(slides.length - 1); break;
      case 'f': case 'F': Fullscreen.toggle(); break;
    }
  });

  // Mouse wheel (lets tall slides scroll first)
  window.addEventListener('wheel', e => {
    if (UI.locked || Math.abs(e.deltaY) < 25) return;
    const s = slides[cur];
    if (s.scrollHeight > s.clientHeight + 2) {
      const atTop = s.scrollTop <= 0;
      const atBottom = s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
      if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) return;
    }
    const now = Date.now();
    if (now - lastWheel < 800) return;
    lastWheel = now;
    e.deltaY > 0 ? next() : prev();
  }, { passive: true });

  // Touch swipe
  let sx = 0, sy = 0, skipSwipe = false;
  window.addEventListener('touchstart', e => {
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    // a sideways drag on the scrollable timeline must scroll it, not change the slide
    skipSwipe = UI.locked || !!e.target.closest('.timeline');
  }, { passive: true });
  window.addEventListener('touchend', e => {
    if (skipSwipe) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) dx < 0 ? next() : prev();
  }, { passive: true });

  // Start (supports #3 style links)
  const startAt = parseInt(location.hash.replace('#', ''), 10);
  show(startAt >= 1 && startAt <= slides.length ? startAt - 1 : 0);

  return { go, next, prev, get current() { return cur; } };
})();

/* =========================================================
   MODULE 2 — Theme + Fullscreen
   ========================================================= */
(() => {
  const btn = $('#themeBtn');
  const root = document.documentElement;
  function apply(theme) {
    root.dataset.theme = theme;
    btn.textContent = theme === 'dark' ? '🌙' : '☀️';
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    store.set('sof-theme', theme);
    document.dispatchEvent(new Event('themechange'));
  }
  apply(store.get('sof-theme') === 'light' ? 'light' : 'dark');
  btn.addEventListener('click', () => apply(root.dataset.theme === 'dark' ? 'light' : 'dark'));
})();

const Fullscreen = (() => {
  const btn = $('#fsBtn');
  const el = document.documentElement;
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function toggle() {
    try {
      if (!isFs()) (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el);
      else (document.exitFullscreen || document.webkitExitFullscreen || (() => {})).call(document);
    } catch (e) { /* fullscreen not allowed */ }
  }
  function sync() {
    btn.textContent = isFs() ? '🡼' : '⛶';
    btn.setAttribute('aria-label', isFs() ? 'Exit fullscreen' : 'Enter fullscreen');
  }
  // iPhone Safari has no Fullscreen API: hide the button instead of showing one that does nothing
  if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) btn.hidden = true;
  btn.addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  return { toggle };
})();

/* =========================================================
   MODULE 3 — Animated particle background (canvas)
   ========================================================= */
(() => {
  const cv = $('#bg-canvas');
  const ctx = cv.getContext('2d');
  let w, h, dpr, parts = [], color = '120,190,255', running = true;

  function readColor() { color = getComputedStyle(document.documentElement).getPropertyValue('--particle').trim() || color; }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = cv.width = innerWidth * dpr; h = cv.height = innerHeight * dpr;
    const count = Math.min(85, Math.floor((innerWidth * innerHeight) / 17000));
    parts = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - .5) * .35 * dpr, vy: (Math.random() - .5) * .35 * dpr,
      r: (Math.random() * 1.6 + .6) * dpr
    }));
    draw();
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    const maxD = 130 * dpr;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!reduceMotion) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fillStyle = `rgba(${color},.8)`; ctx.fill();
      for (let j = i + 1; j < parts.length; j++) {
        const q = parts[j], dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
        if (d < maxD) {
          ctx.strokeStyle = `rgba(${color},${(1 - d / maxD) * .25})`;
          ctx.lineWidth = dpr * .8;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
      }
    }
  }
  function loop() { if (running && !reduceMotion) { draw(); requestAnimationFrame(loop); } }

  readColor(); resize(); loop();
  addEventListener('resize', resize);
  document.addEventListener('themechange', () => { readColor(); draw(); });
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) loop();
  });
})();

/* =========================================================
   MODULE 4 — Smart classroom demo
   ========================================================= */
(() => {
  const modes = {
    focus:   { name: 'FOCUS MODE',        color: '#38bdf8', light: '5000 K cool white', temp: '21 °C', air: 'Fresh-air boost' },
    relax:   { name: 'RELAX MODE',        color: '#fbbf24', light: '3000 K warm white', temp: '23 °C', air: 'Gentle circulation' },
    present: { name: 'PRESENTATION MODE', color: '#a78bfa', light: '3500 K, dimmed rear', temp: '22 °C', air: 'Standard flow' }
  };
  const room = $('#room');
  $$('[data-mode]', room).forEach(btn => btn.addEventListener('click', () => {
    const m = modes[btn.dataset.mode];
    $$('[data-mode]', room).forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    room.style.setProperty('--room', m.color);
    $('#roomScreen').textContent = m.name;
    $('#roLight').textContent = m.light;
    $('#roTemp').textContent = m.temp;
    $('#roAir').textContent = m.air;
  }));
})();

/* =========================================================
   MODULE 5 — Timeline
   ========================================================= */
(() => {
  const data = [
    { year: '1800s', icon: '📜', title: 'The one-room schoolhouse', text: 'Students of all ages learn together from one teacher. Slates, chalk and memorization are the main tools of learning.' },
    { year: '1900s', icon: '🏭', title: 'The industrial classroom', text: 'Rows of desks, bells and standard curricula prepare large numbers of students for factory-age work.' },
    { year: '1990s', icon: '🖥️', title: 'Computers arrive', text: 'Computer labs and the first school internet connections open the door to digital skills and global information.' },
    { year: '2010s', icon: '📱', title: 'Mobile and online learning', text: 'Tablets, video lessons and learning platforms make education available anywhere, at any time.' },
    { year: '2020s', icon: '🤖', title: 'AI and hybrid learning', text: 'Remote and in-person learning blend together, while AI assistants begin to personalize practice and feedback.' },
    { year: '2035', icon: '🥽', title: 'Immersive learning', text: 'VR and AR labs let students explore history, science and art through experience, not just by reading about them.' },
    { year: '2050', icon: '🌟', title: 'Personalized lifelong learning', text: 'Learning is borderless and tailored to each person, with human mentors and intelligent tools supporting a lifetime of growth.' }
  ];
  const box = $('#tlPoints'), detail = $('#tlDetail'), fill = $('#tlFill');
  const btns = data.map((d, i) => {
    const b = document.createElement('button');
    b.className = 'tl-point';
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', `${d.year}: ${d.title}`);
    b.innerHTML = `<span class="tl-point__dot" aria-hidden="true">${d.icon}</span><span class="tl-point__year">${d.year}</span>`;
    b.addEventListener('click', () => { select(i); b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); });
    box.appendChild(b);
    return b;
  });
  function select(i, animate = true) {
    btns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    fill.style.width = (i / (data.length - 1)) * (100 - 100 / data.length) + '%';
    const d = data[i];
    detail.innerHTML = `<span class="eyebrow">${d.year}</span><h3>${d.title}</h3><p>${d.text}</p>`;
    if (animate) { detail.classList.remove('swap'); void detail.offsetWidth; detail.classList.add('swap'); }
  }
  select(0, false);
})();

/* =========================================================
   MODULE 6 — Flip cards
   ========================================================= */
(() => {
  $$('.flip').forEach(card => {
    const front = $('.flip__front', card), back = $('.flip__back', card);
    const sync = () => {                     // screen readers only see the visible face
      const on = card.getAttribute('aria-pressed') === 'true';
      front.setAttribute('aria-hidden', String(on));
      back.setAttribute('aria-hidden', String(!on));
    };
    sync();
    card.addEventListener('click', () => {
      card.setAttribute('aria-pressed', String(card.getAttribute('aria-pressed') !== 'true'));
      sync();
    });
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    });
  });
})();

/* =========================================================
   MODULE 6b — Expandable method cards
   ========================================================= */
(() => {
  $$('.method').forEach(card => {
    const label = $('.method__toggle', card);
    card.addEventListener('click', () => {
      const on = card.getAttribute('aria-expanded') !== 'true';
      card.setAttribute('aria-expanded', String(on));
      label.textContent = on ? 'Hide example −' : 'Show example +';
    });
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    });
  });
})();

/* =========================================================
   MODULE 7 — Quiz
   ========================================================= */
(() => {
  const QUESTIONS = [
    { q: 'Which technology adapts lessons to each student\'s pace and level?',
      o: ['Printed workbooks', 'Adaptive learning software', 'Chalkboards', 'Fixed timetables'], a: 1,
      e: 'Adaptive learning software uses data about what a student knows to adjust content and difficulty.' },
    { q: 'In a "flipped classroom", where do students first meet new content?',
      o: ['Only during exams', 'In the school cafeteria', 'At home, through videos or readings', 'In a VR headset'], a: 2,
      e: 'Theory is studied at home so class time can be used for discussion, practice and personal help.' },
    { q: 'What does the term "digital divide" describe?',
      o: ['The gap between people who have and don\'t have access to technology', 'A broken computer screen', 'Splitting a class into two groups', 'A new coding language'], a: 0,
      e: 'The digital divide is the inequality in access to devices, internet and digital skills.' },
    { q: 'Which practice best protects student data privacy?',
      o: ['Sharing data with any company', 'Using one simple password for all', 'Keeping all data forever', 'Collecting only necessary data and encrypting it'], a: 3,
      e: 'Data minimization plus encryption reduces risk if a system is ever attacked or misused.' },
    { q: 'What does PBL stand for in modern education?',
      o: ['Private Book Library', 'Project-Based Learning', 'Personal Battery Level', 'Progressive Blackboard Lessons'], a: 1,
      e: 'In project-based learning, students gain knowledge by working on real, meaningful problems.' }
  ];
  const el = {
    main: $('#quizMain'), res: $('#qResult'), num: $('#qNum'), score: $('#qScore'), bar: $('#qBar'),
    text: $('#qText'), opts: $('#qOpts'), fb: $('#qFeedback'), next: $('#qNext'),
    rScore: $('#rScore'), rTitle: $('#rTitle'), rText: $('#rText')
  };
  let i = 0, score = 0, answered = false;

  function render() {
    const Q = QUESTIONS[i];
    answered = false;
    el.num.textContent = `Question ${i + 1} / ${QUESTIONS.length}`;
    el.score.textContent = `Score: ${score}`;
    el.bar.style.width = (i / QUESTIONS.length) * 100 + '%';
    el.text.textContent = Q.q;
    el.fb.innerHTML = '';
    el.next.hidden = true;
    el.opts.innerHTML = '';
    Q.o.forEach((txt, k) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.innerHTML = `<b aria-hidden="true">${'ABCD'[k]}</b><span></span>`;
      b.lastChild.textContent = txt;
      b.addEventListener('click', () => choose(k, b));
      el.opts.appendChild(b);
    });
  }
  function choose(k, btn) {
    if (answered) return;
    answered = true;
    const Q = QUESTIONS[i], ok = k === Q.a;
    if (ok) score++;
    $$('.opt', el.opts).forEach((b, idx) => {
      b.disabled = true;
      if (idx === Q.a) b.classList.add('correct');
      else if (b === btn) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    el.score.textContent = `Score: ${score}`;
    el.fb.innerHTML = ok ? `<strong class="ok">Correct!</strong> ` : `<strong class="bad">Not quite.</strong> `;
    el.fb.append(Q.e);
    el.bar.style.width = ((i + 1) / QUESTIONS.length) * 100 + '%';
    el.next.textContent = i === QUESTIONS.length - 1 ? 'See results →' : 'Next question →';
    el.next.hidden = false;
    el.next.focus({ preventScroll: true });
  }
  function finish() {
    el.main.hidden = true; el.res.hidden = false;
    el.rScore.textContent = `${score} / ${QUESTIONS.length}`;
    const pct = score / QUESTIONS.length;
    if (pct === 1)      { el.rTitle.textContent = '🏆 Future-ready!';        el.rText.textContent = 'Perfect score. You really know the school of the future.'; }
    else if (pct >= .6) { el.rTitle.textContent = '🚀 Great job!';           el.rText.textContent = 'You have a solid understanding of the topic. One more try for a perfect score?'; }
    else                { el.rTitle.textContent = '📚 Keep exploring!';      el.rText.textContent = 'Revisit the slides and try again. You will get there!'; }
  }
  function restart() {
    i = 0; score = 0;
    el.res.hidden = true; el.main.hidden = false;
    render();
  }
  el.next.addEventListener('click', () => { if (i < QUESTIONS.length - 1) { i++; render(); } else finish(); });
  $('#qRestart').addEventListener('click', restart);
  document.addEventListener('quizrestart', restart);
  render();
})();

/* =========================================================
   MODULE 8 — Slide overview dialog
   ========================================================= */
(() => {
  const ov = $('#overview'), list = $('#ovList'), openBtn = $('#menuBtn'), closeBtn = $('#ovClose');
  let opener = null;
  const items = $$('.slide').map((s, i) => {
    const b = document.createElement('button');
    b.className = 'ov-item';
    b.innerHTML = '<span class="ov-item__n"></span><span class="ov-item__t"></span>';
    $('.ov-item__n', b).textContent = String(i + 1).padStart(2, '0');
    $('.ov-item__t', b).textContent = s.dataset.title;
    b.addEventListener('click', () => { close(); Deck.go(i); });
    list.appendChild(b);
    return b;
  });
  function open() {
    opener = document.activeElement;
    ov.hidden = false; UI.locked = true;
    items.forEach((b, i) => b.classList.toggle('current', i === Deck.current));
    items[Deck.current].focus();
  }
  function close() {
    ov.hidden = true; UI.locked = false;
    if (opener) opener.focus();
  }
  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  document.addEventListener('keydown', e => {
    if (ov.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') {                    // keep focus inside the dialog
      const f = [closeBtn, ...items];
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();


