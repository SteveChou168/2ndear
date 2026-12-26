(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const D = JSON.parse($('#data').textContent), L = D.lines, T = D.app;
  const [PLAY, PAUSE] = [...$('#icons').content.children].map((x) => x.outerHTML);
  const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const esc = (s) => { const e = document.createElement('i'); e.textContent = s; return e.innerHTML; };

  // The recording
  const audio = new Audio(); audio.preload = 'none'; audio.src = D.sound;
  audio.preservesPitch = true;
  const play = $('#play'), seek = $('#seek'), now = $('#now'), rows = $$('#lines li');
  let line = -1, loop = false, ready = 0, stopAt = 0;
  const total = L[L.length - 1].end + 0.55;
  const lineAt = (t) => { let i = -1; L.forEach((l, k) => { if (l.start - 0.12 <= t) i = k; }); return i; };
  function show(t) {
    const i = lineAt(t);
    now.textContent = clock(t);
    seek.value = Math.round(t * 10); seek.style.setProperty('--at', (t / total) * 100 + '%');
    if (i === line) return;
    line = i;
    rows.forEach((r, k) => { r.classList.toggle('on', k === i); if (k === i) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current'); });
  }
  function tick() {
    if (audio.paused) return;
    const t = audio.currentTime;
    if (loop && line >= 0 && t >= L[line].end + 0.2) { audio.currentTime = L[line].start; }
    else if (stopAt && t >= stopAt) { stopAt = 0; audio.pause(); }
    else show(t);
    requestAnimationFrame(tick);
  }
  let at = 0;
  function start(from, until) {
    stopAt = until || 0;
    if (from != null) at = from;
    const go = () => { if (from != null || ready === 0) audio.currentTime = at; ready = 1; };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
    if (from != null) show(from);
    const p = audio.play();
    if (p) p.catch((e) => { if (e.name !== 'AbortError') { audio.load(); ready = 0; sheet('<p>' + esc(T.lost) + '</p>', T.lost); } });
  }
  const icon = () => { play.innerHTML = audio.paused ? PLAY : PAUSE; play.setAttribute('aria-label', audio.paused ? T.play : T.pause); };
  audio.addEventListener('play', () => { icon(); requestAnimationFrame(tick); });
  audio.addEventListener('pause', () => { icon(); at = audio.currentTime; });
  audio.addEventListener('ended', () => { at = 0; ready = 0; show(0); icon(); });
  play.addEventListener('click', () => { if (audio.paused) start(null); else audio.pause(); });
  seek.addEventListener('input', () => { const t = seek.value / 10; stopAt = 0; at = t; if (audio.readyState >= 1) audio.currentTime = t; else ready = 0; show(t); });

  const SPEEDS = [1, 1.25, 1.5, 0.75], speed = $('#speed');
  speed.addEventListener('click', () => {
    const v = SPEEDS[(SPEEDS.indexOf(audio.playbackRate) + 1) % 4];
    audio.defaultPlaybackRate = audio.playbackRate = v;
    speed.textContent = (v === 1 ? '1.0' : v) + '×';
  });
  const loopb = $('#loop');
  loopb.addEventListener('click', () => { loop = !loop; stopAt = 0; loopb.setAttribute('aria-pressed', loop); loopb.textContent = loop ? T.looping : T.loop; });

  // The sheet at the bottom of the phone
  const box = $('#sheet'), inside = $('#sheetin');
  let back = null;
  function sheet(html, label) { back = document.activeElement; inside.innerHTML = html; box.setAttribute('aria-label', label); box.hidden = false; $('#app').classList.add('dim'); $('#shut').focus({ preventScroll: true }); }
  function shut() { if (box.hidden) return; box.hidden = true; $('#app').classList.remove('dim'); if (back) back.focus({ preventScroll: true }); }
  $('#shut').addEventListener('click', shut);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  $('.app').addEventListener('click', (e) => { if (!box.hidden && Date.now() - held > 400) { e.stopPropagation(); e.preventDefault(); shut(); } }, true);

  function look(raw) {
    const w = raw.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, ''), d = D.words[w];
    if (!d) return sheet('<p>' + esc(T.noWord.replace('{w}', w || raw)) + '</p>', w);
    sheet('<h4 lang="en">' + esc(d[0]) + '</h4><p class="ipa">/' + esc(d[1]) + '/ ' + esc(d[2]) + '</p>' + (d[3] ? '<p class="zh" lang="zh-Hant">' + esc(d[3]) + '</p>' : '') + '<p class="def" lang="en">' + esc(d[4]) + '</p>', d[0]);
  }
  // Which words of b are not in a, in order (longest common run of words).
  function marked(a, b) {
    const key = (s) => s.toLowerCase().replace(/[^a-z0-9']/g, ''), x = a.split(' '), y = b.split(' ');
    const m = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) m[i][j] = key(x[i]) === key(y[j]) ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
    let i = 0, j = 0, out = [];
    while (j < y.length) {
      if (i < x.length && key(x[i]) === key(y[j])) { out.push(esc(y[j])); i++; j++; }
      else if (i < x.length && m[i + 1][j] >= m[i][j + 1]) i++;
      else { out.push('<mark>' + esc(y[j]) + '</mark>'); j++; }
    }
    return out.join(' ');
  }

  let held = 0, holding = false, timer = 0, spot = null;
  rows.forEach((row, i) => {
    const say = $('.say', row);
    say.addEventListener('pointerdown', (e) => {
      const w = e.target.closest('i'); spot = [e.clientX, e.clientY]; clearTimeout(timer);
      if (w && e.button === 0) timer = setTimeout(() => { holding = true; held = Date.now(); look(w.textContent); }, 450);
    });
    say.addEventListener('pointermove', (e) => { if (spot && Math.hypot(e.clientX - spot[0], e.clientY - spot[1]) > 9) clearTimeout(timer); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => say.addEventListener(n, () => { clearTimeout(timer); if (holding) { holding = false; held = Date.now(); } }));
    say.addEventListener('contextmenu', (e) => { const w = e.target.closest('i'); if (!w) return; e.preventDefault(); clearTimeout(timer); if (box.hidden) { held = Date.now(); look(w.textContent); } });
    say.addEventListener('click', () => { if (Date.now() - held < 400) return; start(L[i].start); });
    $('.fix', row).addEventListener('click', () => sheet('<h4>' + esc(T.fixed) + '</h4><p class="lab">' + esc(T.was) + '</p><p lang="en">' + esc(L[i].text) + '</p><p class="lab">' + esc(T.now) + '</p><p class="new" lang="en">' + marked(L[i].text, L[i].whisper) + '</p>', T.fixed));
  });

  $('#find').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase(); let n = 0;
    rows.forEach((r, i) => { const hit = !q || L[i].whisper.toLowerCase().includes(q); r.hidden = !hit; n += hit; $$('i', r).forEach((w) => w.classList.toggle('hit', !!q && q.split(/\s+/).some((k) => w.textContent.toLowerCase().includes(k)))); });
    $('#none').hidden = n > 0;
  });

  // Three questions
  $$('.ask fieldset').forEach((f) => {
    const k = +f.dataset.line, say = $('output', f);
    f.addEventListener('change', (e) => { const ok = e.target.value === f.dataset.ok; f.dataset.state = ok ? 'yes' : 'no'; say.textContent = ok ? D.right : D.wrong; });
    $('button', f).addEventListener('click', () => start(L[k].start, L[k].end + 0.25));
  });

  // The teleprompter film plays while it is on screen, unless somebody stopped it.
  const film = $('#film'), filmb = $('#filmstop');
  let still = matchMedia('(prefers-reduced-motion: reduce)').matches, seen = false;
  const run = () => { if (seen && !still) film.play().catch(() => {}); else film.pause(); filmb.textContent = still ? D.go : D.stop; };
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; run(); }, { threshold: 0.35 }).observe(film);
  filmb.addEventListener('click', () => { still = !still; run(); });

  // Export formats
  const tabs = $$('.paper__tabs button'), texts = $$('.paper pre'), copy = $('#copy');
  tabs.forEach((b) => b.addEventListener('click', () => { tabs.forEach((x) => x.setAttribute('aria-pressed', x === b)); texts.forEach((t) => { t.hidden = t.dataset.kind !== b.dataset.kind; }); copy.textContent = D.copy; }));
  copy.addEventListener('click', () => {
    const t = texts.find((x) => !x.hidden);
    const done = () => { copy.textContent = D.copied; setTimeout(() => { copy.textContent = D.copy; }, 1800); };
    const pick = () => { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
    if (navigator.clipboard) navigator.clipboard.writeText(t.textContent).then(done, pick); else pick();
  });

  // Phone menu and download bar
  $$('.menu, .langs').forEach((menu) => {
    $$('a', menu).forEach((x) => x.addEventListener('click', () => { menu.open = false; }));
    document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); } });
  });
  const dock = $('.dock'), inView = new Set();
  const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target))); dock.classList.toggle('up', !inView.size); });
  [$('.hero__get'), $('#replay .phone'), $('#end'), $('footer')].forEach((x) => io.observe(x));
  $('#len').textContent = clock(total);
  seek.max = Math.round(total * 10);
})();
