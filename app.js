(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = t => t * t * (3 - 2 * t);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover)').matches;

  /* ---- Tower geometry, as fractions of the 16:9 render ---- */
  const FLOORS = 21;
  const TOP = 0.1438, BOTTOM = 0.866;
  const FH = (BOTTOM - TOP) / FLOORS;
  const floorTop = f => TOP + (FLOORS - f) * FH;

  /* ---- Demo data ---- */
  const HOMES = [
    { id: 'A', type: 1, name: '3 BHK', side: 'city side, north-west corner', area: 1480, balc: 190, x: 0, y: 0, fx: false, fy: false },
    { id: 'B', type: 1, name: '3 BHK', side: 'city side, north-east corner', area: 1480, balc: 190, x: 140, y: 0, fx: true, fy: false },
    { id: 'C', type: 2, name: '3 BHK with study', side: 'garden side, south-east corner', area: 1550, balc: 210, x: 140, y: 100, fx: true, fy: true },
    { id: 'D', type: 2, name: '3 BHK with study', side: 'garden side, south-west corner', area: 1550, balc: 210, x: 0, y: 100, fx: false, fy: true },
  ];
  const SOLD = {};
  (() => {
    let s = 20261;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let f = 1; f <= FLOORS; f++) SOLD[f] = HOMES.map(() => rnd() < 0.38);
    SOLD[19] = [false, true, false, false];
  })();
  const openCount = f => SOLD[f].filter(x => !x).length;

  const ROOMS = [
    ['Balcony', 0, 0, 48, 8, 1], ['Living and dining', 0, 8, 48, 30], ['Kitchen', 48, 8, 22, 20],
    ['Passage', 48, 28, 22, 10], ['Balcony', 70, 0, 30, 8, 1], ['Main bedroom', 70, 8, 30, 22],
    ['Bath', 70, 30, 14, 8], ['Wardrobe', 84, 30, 16, 8], ['Bedroom 2', 0, 38, 26, 32],
    ['Bath', 26, 38, 12, 14], ['Store', 26, 52, 12, 18], ['Bedroom 3', 38, 38, 28, 32],
    ['Bath', 66, 38, 14, 14], ['Entry', 66, 52, 14, 18],
  ];
  const EXTRA = {
    1: [['Family lounge', 80, 38, 20, 32]],
    2: [['Study', 80, 38, 20, 19], ['Staff room', 80, 57, 20, 13]],
  };
  const roomsFor = h => ROOMS.concat(EXTRA[h.type]).map(([n, x, y, w, hh, out]) => ({
    n, w, h: hh, out: !!out,
    x: h.fx ? 100 - x - w : x,
    y: h.fy ? 70 - y - hh : y,
  }));

  /* ---- Elements ---- */
  const stage = $('#stage'), flight = $('#flight');
  const sceneTower = $('#sceneTower'), sceneAerial = $('#sceneAerial'), sceneClouds = $('#sceneClouds');
  const imgRise = $('#imgRise'), imgTower = $('#imgTower');
  const bands = $('#bands'), riseLine = $('#riseLine'), riseCount = $('#riseCount'), floorTag = $('#floorTag');
  const hero = $('#hero'), hint = $('#scrollHint'), capAerial = $('#capAerial'), capRise = $('#capRise');
  const picker = $('#picker');
  const views = { home: $('#viewHome'), plate: $('#viewPlate'), unit: $('#viewUnit') };

  let sel = 19, home = HOMES[0], view = 'flight', zooming = false, live = false;

  /* ---- Fit the 16:9 renders like object-fit: cover, so floor bands stay aligned ---- */
  function fit() {
    const W = stage.clientWidth, H = stage.clientHeight;
    const s = Math.max(W / 16, H / 9), w = 16 * s, h = 9 * s;
    // On phones the picker panel covers the bottom of the screen, so the tower
    // render is drawn smaller and pinned to the top to keep every floor tappable.
    const phone = W < 820 && H > W;
    const th = phone ? Math.max(H * 0.8, W * 9 / 16) : h, tw = th * 16 / 9;
    for (const el of $$('.fit')) {
      const t = phone && sceneTower.contains(el);
      el.style.width = (t ? tw : w) + 'px'; el.style.height = (t ? th : h) + 'px';
      el.style.left = (W - (t ? tw : w)) / 2 + 'px'; el.style.top = (t ? 0 : (H - h) / 2) + 'px';
    }
  }

  /* ---- Floor bands ---- */
  for (let f = FLOORS; f >= 1; f--) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'band'; b.dataset.f = f;
    b.style.top = floorTop(f) * 100 + '%'; b.style.height = FH * 100 + '%';
    b.setAttribute('aria-label', `Floor ${f}, ${openCount(f)} of 4 homes available`);
    b.addEventListener('pointerenter', () => { if (canHover) setFloor(f); });
    b.addEventListener('focus', () => setFloor(f));
    b.addEventListener('click', () => { if (f === sel) enterHome(); else setFloor(f); });
    bands.append(b);
  }

  function setFloor(f) {
    sel = f;
    for (const b of $$('.band', bands)) b.classList.toggle('on', live && +b.dataset.f === f);
    floorTag.textContent = 'Floor ' + f;
    floorTag.style.top = (floorTop(f) + FH / 2) * 100 + '%';
    floorTag.classList.toggle('on', live);
    const n = openCount(f);
    $('#pickNum').textContent = f;
    $('#pickAvail').textContent = n ? `${n} of 4 homes available` : 'All four homes are sold';
    $('#pickMeta').textContent = `About ${Math.round(f * 3.2 + 2)} m above the street`;
    $('#pickEnter').textContent = 'Step inside floor ' + f;
  }
  $('#pickEnter').addEventListener('click', enterHome);
  if (!canHover) $('#pickerHelp').textContent = 'Tap a floor on the tower, then step inside.';

  /* ---- Scroll-driven flight ---- */
  function progress() {
    const max = flight.offsetHeight - innerHeight;
    return clamp((scrollY - flight.offsetTop) / max);
  }
  function show(el, o) {
    el.style.opacity = o;
    el.style.visibility = o <= 0.001 ? 'hidden' : 'visible';
  }
  function update() {
    ticking = false;
    const p = progress();

    show(hero, 1 - seg(p, 0, 0.07));
    show(hint, 1 - seg(p, 0, 0.04));

    const c = ease(seg(p, 0, 0.24));
    sceneClouds.style.transform = `scale(${1 + 2.4 * c})`;
    show(sceneClouds, 1 - seg(p, 0.09, 0.24));

    const a = seg(p, 0.04, 0.47);
    sceneAerial.style.transform = `scale(${1 + 1.5 * a * a})`;
    show(sceneAerial, 1 - seg(p, 0.4, 0.5));
    show(capAerial, seg(p, 0.2, 0.26) * (1 - seg(p, 0.35, 0.41)));

    if (!zooming) sceneTower.style.transform = `scale(${1.14 - 0.14 * ease(seg(p, 0.4, 0.62))})`;

    const r = seg(p, 0.48, 0.78);
    const R = 0.885 - r * (0.885 - 0.03);
    const mask = `linear-gradient(to bottom, transparent ${R * 100}%, #000 ${R * 100 + 1.2}%)`;
    imgRise.style.maskImage = mask; imgRise.style.webkitMaskImage = mask;
    riseLine.style.top = R * 100 + '%';
    riseLine.style.opacity = r > 0 && r < 1 ? 1 : 0;
    const fl = Math.ceil((BOTTOM - R) / FH);
    riseCount.textContent = fl > FLOORS ? 'Roof terrace' : 'Floor ' + clamp(fl, 1, FLOORS);
    show(capRise, seg(p, 0.5, 0.56) * (1 - seg(p, 0.73, 0.79)));
    imgTower.style.opacity = seg(p, 0.78, 0.82);

    const k = seg(p, 0.83, 0.89);
    picker.style.opacity = k;
    picker.classList.toggle('on', k > 0);
    const nowLive = p > 0.86;
    if (nowLive !== live) {
      live = nowLive;
      bands.classList.toggle('live', live);
      for (const b of $$('.band', bands)) b.tabIndex = live ? 0 : -1;
      setFloor(sel);
    }
  }
  let ticking = false;
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', () => { fit(); queue(); });

  /* ---- Views ---- */
  function setView(v) {
    view = v;
    document.body.classList.toggle('locked', v !== 'flight');
    for (const [name, el] of Object.entries(views)) {
      if (name === v) {
        el.hidden = false;
        void el.offsetWidth;
        el.classList.add('on');
        const back = $('[data-back]', el);
        if (back) back.focus({ preventScroll: true });
      } else if (!el.hidden) {
        el.classList.remove('on');
        setTimeout(() => { if (!el.classList.contains('on')) el.hidden = true; }, reduced ? 0 : 500);
      }
    }
  }
  function back() {
    if (view === 'unit') setView('plate');
    else if (view === 'plate') setView('home');
    else if (view === 'home') { setView('flight'); const b = $(`.band[data-f="${sel}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  for (const b of $$('[data-back]')) b.addEventListener('click', back);
  addEventListener('keydown', e => { if (e.key === 'Escape' && view !== 'flight' && !$('#bookDlg').open) back(); });

  /* ---- Fly into a home ---- */
  function enterHome() {
    if (view !== 'flight' || zooming) return;
    const firstOpen = SOLD[sel].findIndex(x => !x);
    home = HOMES[firstOpen < 0 ? 0 : firstOpen];
    $('#homeTitle').textContent = `Floor ${sel}, home ${home.id}`;
    $('#homeSub').textContent = `Living room, about ${Math.round(sel * 3.2 + 2)} m above the street`;
    $('#toPlate').textContent = 'See the four homes on floor ' + sel;
    $('#dusk').value = 0; setDusk();
    if (reduced) { setView('home'); return; }
    zooming = true;
    const r = bands.getBoundingClientRect();
    const ox = r.left + r.width / 2, oy = r.top + (floorTop(sel) + FH / 2) * r.height;
    sceneTower.style.transformOrigin = `${ox}px ${oy}px`;
    sceneTower.style.transition = 'transform 1s cubic-bezier(.6, 0, .9, .5)';
    sceneTower.style.transform = 'scale(9)';
    picker.style.opacity = 0;
    setTimeout(() => setView('home'), 480);
    setTimeout(() => {
      sceneTower.style.transition = ''; sceneTower.style.transformOrigin = '';
      zooming = false; update();
    }, 1150);
  }

  /* ---- Evening slider ---- */
  const dusk = $('#dusk'), roomNight = $('#roomNight'), room = $('#room');
  function setDusk() {
    const t = dusk.value / 100;
    roomNight.style.opacity = ease(seg(t, 0.08, 0.92));
    const m = Math.round(17 * 60 + 10 + t * 90);
    $('#clock').textContent = `${Math.floor(m / 60) - 12}:${String(m % 60).padStart(2, '0')} pm`;
    $('#duskNote').textContent =
      t < 0.3 ? 'The sun sits just above the city, straight ahead of the sofa.'
      : t < 0.65 ? 'Blue hour. The sky holds its colour for about twenty minutes.'
      : `The city lights come on below floor ${sel}.`;
  }
  dusk.addEventListener('input', setDusk);
  views.home.addEventListener('pointermove', e => {
    if (reduced || e.pointerType === 'touch') return;
    const dx = e.clientX / innerWidth - 0.5, dy = e.clientY / innerHeight - 0.5;
    room.style.transform = `translate(${-dx * 2.4}%, ${-dy * 2.4}%)`;
  });

  /* ---- Floor plate ---- */
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = n => n.toLocaleString('en-IN');
  $('#toPlate').addEventListener('click', () => { buildPlate(); setView('plate'); });

  function buildPlate() {
    $('#plateTitle').textContent = 'Floor ' + sel;
    let svg = `<svg xmlns="${NS}" viewBox="-4 -4 248 178" role="group" aria-label="Plan of floor ${sel}">` +
      `<rect class="plate-core" x="102" y="0" width="36" height="170"/>` +
      `<rect class="plate-core" x="30" y="72" width="180" height="26"/>` +
      `<text class="plate-note" x="120" y="87">Lift lobby</text>` +
      `<text class="plate-note" x="120" y="36">Lifts</text><text class="plate-note" x="120" y="136">Stairs</text>`;
    HOMES.forEach((h, i) => {
      const sold = SOLD[sel][i];
      svg += `<g class="plate-unit${sold ? ' sold' : ''}" data-i="${i}" transform="translate(${h.x} ${h.y})"` +
        (sold ? ` aria-label="Home ${h.id}, sold"` : ` tabindex="0" role="button" aria-label="Home ${h.id}, ${h.name}, ${fmt(h.area)} square feet, available"`) + '>' +
        `<rect class="fill" width="100" height="70"/>` +
        roomsFor(h).map(r => `<rect class="wall" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`).join('') +
        `<rect class="wall" width="100" height="70" style="stroke-width:1.2"/>` +
        `<text x="50" y="${h.fy ? 22 : 58}">${h.id}</text></g>`;
    });
    $('#plateWrap').innerHTML = svg + '</svg>';

    const list = $('#homeList'); list.innerHTML = '';
    HOMES.forEach((h, i) => {
      const sold = SOLD[sel][i];
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" class="home-row" data-i="${i}"${sold ? ' disabled' : ''}>` +
        `<b>${h.id}</b><span>${h.name}<small>${h.side}, ${fmt(h.area)} sq ft</small></span>` +
        `<em>${sold ? 'Sold' : 'Open the plan'}</em></button>`;
      list.append(li);
    });
    for (const el of $$('.plate-unit, .home-row', views.plate)) {
      const i = +el.dataset.i;
      if (SOLD[sel][i]) continue;
      const hot = on => () => $$(`[data-i="${i}"]`, views.plate).forEach(x => x.classList.toggle('hot', on));
      el.addEventListener('pointerenter', hot(true));
      el.addEventListener('pointerleave', hot(false));
      el.addEventListener('click', () => openUnit(i));
      el.addEventListener('keydown', e => { if (el.tagName !== 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openUnit(i); } });
    }
  }

  /* ---- Unit plan ---- */
  function planSVG(h, bare) {
    const ink = '#10142b', F = 'Figtree, Arial, sans-serif';
    let s = bare
      ? `<svg xmlns="${NS}" viewBox="-2 -2 104 74" role="img" aria-label="Plan of the ${h.name} home">`
      : `<svg xmlns="${NS}" viewBox="-5 -5 142 80" role="img" aria-label="Plan of home ${h.id}">` +
        `<rect x="-5" y="-5" width="142" height="80" fill="#f6efe4"/>`;
    for (const r of roomsFor(h)) {
      s += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.out ? '#e9dcc6' : '#fffdf8'}" stroke="${ink}" stroke-width="${r.out ? 0.35 : 0.7}"${r.out ? ' stroke-dasharray="1.4 1"' : ''}/>`;
      const small = r.w < 18;
      s += `<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 0.8}" text-anchor="middle" font-family="${F}" font-size="${small ? 1.9 : 2.5}" fill="${ink}">${r.n}</text>`;
    }
    s += `<rect x="0" y="${h.fy ? 0 : 8}" width="100" height="62" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
    if (bare) return s + '</svg>';
    // key plan
    const kx = 108, ky = 0, k = 0.1;
    s += `<rect x="${kx + 10.2}" y="${ky}" width="3.6" height="17" fill="#d9ccb6"/><rect x="${kx + 3}" y="${ky + 7.2}" width="18" height="2.6" fill="#d9ccb6"/>`;
    for (const o of HOMES) s += `<rect x="${kx + o.x * k}" y="${ky + o.y * k}" width="10" height="7" fill="${o === h ? '#f0a868' : 'none'}" stroke="${ink}" stroke-width=".3"/>`;
    s += `<text x="${kx}" y="${ky + 22}" font-family="${F}" font-size="2.3" font-weight="600" fill="${ink}">Home ${h.id}, floor ${sel}</text>` +
      `<text x="${kx}" y="${ky + 25.6}" font-family="${F}" font-size="2" fill="${ink}">${h.name}</text>` +
      `<text x="${kx}" y="${ky + 28.8}" font-family="${F}" font-size="2" fill="${ink}">${fmt(h.area)} sq ft carpet area</text>` +
      `<text x="${kx}" y="68" font-family="${F}" font-size="1.7" fill="#6a6470">Saanjh Residences</text>` +
      `<text x="${kx}" y="70.6" font-family="${F}" font-size="1.7" fill="#6a6470">Indicative, not to scale</text>`;
    return s + '</svg>';
  }
  function openUnit(i) {
    home = HOMES[i];
    $('#unitBack').textContent = 'Back to floor ' + sel;
    $('#unitTitle').textContent = 'Home ' + home.id;
    $('#unitSub').textContent = `${home.name}, ${home.side}, floor ${sel}`;
    $('#unitArea').textContent = fmt(home.area) + ' sq ft';
    $('#unitBalc').textContent = home.balc + ' sq ft';
    $('#sheet').innerHTML = planSVG(home);
    setView('unit');
  }
  $('#dlPlan').addEventListener('click', () => {
    const blob = new Blob([planSVG(home)], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `saanjh-floor-${sel}-home-${home.id}-plan.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  /* ---- Booking ---- */
  const dlg = $('#bookDlg'), form = $('#bookForm'), done = $('#bookDone');
  for (const b of $$('[data-book]')) b.addEventListener('click', () => {
    form.reset(); form.hidden = false; done.hidden = true;
    $('#bookFor').textContent = view === 'unit'
      ? `For home ${home.id} on floor ${sel}. We will also show you the plot.`
      : 'We will show you the plot and a sample home.';
    dlg.showModal();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const d = new FormData(form);
    $('#bookDoneText').textContent = `Thank you, ${String(d.get('name')).trim()}. Preferred day: ${d.get('day')}. We would call ${d.get('phone')} to fix a time.`;
    form.hidden = true; done.hidden = false;
    $('#bookClose').focus();
  });
  $('#bookCancel').addEventListener('click', () => dlg.close());
  $('#bookClose').addEventListener('click', () => dlg.close());

  /* ---- Nav ---- */
  for (const a of $$('.bar a, main [data-goto]')) a.addEventListener('click', e => {
    if (view !== 'flight') setView('flight');
    const g = a.dataset.goto;
    if (g || a.classList.contains('mark')) {
      e.preventDefault();
      const top = g ? flight.offsetTop + g * (flight.offsetHeight - innerHeight) : 0;
      scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
    }
  });

  for (const el of $$('[data-plan]')) el.innerHTML = planSVG(HOMES[+el.dataset.plan], true);
  fit(); setFloor(sel); update();
  for (const b of $$('.band', bands)) b.tabIndex = -1;
})();
