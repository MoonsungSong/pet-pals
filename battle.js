/* Pet Pals battles: 3-pet teams, turn-based, with types (the egg regions), weaknesses and moves.
   The same engine runs in both players' games for live friend battles: every turn is worked out
   from the battle's seed and both players' choices, so both screens always show the same thing. */
(function () {
  // ---------- Types ----------
  const TYPES = {
    grass:  { name: 'Grass',  e: '🌿', c: '#5cbf5c' },
    water:  { name: 'Water',  e: '🌊', c: '#3d8bd9' },
    fire:   { name: 'Fire',   e: '🌋', c: '#e0532a' },
    ice:    { name: 'Ice',    e: '❄️', c: '#6fb3ff' },
    candy:  { name: 'Candy',  e: '🍭', c: '#ff5fa8' },
    spooky: { name: 'Spooky', e: '👻', c: '#7a5bc4' },
    sky:    { name: 'Sky',    e: '☁️', c: '#e0a100' },
    cyber:  { name: 'Cyber',  e: '🤖', c: '#17a8b8' },
    galaxy: { name: 'Galaxy', e: '🌌', c: '#3a3f9e' },
  };
  // Who each type is STRONG against (x2). If the other side is strong against you, you only do x½.
  const STRONG = {
    grass:  ['water', 'cyber'],          // vines soak up water and tangle wires
    water:  ['fire', 'candy'],           // puts out fire, melts candy
    fire:   ['grass', 'ice', 'candy'],   // burns leaves, melts ice and sugar
    ice:    ['grass', 'sky'],            // freezes plants and clouds
    candy:  ['spooky', 'galaxy'],        // treats calm ghosts, sugar rush beats space
    spooky: ['sky', 'cyber'],            // haunts the sky and glitches robots
    sky:    ['grass', 'fire'],           // wind blows leaves and fire away
    cyber:  ['ice', 'galaxy'],           // heaters melt ice, rockets reach space
    galaxy: ['spooky', 'sky'],           // starlight chases ghosts, space is above the sky
  };
  const mult = (atk, def) => STRONG[atk] && STRONG[atk].includes(def) ? 2 : STRONG[def] && STRONG[def].includes(atk) ? 0.5 : 1;

  // ---------- Moves ----------
  const TYPE_MOVES = {
    grass:  [['Leaf Swirl', 40], ['Vine Smash', 70]],
    water:  [['Splash Wave', 40], ['Tidal Crash', 70]],
    fire:   [['Ember Puff', 40], ['Lava Burst', 70]],
    ice:    [['Snowball', 40], ['Blizzard Blast', 70]],
    candy:  [['Sprinkle Shot', 40], ['Sugar Storm', 70]],
    spooky: [['Boo Scare', 40], ['Shadow Spook', 70]],
    sky:    [['Gust', 40], ['Thunder Cloud', 70]],
    cyber:  [['Zap Beam', 40], ['Laser Grid', 70]],
    galaxy: [['Star Shot', 40], ['Comet Crash', 70]],
  };
  const TACKLE = { name: 'Tackle', type: null, power: 35, acc: 100, kind: 'atk' };
  const SNACK = { name: 'Snack Time', kind: 'heal', uses: 2 };   // heals 35%
  const POWER = { name: 'Power Up', kind: 'boost', uses: 2 };    // +50% attack each time

  const hash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; };
  const R_MULT = { common: 1, uncommon: 1.08, rare: 1.16, legendary: 1.3, divine: 1.45 };
  const typeOf = species => (SPECIES[species] && SPECIES[species].region) || 'grass';
  const lvlOf = snap => Math.min(50, 1 + Math.floor((+snap.pxp || 0) / 20));

  function movesOf(snap) {
    const t = typeOf(snap.species), [a, b] = TYPE_MOVES[t];
    return [
      { name: a[0], type: t, power: a[1], acc: 100, kind: 'atk' },
      { name: b[0], type: t, power: b[1], acc: 85, kind: 'atk' },
      TACKLE,
      hash(snap.species) % 2 ? SNACK : POWER,
    ];
  }
  function fighter(snap) {
    const sp = SPECIES[snap.species] || {}, h = hash(snap.species), lvl = lvlOf(snap);
    const k = (R_MULT[sp.rarity] || 1) * [0.9, 1, 1.1][snap.stage || 0];
    const maxHp = Math.floor((45 + lvl * 4 + h % 15) * k);
    return {
      snap, type: typeOf(snap.species), lvl, maxHp, hp: maxHp,
      atk: Math.floor((22 + lvl * 2 + (h >> 2) % 10) * k),
      def: Math.floor((20 + lvl * 2 + (h >> 4) % 10) * k),
      spd: Math.floor((18 + lvl * 2 + (h >> 6) % 14) * k),
      boost: 0, uses: 2, moves: movesOf(snap),
    };
  }
  function rng(seed) {   // mulberry32: same seed -> same numbers on every device
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------- Engine ----------
  function newBattle(teamA, teamB, seed) {
    return { sides: [{ team: teamA.map(fighter), cur: 0 }, { team: teamB.map(fighter), cur: 0 }], seed, turn: 0, over: false, winner: null };
  }
  const cur = (b, s) => b.sides[s].team[b.sides[s].cur];
  const alive = (b, s) => b.sides[s].team.filter(f => f.hp > 0).length;

  // Play one turn. acts = [actionA, actionB], each {m: move index} or {s: pet index}. Returns what happened.
  function play(b, acts) {
    const r = rng((b.seed ^ Math.imul(b.turn + 1, 9973)) >>> 0), ev = [];
    b.turn++;
    // 1. switching happens first
    for (const s of [0, 1]) {
      const a = acts[s] || { m: 0 };
      if (a.s != null) {
        const t = b.sides[s].team[a.s];
        if (t && t.hp > 0 && a.s !== b.sides[s].cur) { b.sides[s].cur = a.s; cur(b, s).boost = 0; ev.push({ t: 'switch', s, i: a.s }); }
      }
    }
    // 2. moves, fastest pet first
    const fa = cur(b, 0), fb = cur(b, 1);
    let order = fa.spd > fb.spd ? [0, 1] : fb.spd > fa.spd ? [1, 0] : r() < 0.5 ? [0, 1] : [1, 0];
    for (const s of order) {
      const a = acts[s] || { m: 0 };
      if (a.s != null) continue;
      const me = cur(b, s), foe = cur(b, 1 - s);
      if (me.hp <= 0 || foe.hp <= 0) continue;
      const mv = me.moves[a.m] || me.moves[0];
      ev.push({ t: 'move', s, name: mv.name, type: mv.type || null, kind: mv.kind, power: mv.power || 0 });
      if (mv.kind === 'heal' || mv.kind === 'boost') {
        if (me.uses <= 0) { ev.push({ t: 'fail', s, why: mv.kind === 'heal' ? 'No snacks left!' : "Can't power up any more!" }); continue; }
        me.uses--;
        if (mv.kind === 'heal') {
          const amt = Math.min(me.maxHp - me.hp, Math.round(me.maxHp * 0.35));
          me.hp += amt; ev.push({ t: 'heal', s, amt, hp: me.hp });
        } else { me.boost++; ev.push({ t: 'boost', s }); }
        continue;
      }
      if (r() * 100 >= mv.acc) { ev.push({ t: 'miss', s }); continue; }
      const eff = mv.type ? mult(mv.type, foe.type) : 1;
      const crit = r() < 1 / 16;
      const atk = me.atk * (1 + 0.5 * me.boost);
      const base = Math.floor(Math.floor((2 * me.lvl / 5 + 2) * mv.power * atk / foe.def) / 50) + 2;
      const stab = mv.type && mv.type === me.type ? 1.25 : 1;
      const dmg = Math.max(1, Math.floor(base * stab * eff * (crit ? 1.5 : 1) * (85 + Math.floor(r() * 16)) / 100));
      foe.hp = Math.max(0, foe.hp - dmg);
      ev.push({ t: 'hit', s: 1 - s, dmg, eff, crit, hp: foe.hp });
      if (foe.hp <= 0) ev.push({ t: 'faint', s: 1 - s });
    }
    // 3. fainted pets are replaced by the next one; no pets left = lost
    for (const s of [0, 1]) {
      if (cur(b, s).hp > 0) continue;
      const next = b.sides[s].team.findIndex(f => f.hp > 0);
      if (next < 0) { b.over = true; b.winner = 1 - s; }
      else { b.sides[s].cur = next; ev.push({ t: 'send', s, i: next }); }
    }
    if (b.over) ev.push({ t: 'end', winner: b.winner });
    return ev;
  }

  // The computer's choice: a good move most of the time, sometimes a heal or power up.
  function cpuChoice(b, s) {
    const me = cur(b, s), foe = cur(b, 1 - s), r = Math.random;
    const special = me.moves[3];
    if (special.kind === 'heal' && me.uses > 0 && me.hp < me.maxHp * 0.35 && r() < 0.6) return { m: 3 };
    if (special.kind === 'boost' && me.uses > 0 && me.boost === 0 && me.hp > me.maxHp * 0.7 && r() < 0.3) return { m: 3 };
    let best = 0, bestScore = -1;
    me.moves.forEach((mv, i) => {
      if (mv.kind !== 'atk') return;
      const score = mv.power * (mv.acc / 100) * (mv.type ? mult(mv.type, foe.type) : 1) * (mv.type === me.type ? 1.25 : 1) * (0.75 + r() * 0.5);
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return { m: best };
  }

  // ---------- Screens ----------
  const BTL_REWARD = { cpu: [15, 5], live: [30, 10] };   // coins for [win, lose]
  const snapOf = p => ({ id: p.id, species: p.species, name: p.name, stage: p.stage || 0, pxp: p.pxp || 0 });
  const typeBadge = t => `<span class="btype" style="--tc:${TYPES[t].c}">${TYPES[t].e} ${TYPES[t].name}</span>`;

  function chartHTML() {
    return `<div class="bchart">${Object.keys(TYPES).map(t => `
      <div class="bchart-row">${typeBadge(t)}<span class="bchart-arrow">beats</span>${STRONG[t].map(x => `<span class="bchart-e" title="${TYPES[x].name}">${TYPES[x].e}</span>`).join('')}</div>`).join('')}
    </div><p class="muted small">Hitting a type you beat does <b>x2</b> damage. If they beat you, you only do <b>x½</b>. Moves of your own type are a bit stronger too!</p>`;
  }

  // Arena page (inside Play). Friends and open battles come from the online part, if there is one.
  function arenaHTML() {
    const on = window.PPO_battle && window.PPO_battle.ready();
    const friends = on ? window.PPO_battle.friends() : [];
    const open = on ? window.PPO_battle.open() : [];
    const nameOf = (r, side) => esc((r[side] || {}).nickname || 'Friend');
    return `<div class="play-scene arena">
      <div class="play-sign">⚔️ Battle Arena <small>pick 3 pets!</small></div>
      <div class="arena-box">
        <button type="button" class="btn arena-cpu" id="arenaCpu">🤖 Practice battle <small>vs the computer</small></button>
        ${open.length ? `<h3 class="psub">⚔️ Your battles</h3>${open.map(r => {
          const other = r.me === 'a' ? 'b' : 'a';
          if (r.status === 'active') return `<div class="arena-row"><span>⚔️ vs <b>${nameOf(r, other)}</b></span><button type="button" class="btn small" data-bgo="${r.id}">Continue</button></div>`;
          if (r.me === 'b') return `<div class="arena-row"><span>📣 <b>${nameOf(r, 'a')}</b> wants to battle!</span><button type="button" class="btn small" data-bans="${r.id}">Battle!</button></div>`;
          return `<div class="arena-row"><span>⏳ Waiting for <b>${nameOf(r, 'b')}</b>…</span><button type="button" class="btn small ghost" data-bcancel="${r.id}">Cancel</button></div>`;
        }).join('')}` : ''}
        <h3 class="psub">👫 Battle a friend</h3>
        ${!window.PETPALS_ONLINE_ON ? '<p class="muted">Play online to battle your friends!</p>'
          : !on ? (window.PPO_battle && window.PPO_battle.off() ? '<p class="muted">🛠️ Friend battles are almost ready! Try practice battles for now.</p>' : '<p class="muted">☁️ Getting the arena ready…</p>')
          : friends.length ? friends.map(f => `<div class="arena-row"><span><b>${esc(f.nickname)}</b> <span class="muted">Lv ${f.level}</span></span><button type="button" class="btn small" data-bfriend="${f.id}">⚔️ Challenge</button></div>`).join('')
          : '<p class="muted">Add friends on the Friends page, then challenge them here!</p>'}
        <details class="arena-chart"><summary>📖 Type chart: who beats who?</summary>${chartHTML()}</details>
      </div>
    </div>`;
  }
  function wireArena(root) {
    const q = s => root.querySelectorAll(s);
    const cpu = root.querySelector('#arenaCpu');
    if (cpu) cpu.onclick = () => pickTeam('Pick 3 pets for practice', team => startCpu(team));
    q('[data-bfriend]').forEach(b => b.onclick = () => pickTeam('Pick 3 pets to battle with', team => window.PPO_battle.challenge(b.dataset.bfriend, team)));
    q('[data-bans]').forEach(b => b.onclick = () => window.PPO_battle.answer(b.dataset.bans));
    q('[data-bgo]').forEach(b => b.onclick = () => window.PPO_battle.join(b.dataset.bgo));
    q('[data-bcancel]').forEach(b => b.onclick = () => window.PPO_battle.cancel(b.dataset.bcancel));
  }

  // Choose up to 3 pets (strongest shown first).
  function pickTeam(title, done) {
    const pets = [...state.pets].sort((a, b) => lvlOf(b) - lvlOf(a) || (b.stage - a.stage));
    if (!pets.length) { toast('Hatch an egg first!'); return; }
    const need = Math.min(3, pets.length);
    const chosen = [];
    openModal(`<h2>⚔️ ${title}</h2>
      <div class="bpick">${pets.map(p => { const f = fighter(snapOf(p)); return `
        <button type="button" class="bpick-pet" data-pid="${p.id}">
          <img src="${SPECIES[p.species].img}" alt=""><b>${esc(p.name)}</b>
          <span>${TYPES[f.type].e} Lv ${f.lvl}</span><i class="bpick-n"></i></button>`; }).join('')}</div>
      <p class="muted small" id="bpickNote">Tap ${need} pet${need > 1 ? 's' : ''}.</p>
      <button class="btn" id="bpickGo" disabled>⚔️ Battle!</button> <button class="btn ghost" data-close>Cancel</button>`, box => {
      const go = box.querySelector('#bpickGo');
      box.querySelectorAll('[data-pid]').forEach(b => b.onclick = () => {
        const id = +b.dataset.pid, i = chosen.indexOf(id);
        if (i >= 0) chosen.splice(i, 1); else if (chosen.length < 3) chosen.push(id);
        box.querySelectorAll('[data-pid]').forEach(x => {
          const k = chosen.indexOf(+x.dataset.pid);
          x.classList.toggle('on', k >= 0); x.querySelector('.bpick-n').textContent = k >= 0 ? k + 1 : '';
        });
        go.disabled = chosen.length < need;
      });
      go.onclick = () => { closeModal(); done(chosen.map(id => snapOf(state.pets.find(p => p.id === id)))); };
    });
  }

  // A computer team near your team's strength, from regions you have opened.
  function cpuTeam(mine) {
    const regions = REGIONS.filter(r => state.level >= r.level).map(r => r.id);
    if (!regions.length) regions.push('grass');
    const pool = Object.keys(SPECIES).filter(id => regions.includes(SPECIES[id].region) && ['common', 'uncommon', 'rare'].includes(SPECIES[id].rarity));
    const avg = mine.reduce((a, p) => a + p.pxp, 0) / mine.length;
    const stage = Math.round(mine.reduce((a, p) => a + p.stage, 0) / mine.length);
    return mine.map(() => {
      const sp = pool[Math.floor(Math.random() * pool.length)];
      return { species: sp, name: SPECIES[sp].name, stage, pxp: Math.max(0, Math.round(avg * (0.8 + Math.random() * 0.3))) };
    });
  }

  function startCpu(team) {
    const foe = cpuTeam(team);
    run({ mode: 'cpu', side: 0, b: newBattle(team, foe, (Math.random() * 2e9) | 0), names: ['You', 'Computer'] });
  }

  // ---------- Faces: hurt (squeezed eyes + red flash), tired (droopy eyes), fainted (X eyes) ----------
  const faceCache = {}, faceWaiting = {};
  function facePic(species, mood) {
    const src = SPECIES[species].img;
    if (mood === 'ok') return src;
    const key = species + '|' + mood;
    if (faceCache[key]) return faceCache[key];
    if (!faceWaiting[species]) {
      faceWaiting[species] = true;
      const img = new Image();
      img.onload = () => { for (const m of ['hurt', 'tired', 'faint']) faceCache[species + '|' + m] = makeFace(img, species, m); draw(); };
      img.src = src;
    }
    return src;
  }
  function makeFace(img, species, mood) {
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.drawImage(img, 0, 0);
    const eyes = (window.PET_EYES || {})[species];
    if (eyes) {
      const keys = eyes.l[0] === eyes.r[0] && eyes.l[1] === eyes.r[1] ? ['r'] : ['l', 'r'];
      for (const k of keys) {
        const x = eyes[k][0] * W, y = eyes[k][1] * H;
        const r = eyes.s * W * 1.45 * (k === 'l' && eyes.sl ? eyes.sl / eyes.s : 1);
        let lid = null;                                      // fur colour just around the eye
        for (const [dx, dy] of [[0, -2.6], [0, -3.2], [k === 'l' ? -2.6 : 2.6, 0], [0, 2.6]]) {
          const d = c.getImageData(Math.round(x + dx * r / 1.45), Math.round(y + dy * r / 1.45), 1, 1).data;
          if (d[3] > 200) { lid = `rgb(${d[0]},${d[1]},${d[2]})`; break; }
        }
        if (eyes.c) lid = eyes.c;
        if (!lid) continue;
        c.fillStyle = lid; c.strokeStyle = eyes.k || '#3b2a2a'; c.lineWidth = Math.max(2, r * 0.32); c.lineCap = 'round'; c.lineJoin = 'round';
        if (mood === 'tired') {                              // heavy, droopy eyelid over the top half
          c.beginPath(); c.arc(x, y, r * 1.08, Math.PI, 0); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.stroke();
          continue;
        }
        c.beginPath(); c.arc(x, y, r * 1.1, 0, Math.PI * 2); c.fill();
        c.beginPath();
        if (mood === 'faint') {                              // dizzy X eyes
          c.moveTo(x - r * 0.7, y - r * 0.7); c.lineTo(x + r * 0.7, y + r * 0.7);
          c.moveTo(x + r * 0.7, y - r * 0.7); c.lineTo(x - r * 0.7, y + r * 0.7);
        } else {                                             // squeezed shut: > <
          const s = (keys.length === 2 ? (k === 'l' ? 1 : -1) : -1);
          c.moveTo(x - s * r * 0.75, y - r * 0.6); c.lineTo(x + s * r * 0.6, y); c.lineTo(x - s * r * 0.75, y + r * 0.6);
        }
        c.stroke();
      }
    }
    if (mood === 'hurt') {                                   // red "ouch" flash
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(255,60,60,.32)'; c.fillRect(0, 0, W, H);
    }
    if (mood === 'faint') {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(120,110,130,.35)'; c.fillRect(0, 0, W, H);
    }
    return cv.toDataURL();
  }
  const moodOf = (v, s, f) => f.hp <= 0 ? 'faint' : v.hurt && v.hurt[s] ? 'hurt' : f.hp < f.maxHp * 0.25 ? 'tired' : 'ok';

  // ---------- Battle screen ----------
  let view = null;   // the battle on screen right now
  function run(v) {
    if (activeGame) { activeGame.stop(); activeGame = null; }
    view = Object.assign(v, { busy: false, log: ['⚔️ Battle start! Pick a move.'], sent: false, done: false });
    currentTab = 'battle';
    document.querySelectorAll('#nav button').forEach(b => b.classList.remove('active'));
    activeGame = { stop() { if (view === v) { v.closed = true; view = null; if (v.onClose) v.onClose(); } } };   // battle music, and leaving stops it
    draw();
  }

  function draw() {
    const v = view;
    if (!v) return;
    const b = v.shown || v.b, me = v.side, them = 1 - me;   // while a turn plays out, show it step by step
    const card = (s, which) => {
      const f = cur(b, s);
      const pct = Math.round(f.hp / f.maxHp * 100);
      return `<div class="bf ${which}" id="bf${s}">
        <div class="bf-info"><b>${esc(f.snap.name)}</b> <span class="muted">Lv ${f.lvl}</span> ${typeBadge(f.type)}${f.boost ? ` <span class="bboost">💪x${1 + 0.5 * f.boost}</span>` : ''}
          <div class="bhp"><i style="width:${pct}%;background:${pct > 50 ? '#4cc26a' : pct > 20 ? '#f0b400' : '#e0434f'}"></i></div>
          <small>${f.hp} / ${f.maxHp} HP</small>
          <div class="bdots">${b.sides[s].team.map((t, i) => `<span class="${t.hp <= 0 ? 'out' : i === b.sides[s].cur ? 'now' : ''}"></span>`).join('')}</div></div>
        <img class="bf-pic ${moodOf(v, s, f)}" src="${facePic(f.snap.species, moodOf(v, s, f))}" alt="">${moodOf(v, s, f) === 'faint' ? '<span class="bdizzy">💫</span>' : moodOf(v, s, f) === 'hurt' ? '<span class="bsweat">💦</span>' : ''}</div>`;
    };
    const mine = cur(b, me);
    const canAct = !b.over && !v.busy && !v.sent;
    const bench = b.sides[me].team.map((f, i) => ({ f, i })).filter(x => x.f.hp > 0 && x.i !== b.sides[me].cur);
    screen.innerHTML = `<div class="battle">
      <div class="bhead"><b>${esc(v.names[them])}</b><button type="button" class="btn small ghost" id="bRun">${b.over ? 'Leave' : '🏳️ Run'}</button></div>
      <div class="bfield">${card(them, 'foe')}${card(me, 'mine')}</div>
      <div class="blog" id="blog">${v.log.slice(-3).map(l => `<p>${l}</p>`).join('')}</div>
      ${b.over ? '' : v.sent ? `<p class="bwait">⏳ Waiting for ${esc(v.names[them])} to pick…</p>` : `
      <div class="bmoves">${mine.moves.map((mv, i) => {
        const t = mv.type, eff = t ? mult(t, cur(b, them).type) : 1;
        const tag = mv.kind === 'heal' ? `🍪 heals · ${mine.uses} left` : mv.kind === 'boost' ? `💪 attack up · ${mine.uses} left` : `Power ${mv.power}${mv.acc < 100 ? ` · ${mv.acc}%` : ''}${eff > 1 ? ' · <b class="good">x2!</b>' : eff < 1 ? ' · <b class="bad">x½</b>' : ''}`;
        return `<button type="button" class="bmove" data-m="${i}" style="--tc:${t ? TYPES[t].c : '#9a8a78'}" ${canAct ? '' : 'disabled'}>
          <b>${t ? TYPES[t].e : mv.kind === 'heal' ? '🍪' : mv.kind === 'boost' ? '💪' : '👊'} ${mv.name}</b><small>${tag}</small></button>`;
      }).join('')}</div>
      ${bench.length ? `<div class="bswitch"><span>🔄 Switch:</span>${bench.map(x => `<button type="button" class="btn small ghost" data-s="${x.i}" ${canAct ? '' : 'disabled'}>${TYPES[x.f.type].e} ${esc(x.f.snap.name)}</button>`).join('')}</div>` : ''}`}
    </div>`;
    screen.querySelector('#bRun').onclick = () => {
      if (b.over || v.mode === 'cpu') { playView = 'arena'; return go('games'); }
      openModal(`<h2>🏳️ Run away?</h2><p>${esc(v.names[them])} will win this battle.</p>
        <button class="btn" id="bRunYes">Run away</button> <button class="btn ghost" data-close>Keep battling</button>`, box => {
        box.querySelector('#bRunYes').onclick = () => { closeModal(); v.quit(); };
      });
    };
    screen.querySelectorAll('[data-m]').forEach(x => x.onclick = () => choose({ m: +x.dataset.m }));
    screen.querySelectorAll('[data-s]').forEach(x => x.onclick = () => choose({ s: +x.dataset.s }));
  }

  function choose(act) {
    const v = view;
    if (!v || v.busy || v.sent || v.b.over) return;
    if (v.mode === 'cpu') { const acts = [act, cpuChoice(v.b, 1)]; const pre = snapshot(v.b); animate(play(v.b, acts), pre); return; }
    v.sent = true; draw();
    v.send(act).catch(() => { v.sent = false; draw(); });
  }

  // ---------- Move effects: drawn with a little particle engine on a canvas over the battle field ----------
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp01 = x => Math.max(0, Math.min(1, x));

  function drawParticle(c, p, a) {
    c.save();
    c.globalAlpha = a * (p.alpha == null ? 1 : p.alpha);
    if (p.add) c.globalCompositeOperation = 'lighter';
    c.translate(p.x, p.y);
    if (p.rot) c.rotate(p.rot);
    const s = p.size * (p.grow ? 1 + (1 - a) * p.grow : (p.shrink ? a : 1));
    c.fillStyle = p.color; c.strokeStyle = p.color;
    switch (p.shape) {
      case 'glow': {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, s);
        g.addColorStop(0, p.core || '#fff'); g.addColorStop(0.35, p.color); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill(); break;
      }
      case 'drop': {
        const ang = Math.atan2(p.vy, p.vx); c.rotate(ang - (p.rot || 0));
        c.beginPath(); c.moveTo(s * 1.8, 0); c.quadraticCurveTo(0, -s, -s * 0.6, 0); c.quadraticCurveTo(0, s, s * 1.8, 0); c.fill();
        c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(-s * 0.1, -s * 0.3, s * 0.3, 0, 7); c.fill(); break;
      }
      case 'shard':
        c.beginPath(); c.moveTo(0, -s * 1.6); c.lineTo(s * 0.6, 0); c.lineTo(0, s * 1.6); c.lineTo(-s * 0.6, 0); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.moveTo(0, -s * 1.6); c.lineTo(s * 0.25, 0); c.lineTo(0, s * 0.4); c.closePath(); c.fill(); break;
      case 'leaf':
        c.beginPath(); c.ellipse(0, 0, s * 1.4, s * 0.6, 0, 0, 7); c.fill();
        c.strokeStyle = 'rgba(30,90,40,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-s * 1.3, 0); c.lineTo(s * 1.3, 0); c.stroke(); break;
      case 'star':
        c.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, t = i * Math.PI / 5 - Math.PI / 2; c.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
        c.closePath(); c.fill(); break;
      case 'rect':
        c.beginPath(); c.roundRect ? c.roundRect(-s, -s * 0.35, s * 2, s * 0.7, s * 0.35) : c.rect(-s, -s * 0.35, s * 2, s * 0.7); c.fill(); break;
      case 'ring':
        c.lineWidth = p.width || 3; c.beginPath(); c.ellipse(0, 0, s, s * (p.squash || 1), 0, 0, 7); c.stroke(); break;
      case 'smoke': {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, s);
        g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill(); break;
      }
      case 'plus':
        c.fillRect(-s, -s * 0.3, s * 2, s * 0.6); c.fillRect(-s * 0.3, -s, s * 0.6, s * 2); break;
      default:
        c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill();
    }
    c.restore();
  }

  // Runs one effect. plan(t, fx) is called every frame (t = ms since start) and can emit particles
  // and draw things directly. Resolves when the time is up and the particles are gone.
  function runFx(field, A, D, ms, plan) {
    return new Promise(resolve => {
      const fr = field.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const cv = document.createElement('canvas');
      cv.className = 'bfx-canvas'; cv.width = Math.round(fr.width * dpr); cv.height = Math.round(fr.height * dpr);
      field.appendChild(cv);
      const c = cv.getContext('2d');
      const parts = [], once = {};
      const fx = {
        c, A, D, W: fr.width, H: fr.height,
        emit: p => parts.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, life: 500, age: 0, size: 4, color: '#fff', drag: 0, grav: 0, vr: 0, rot: 0 }, p)),
        once: (k, f) => { if (!once[k]) { once[k] = true; f(); } },
        // a point along a curved path from A to D (k = 0..1), lifted by h pixels in the middle
        along: (k, h = 50, off = 0) => {
          const mx = (A.x + D.x) / 2, my = (A.y + D.y) / 2 - h, u = 1 - k;
          const x = u * u * A.x + 2 * u * k * mx + k * k * D.x, y = u * u * A.y + 2 * u * k * my + k * k * D.y;
          const dx = 2 * u * (mx - A.x) + 2 * k * (D.x - mx), dy = 2 * u * (my - A.y) + 2 * k * (D.y - my), L = Math.hypot(dx, dy) || 1;
          return { x: x - dy / L * off, y: y + dx / L * off, dx: dx / L, dy: dy / L };
        },
        burst: (x, y, n, opts) => { for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), sp = rnd(opts.min || 60, opts.max || 220);
          fx.emit(Object.assign({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: rnd(0, 6), vr: rnd(-8, 8), life: rnd(350, 650), drag: 2.5 }, opts, { color: Array.isArray(opts.color) ? pick(opts.color) : opts.color })); } },
        ring: (x, y, color, size = 40, width = 4) => fx.emit({ x, y, shape: 'ring', color, size: 6, grow: size / 6, life: 420, width, squash: 0.55 }),
        shake: () => field.animate && field.animate([{ translate: '0 0' }, { translate: '-6px 3px' }, { translate: '5px -3px' }, { translate: '-3px 2px' }, { translate: '0 0' }], { duration: 260 }),
      };
      const t0 = performance.now();
      let last = t0;
      (function frame(now) {
        const t = now - t0, dt = Math.min(0.05, (now - last) / 1000); last = now;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, fr.width, fr.height);
        if (t < ms) plan(t, fx);
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.age += dt * 1000;
          if (p.age >= p.life) { parts.splice(i, 1); continue; }
          p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; p.vy += p.grav * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          drawParticle(c, p, 1 - p.age / p.life);
        }
        if (t < ms || (parts.length && t < ms + 900)) requestAnimationFrame(frame);
        else { cv.remove(); resolve(); }
      })(t0);
    });
  }

  // Each type's attack. big = the strong move (power 70).
  const FIRE = ['#fff3b0', '#ffd23f', '#ff9a2a', '#ff5a1f', '#e0312a'];
  const PLANS = {
    fire: big => (t, fx) => {
      const k = clamp01(t / 520), p = fx.along(k, 60);
      if (k < 1) {
        for (let i = 0; i < (big ? 5 : 3); i++) fx.emit({ x: p.x + rnd(-4, 4), y: p.y + rnd(-4, 4), vx: -p.dx * rnd(40, 120) + rnd(-30, 30), vy: -p.dy * rnd(40, 120) - rnd(20, 70),
          shape: 'glow', core: '#fff6c8', color: pick(FIRE), size: rnd(6, big ? 14 : 10), shrink: 1, life: rnd(250, 450), add: true });
        fx.c.save(); fx.c.globalCompositeOperation = 'lighter'; drawParticle(fx.c, { x: p.x, y: p.y, shape: 'glow', core: '#ffffff', color: '#ffb02e', size: big ? 24 : 18 }, 1); fx.c.restore();
      } else fx.once('boom', () => {
        fx.burst(p.x, p.y, big ? 45 : 28, { shape: 'glow', core: '#fff6c8', color: FIRE, size: 8, shrink: 1, add: true, min: 80, max: big ? 320 : 230, grav: -60 });
        for (let i = 0; i < 6; i++) fx.emit({ x: p.x + rnd(-15, 15), y: p.y + rnd(-10, 10), vy: rnd(-50, -20), shape: 'smoke', color: 'rgba(90,80,80,.45)', size: rnd(12, 20), grow: 1.5, life: 700 });
        fx.ring(p.x, p.y + 10, 'rgba(255,170,60,.9)', big ? 70 : 50); if (big) fx.shake();
      });
    },
    water: big => (t, fx) => {
      if (t < 560) {                                          // a curved jet of water
        const head = clamp01(t / 380), tail = clamp01((t - 300) / 260), c = fx.c;
        c.save(); c.lineCap = 'round';
        for (const [w, col] of [[big ? 16 : 12, 'rgba(61,139,217,.55)'], [big ? 9 : 7, 'rgba(94,194,240,.85)'], [2.5, 'rgba(255,255,255,.9)']]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath();
          for (let k = tail; k <= head + 0.001; k += 0.04) { const p = fx.along(Math.min(k, head), 45, Math.sin(k * 18 + t / 40) * 2); k === tail ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y); }
          c.stroke();
        }
        c.restore();
      }
      if (t < 480) for (let i = 0; i < (big ? 4 : 3); i++) {
        const k = clamp01(t / 480 - i * 0.04), p = fx.along(k, 45, rnd(-6, 6));
        fx.emit({ x: p.x, y: p.y, vx: p.dx * 260 + rnd(-25, 25), vy: p.dy * 260 + rnd(-25, 25), shape: 'drop', color: pick(['#5ec2f0', '#3d8bd9', '#a8e2ff']), size: rnd(3.5, 6), life: 300 });
      }
      if (t >= 420) fx.once('splash', () => {
        const D = fx.D;
        fx.burst(D.x, D.y, big ? 50 : 34, { shape: 'drop', color: ['#5ec2f0', '#3d8bd9', '#a8e2ff', '#ffffff'], size: 5, min: 90, max: 260, grav: 520, drag: 1, life: 600 });
        fx.ring(D.x, D.y + 25, 'rgba(160,220,255,.9)', 55, 4); fx.ring(D.x, D.y + 25, 'rgba(255,255,255,.8)', 35, 2); if (big) fx.shake();
      });
    },
    ice: big => (t, fx) => {
      const n = big ? 7 : 4;
      for (let i = 0; i < n; i++) {
        const k = clamp01((t - i * 55) / 420);
        if (k <= 0 || k >= 1) { if (k >= 1) fx.once('hit' + i, () => fx.burst(fx.D.x + rnd(-10, 10), fx.D.y + rnd(-10, 10), 6, { shape: 'shard', color: ['#7fc4f0', '#9fd8ff', '#4a9fd8'], size: 4, min: 60, max: 160 })); continue; }
        const p = fx.along(k, 35, (i - n / 2) * 6);
        fx.c.save(); fx.c.shadowColor = '#7fc8ff'; fx.c.shadowBlur = 8; const rot = Math.atan2(p.dy, p.dx) + Math.PI / 2;
        drawParticle(fx.c, { x: p.x, y: p.y, shape: 'shard', color: '#3f8fd0', size: big ? 12 : 10.5, rot }, 1);
        drawParticle(fx.c, { x: p.x, y: p.y, shape: 'shard', color: i % 2 ? '#9fd8ff' : '#d6f1ff', size: big ? 10 : 9, rot }, 1); fx.c.restore();
        if (Math.random() < 0.6) fx.emit({ x: p.x, y: p.y, vx: rnd(-20, 20), vy: rnd(-20, 20), shape: 'star', color: '#ffffff', size: 2.5, life: 300, shrink: 1 });
      }
      if (t > 420 + n * 55) fx.once('frost', () => {
        const D = fx.D;
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; fx.emit({ x: D.x, y: D.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, drag: 5, shape: 'shard', color: '#8fd3ff', size: 9, rot: a + Math.PI / 2, life: 500 }); }
        fx.burst(D.x, D.y, 18, { shape: 'glow', core: '#ffffff', color: 'rgba(170,225,255,.9)', size: 6, shrink: 1, add: true });
        fx.ring(D.x, D.y + 20, 'rgba(200,240,255,.95)', 55); if (big) fx.shake();
      });
    },
    grass: big => (t, fx) => {
      const { c, A, D } = fx, vines = big ? [-1, 0, 1] : [-1, 1];
      const g = t < 450 ? t / 450 : t < 700 ? 1 : Math.max(0, 1 - (t - 700) / 250);
      vines.forEach((side, vi) => {
        const pts = [];
        const steps = Math.max(2, Math.round(28 * g));
        for (let i = 0; i <= steps; i++) { const k = i / 28; const p = fx.along(k, 55 + side * 40, side * 60 * Math.sin(k * Math.PI) + Math.sin(k * 14 + side) * 5); pts.push(p); }
        if (pts.length < 2) return;
        c.lineCap = 'round'; c.lineJoin = 'round';
        for (const [w, col] of [[big ? 11 : 9, '#2f7a3c'], [big ? 7 : 5.5, '#4caf50'], [2, 'rgba(190,240,170,.8)']]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
        }
        // leaves along the vine, and a curly tip
        for (let i = 3; i < pts.length - 1; i += 4) {
          const p = pts[i], s = (i / 4) % 2 ? 1 : -1;
          c.save(); c.translate(p.x - p.dy * 6 * s, p.y + p.dx * 6 * s); c.rotate(Math.atan2(p.dy, p.dx) + s * 0.7);
          c.fillStyle = '#6cc04a'; c.beginPath(); c.ellipse(0, 0, 7, 3.2, 0, 0, 7); c.fill();
          c.strokeStyle = '#2f7a3c'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.stroke(); c.restore();
        }
        const tip = pts[pts.length - 1];
        c.strokeStyle = '#4caf50'; c.lineWidth = 3; c.beginPath(); c.arc(tip.x + tip.dy * 5, tip.y - tip.dx * 5, 5, 0, Math.PI * 1.5); c.stroke();
        if (g >= 1) fx.once('whip' + vi, () => {
          fx.burst(D.x, D.y, big ? 14 : 9, { shape: 'leaf', color: ['#6cc04a', '#8fd16b', '#3fa05a'], size: 5, min: 80, max: 220, grav: 120, life: 700 });
          if (vi === 0) { fx.ring(D.x, D.y + 20, 'rgba(120,200,90,.9)', 50); if (big) fx.shake(); }
        });
      });
    },
    candy: big => (t, fx) => {
      const n = big ? 5 : 3, COLS = ['#ff5fa8', '#ffd23f', '#5ec2f0', '#7ddc6b', '#b388ff'];
      for (let i = 0; i < n; i++) {
        const k = clamp01((t - i * 80) / 500); if (k <= 0) continue;
        const p = fx.along(k, 70, (i - (n - 1) / 2) * 10);
        if (k < 1) {
          const { c } = fx, r = big ? 9 : 7;
          c.save(); c.translate(p.x, p.y); c.rotate(t / 80 + i);
          c.fillStyle = COLS[i % COLS.length]; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
          c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, r * 0.55, 0, Math.PI * 1.3); c.stroke(); c.restore();
          if (Math.random() < 0.7) fx.emit({ x: p.x, y: p.y, vx: rnd(-40, 40), vy: rnd(-40, 40), shape: 'rect', color: pick(COLS), size: 3, rot: rnd(0, 6), vr: rnd(-6, 6), life: 400 });
        } else fx.once('pop' + i, () => fx.burst(p.x, p.y, big ? 16 : 12, { shape: 'rect', color: COLS, size: 3.5, min: 80, max: 240, grav: 300, life: 700 }));
      }
      if (t > 500 + n * 80) fx.once('ring', () => { fx.ring(fx.D.x, fx.D.y + 20, 'rgba(255,120,190,.9)', 50); if (big) fx.shake(); });
    },
    spooky: big => (t, fx) => {
      const n = big ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const k = clamp01((t - i * 120) / 600); if (k <= 0) continue;
        const p = fx.along(k, 30, Math.sin(k * 10 + i) * 18);
        if (k < 1) {
          fx.emit({ x: p.x, y: p.y, vx: rnd(-15, 15), vy: rnd(-25, 5), shape: 'smoke', color: 'rgba(130,80,200,.55)', size: rnd(8, 13), shrink: 1, life: 450 });
          const { c } = fx;
          c.save(); c.translate(p.x, p.y);
          c.fillStyle = 'rgba(245,240,255,.92)'; c.beginPath(); c.arc(0, -3, 11, Math.PI, 0); c.lineTo(11, 9);
          for (let w = 0; w < 4; w++) c.lineTo(11 - (w + 0.5) * 5.5, w % 2 ? 9 : 4); c.lineTo(-11, 9); c.closePath(); c.fill();
          c.fillStyle = '#3b2a5a'; c.beginPath(); c.arc(-4, -3, 2, 0, 7); c.arc(4, -3, 2, 0, 7); c.fill(); c.restore();
        } else fx.once('boo' + i, () => { for (let j = 0; j < 8; j++) fx.emit({ x: p.x + rnd(-12, 12), y: p.y + rnd(-12, 12), vx: rnd(-40, 40), vy: rnd(-60, -10), shape: 'smoke', color: 'rgba(110,60,180,.5)', size: rnd(12, 20), grow: 1, life: 650 }); });
      }
      if (t > 600 + n * 120) fx.once('ring', () => { fx.ring(fx.D.x, fx.D.y + 20, 'rgba(150,100,220,.9)', 50); if (big) fx.shake(); });
    },
    sky: big => (t, fx) => {
      const { c, D } = fx, cy = Math.max(26, D.y - 85), fade = Math.min(1, t / 200, (900 - t) / 200);
      c.save(); c.globalAlpha = Math.max(0, fade);
      for (const [dx, dy, r] of [[-26, 6, 16], [-8, -4, 20], [14, 2, 18], [30, 8, 13], [0, 10, 16]]) {
        const g = c.createRadialGradient(D.x + dx, cy + dy - 4, 2, D.x + dx, cy + dy, r);
        g.addColorStop(0, '#9aa3b5'); g.addColorStop(1, '#5d6476'); c.fillStyle = g; c.beginPath(); c.arc(D.x + dx, cy + dy, r, 0, 7); c.fill();
      }
      c.restore();
      const strikes = big ? [280, 430, 580, 700] : [320, 520];
      strikes.forEach((s, i) => {
        if (t < s || t > s + 110) return;
        if (!fx['bolt' + i]) { const pts = [[D.x + rnd(-10, 10), cy + 12]]; for (let j = 1; j <= 6; j++) pts.push([D.x + rnd(-16, 16), cy + 12 + (D.y - cy - 12) * j / 6]); fx['bolt' + i] = pts; }
        const pts = fx['bolt' + i];
        c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
        for (const [w, col, blur] of [[10, 'rgba(255,230,90,.45)', 18], [5, '#ffe866', 8], [2, '#ffffff', 0]]) {
          c.shadowColor = '#ffe866'; c.shadowBlur = blur; c.strokeStyle = col; c.lineWidth = w;
          c.beginPath(); pts.forEach(([x, y], j) => j ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
        }
        c.restore();
        c.fillStyle = 'rgba(255,255,220,.18)'; c.fillRect(0, 0, fx.W, fx.H);
        fx.once('spark' + i, () => { fx.burst(D.x, D.y, 12, { shape: 'glow', core: '#fff', color: '#ffe866', size: 5, shrink: 1, add: true, min: 80, max: 220 }); if (i === 0) { fx.ring(D.x, D.y + 20, 'rgba(255,230,90,.95)', 50); if (big) fx.shake(); } });
      });
    },
    cyber: big => (t, fx) => {
      const { c, A, D } = fx;
      if (t > 120 && t < 680) {
        const k = clamp01((t - 120) / 160), ex = A.x + (D.x - A.x) * k, ey = A.y + (D.y - A.y) * k;
        const pulse = 1 + 0.25 * Math.sin(t / 25);
        c.save(); c.lineCap = 'round';
        for (const [w, col, blur] of [[(big ? 22 : 16) * pulse, 'rgba(63,240,255,.28)', 20], [(big ? 9 : 7) * pulse, '#3ff0ff', 10], [3, '#ffffff', 0]]) {
          c.shadowColor = '#3ff0ff'; c.shadowBlur = blur; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(ex, ey); c.stroke();
        }
        c.restore();
        if (k >= 1) {
          for (let i = 0; i < 3; i++) fx.emit({ x: D.x, y: D.y, vx: rnd(-200, 200), vy: rnd(-200, 120), shape: 'rect', color: pick(['#3ff0ff', '#ffffff', '#7cf']), size: 2.2, rot: rnd(0, 6), life: 260, add: true });
          fx.once('ring', () => { fx.ring(D.x, D.y + 20, 'rgba(63,240,255,.95)', 50); if (big) fx.shake(); });
        }
        const q = Math.random(); fx.emit({ x: A.x + (ex - A.x) * q, y: A.y + (ey - A.y) * q, vx: rnd(-30, 30), vy: rnd(-30, 30), shape: 'glow', core: '#fff', color: '#3ff0ff', size: 3, shrink: 1, life: 200, add: true });
      }
    },
    galaxy: big => (t, fx) => {
      const { c, D } = fx, n = big ? 7 : 4;
      const neb = Math.min(1, t / 300) * Math.max(0, Math.min(1, (950 - t) / 250));
      const g = c.createRadialGradient(D.x, D.y, 5, D.x, D.y, 70);
      g.addColorStop(0, `rgba(180,140,255,${0.45 * neb})`); g.addColorStop(0.6, `rgba(80,70,200,${0.25 * neb})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(D.x, D.y, 70, 0, 7); c.fill();
      for (let i = 0; i < n; i++) {
        const st = 120 + i * 70, k = clamp01((t - st) / 380); if (k <= 0) continue;
        const sx = D.x + (i - (n - 1) / 2) * 14 - 70, sy = Math.max(-10, D.y - 120), x = sx + (D.x + (i - (n - 1) / 2) * 10 - sx) * k, y = sy + (D.y - sy) * k;
        if (k < 1) {
          c.save(); const tg = c.createLinearGradient(x, y, x - 40, y - 70); tg.addColorStop(0, 'rgba(255,240,160,.9)'); tg.addColorStop(1, 'rgba(255,240,160,0)');
          c.strokeStyle = tg; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 40 * (1 - k * 0.3), y - 70 * (1 - k * 0.3)); c.stroke(); c.restore();
          drawParticle(c, { x, y, shape: 'star', color: '#ffe27a', size: big ? 8 : 7, rot: t / 120 }, 1);
        } else fx.once('star' + i, () => fx.burst(x, y, 8, { shape: 'star', color: ['#ffe27a', '#ffffff', '#c8b0ff'], size: 3.5, min: 60, max: 180, life: 500 }));
      }
      if (t > 120 + n * 70 + 380) fx.once('ring', () => { fx.ring(D.x, D.y + 20, 'rgba(200,170,255,.95)', 55); if (big) fx.shake(); });
    },
  };

  function moveFx(e) {
    const field = document.querySelector('.bfield');
    const a = document.querySelector(`#bf${e.s} .bf-pic`), d = document.querySelector(`#bf${1 - e.s} .bf-pic`);
    if (!field || !a || !d || !a.animate) return Promise.resolve();
    const fr = field.getBoundingClientRect(), ar = a.getBoundingClientRect(), dr = d.getBoundingClientRect();
    const A = { x: ar.left - fr.left + ar.width / 2, y: ar.top - fr.top + ar.height / 2 };
    const D = { x: dr.left - fr.left + dr.width / 2, y: dr.top - fr.top + dr.height / 2 };
    const big = e.power >= 70;
    const lunge = (k, ms) => a.animate([{ translate: '0 0' }, { translate: `${(D.x - A.x) * k}px ${(D.y - A.y) * k}px`, offset: 0.45 }, { translate: '0 0' }], { duration: ms, easing: 'ease-in-out' });

    // Snack Time: green sparkles and + signs float up. Power Up: a fiery aura rises around the pet.
    if (e.kind === 'heal' || e.kind === 'boost') {
      const heal = e.kind === 'heal';
      a.animate([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 700 });
      return runFx(field, A, D, 800, (t, fx) => {
        fx.once('ring', () => fx.ring(A.x, A.y + 40, heal ? 'rgba(90,220,120,.9)' : 'rgba(255,150,50,.9)', 60));
        for (let i = 0; i < 2; i++) {
          const x = A.x + rnd(-45, 45), y = A.y + rnd(0, 45);
          fx.emit(heal ? { x, y, vy: rnd(-90, -50), shape: Math.random() < 0.4 ? 'plus' : 'glow', core: '#fff', color: pick(['#5ee07a', '#a8f0b0', '#2fbf5a']), size: rnd(3, 6), life: 700, add: true }
                       : { x, y, vy: rnd(-140, -70), shape: 'glow', core: '#fff6c8', color: pick(FIRE), size: rnd(5, 9), shrink: 1, life: 600, add: true });
        }
      });
    }
    // Tackle: speed lines, run up, bump with a burst of stars.
    if (!e.type) {
      lunge(0.8, 560);
      return runFx(field, A, D, 520, (t, fx) => {
        if (t < 240) {
          const { c } = fx, k = t / 240, x = A.x + (D.x - A.x) * 0.8 * k, y = A.y + (D.y - A.y) * 0.8 * k, ang = Math.atan2(D.y - A.y, D.x - A.x);
          c.save(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineCap = 'round'; c.lineWidth = 3;
          for (let i = -2; i <= 2; i++) { const ox = -Math.sin(ang) * i * 12, oy = Math.cos(ang) * i * 12; c.beginPath(); c.moveTo(x + ox - Math.cos(ang) * 70, y + oy - Math.sin(ang) * 70); c.lineTo(x + ox - Math.cos(ang) * 30, y + oy - Math.sin(ang) * 30); c.stroke(); }
          c.restore();
        } else fx.once('bump', () => {
          fx.burst(D.x, D.y, 14, { shape: 'star', color: ['#fff', '#ffe27a', '#ffd23f'], size: 5, min: 100, max: 260, life: 450 });
          fx.ring(D.x, D.y + 15, 'rgba(255,255,255,.95)', 50, 5); fx.shake();
        });
      });
    }
    lunge(0.12, 420);
    return runFx(field, A, D, big ? 950 : 800, (PLANS[e.type] || PLANS.grass)(big));
  }

  // A copy of the battle from before the turn, so HP only goes down when each hit lands.
  const snapshot = b => JSON.parse(JSON.stringify({ sides: b.sides, over: false, winner: null, turn: b.turn, seed: b.seed }));
  function applyShown(sh, e) {
    if (e.t === 'switch' || e.t === 'send') { sh.sides[e.s].cur = e.i; if (e.t === 'switch') cur(sh, e.s).boost = 0; }
    else if (e.t === 'hit') cur(sh, e.s).hp = e.hp;
    else if (e.t === 'heal') { cur(sh, e.s).hp = e.hp; cur(sh, e.s).uses--; }
    else if (e.t === 'boost') { cur(sh, e.s).boost++; cur(sh, e.s).uses--; }
  }

  // Show a turn's events one by one.
  async function animate(events, pre) {
    const v = view;
    if (!v) return;
    v.shown = pre || null;
    v.busy = true; draw();
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const nm = s => esc(cur(v.shown || v.b, s).snap.name);
    for (const e of events) {
      if (view !== v) return;
      if (v.shown) applyShown(v.shown, e);
      const who = e.s === v.side ? '' : (v.mode === 'cpu' ? 'Foe ' : `${esc(v.names[1 - v.side])}'s `);
      let line = '';
      if (e.t === 'switch') line = `🔄 ${who}${nm(e.s)} jumps in!`;
      else if (e.t === 'move') line = `${who}${nm(e.s)} used <b>${e.name}</b>!`;
      else if (e.t === 'miss') line = '💨 It missed!';
      else if (e.t === 'fail') line = `😅 ${e.why}`;
      else if (e.t === 'heal') line = `🍪 ${nm(e.s)} healed ${e.amt} HP!`;
      else if (e.t === 'boost') line = `💪 ${nm(e.s)}'s attack went up!`;
      else if (e.t === 'hit') line = `${e.crit ? '💥 Critical hit! ' : ''}${e.eff > 1 ? "🔥 It's super strong!" : e.eff < 1 ? '😐 Not very strong…' : ''} −${e.dmg} HP`;
      else if (e.t === 'faint') line = `😵 ${nm(e.s)} fainted!`;
      else if (e.t === 'send') line = `👉 ${who}${nm(e.s)} jumps in!`;
      if (line) v.log.push(line);
      if (e.t === 'hit') { v.hurt = v.hurt || {}; v.hurt[e.s] = true; }
      draw();
      if (e.t === 'hit') {
        const el = document.getElementById('bf' + e.s);
        if (el) { el.classList.add('hurt'); const n = document.createElement('div'); n.className = 'bdmg'; n.textContent = '−' + e.dmg; el.appendChild(n); }
      }
      if (e.t === 'end') break;
      if (e.t === 'move') { await wait(250); await moveFx(e); }
      else await wait(800);
      if (e.t === 'hit' && v.hurt) { v.hurt[e.s] = false; }
    }
    v.busy = false; v.shown = null;
    if (v.b.over) finish(v);
    draw();
  }

  function finish(v) {
    if (v.done) return;
    v.done = true;
    const won = v.b.winner === v.side;
    const [w, l] = BTL_REWARD[v.mode];
    const coins = won ? w : l;
    state.battleRewarded = state.battleRewarded || [];
    const key = v.mode === 'live' ? v.id : null;
    const fresh = !key || !state.battleRewarded.includes(key);
    if (fresh) {
      if (key) { state.battleRewarded.push(key); state.battleRewarded = state.battleRewarded.slice(-40); }
      state.coins += coins; state.stats.coinsEarned += coins;
      for (const f of v.b.sides[v.side].team) { const p = state.pets.find(x => x.id === f.snap.id); if (p) p.pxp += won ? 8 : 4; }
      addXP(won ? 10 : 4);
      save(); updateHUD();
    }
    if (v.onEnd) v.onEnd(v.b.winner);
    v.log.push(won ? '🏆 You won the battle!' : `😢 ${esc(v.names[1 - v.side])} won this time.`);
    openModal(`<h2>${won ? '🏆 You won!' : '😢 You lost'}</h2>
      <p>${won ? 'Amazing battling! Your pets are proud. 💪' : 'Good try! Your pets learned a lot.'}</p>
      ${fresh ? `<p>You earned <b>🪙 ${coins}</b> and your pets got <b>+${won ? 8 : 4} XP</b>.</p>` : ''}
      <button class="btn" data-close>OK</button>`);
  }

  // Live battle: called by the online part each time the server sends the room.
  function live(room, api) {
    const side = room.me === 'a' ? 0 : 1;
    if (!view || view.id !== room.id) {
      const b = newBattle(room.a_team, room.b_team, room.seed);
      const names = side === 0 ? ['You', room.b.nickname] : [room.a.nickname, 'You'];
      run({ mode: 'live', id: room.id, side, b, applied: 0, names,
        send: act => api.act(room.id, view.b.turn, act), quit: () => api.quit(room.id), onEnd: w => api.end(room.id, w === 0 ? 'a' : 'b'), onClose: api.close });
    }
    const v = view;
    v.room = room;
    if (v.busy) return;
    // play turns both players have chosen that this screen hasn't shown yet
    const full = room.moves.filter(t => t.a && t.b);
    if (v.applied < full.length) {
      const t = full[v.applied]; v.applied++;
      v.sent = false;
      const pre = snapshot(v.b);
      animate(play(v.b, [t.a, t.b]), pre).then(() => { if (view === v && v.room) live(v.room, api); });
      return;
    }
    const pending = room.moves[full.length];
    v.sent = !!(pending && pending[room.me]);
    if (room.status === 'done' && !v.b.over && room.winner) {        // someone ran away (or left)
      v.b.over = true; v.b.winner = room.winner === 'a' ? 0 : 1;
      v.log.push(v.b.winner === v.side ? `🏃 ${esc(v.names[1 - v.side])} ran away!` : '🏳️ You ran away.');
      finish(v);
    } else if (room.status === 'cancelled') { v.b.over = true; v.log.push('This battle was closed.'); }
    v.away = room[room.me === 'a' ? 'b_away' : 'a_away'];
    draw();
    if (v.sent && v.away > 90 && !v.b.over && !v.claimShown) {
      v.claimShown = true;
      openModal(`<h2>😴 ${esc(v.names[1 - v.side])} left?</h2><p>They haven't moved for a while.</p>
        <button class="btn" id="bClaim">🏆 Take the win</button> <button class="btn ghost" data-close>Keep waiting</button>`, box => {
        box.querySelector('#bClaim').onclick = () => { closeModal(); api.quit(room.id); };
      });
    }
  }

  window.PetBattle = { TYPES, STRONG, mult, fighter, newBattle, play, arenaHTML, wireArena, pickTeam, live, current: () => view, redraw: () => draw(), fxTest: e => moveFx(e), typeOf };
})();
