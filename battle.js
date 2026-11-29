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

  // ---------- Move effects: vines, fireballs, a tackle that runs up and bumps... ----------
  const FX = {
    grass:  { e: ['🍃', '🌿'], vine: '#3fa05a' },
    water:  { e: ['💧', '💦'] },
    fire:   { e: ['🔥'] },
    ice:    { e: ['❄️', '🧊'] },
    candy:  { e: ['🍬', '🍭', '🍩'] },
    spooky: { e: ['👻'] },
    sky:    { e: ['⚡'], cloud: true },
    cyber:  { e: ['⚡'], beam: '#3ff0ff' },
    galaxy: { e: ['⭐', '🌟'], rain: true },
  };
  function moveFx(e) {
    const field = document.querySelector('.bfield');
    const a = document.querySelector(`#bf${e.s} .bf-pic`), d = document.querySelector(`#bf${1 - e.s} .bf-pic`);
    if (!field || !a || !d || !a.animate) return Promise.resolve();
    const fr = field.getBoundingClientRect(), ar = a.getBoundingClientRect(), dr = d.getBoundingClientRect();
    const A = { x: ar.left - fr.left + ar.width / 2, y: ar.top - fr.top + ar.height / 2 };
    const D = { x: dr.left - fr.left + dr.width / 2, y: dr.top - fr.top + dr.height / 2 };
    const big = e.power >= 70;
    const add = (html, css) => { const el = document.createElement('div'); el.className = 'bfx'; el.innerHTML = html; Object.assign(el.style, css || {}); field.appendChild(el); return el; };
    const done = (els, ms) => new Promise(r => setTimeout(() => { els.forEach(x => x.remove()); r(); }, ms));
    const lunge = (k, ms) => a.animate([{ translate: '0 0' }, { translate: `${(D.x - A.x) * k}px ${(D.y - A.y) * k}px`, offset: 0.45 }, { translate: '0 0' }], { duration: ms, easing: 'ease-in-out' });

    // Healing and powering up happen on yourself.
    if (e.kind === 'heal' || e.kind === 'boost') {
      const icon = e.kind === 'heal' ? '🍪' : '💪', spark = e.kind === 'heal' ? '💚' : '🔥';
      a.animate([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 600 });
      const els = [0, 1, 2, 3].map(i => {
        const el = add(i ? spark : icon, { left: A.x - 14 + (i - 1.5) * 22 + 'px', top: A.y + 'px' });
        el.animate([{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translateY(-60px)', opacity: 0 }], { duration: 800, delay: i * 90, fill: 'forwards' });
        return el;
      });
      return done(els, 1000);
    }
    // Tackle: run right up to the other pet and bump into it.
    if (!e.type) { lunge(0.8, 520); return done([], 300); }

    const f = FX[e.type] || FX.grass, els = [];
    lunge(0.15, 420);
    if (f.vine) {                                             // vines grow out and whip the other pet
      const paths = [-1, 1].concat(big ? [0] : []).map(k => {
        const mx = (A.x + D.x) / 2 + k * 40, my = (A.y + D.y) / 2 - 60 + k * 30;
        return `<path d="M${A.x} ${A.y} Q${mx} ${my} ${D.x} ${D.y}" stroke="${f.vine}" stroke-width="${big ? 9 : 7}" fill="none" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>`;
      }).join('');
      const svg = add(`<svg width="${fr.width}" height="${fr.height}" viewBox="0 0 ${fr.width} ${fr.height}">${paths}</svg>`, { left: '0', top: '0' });
      svg.querySelectorAll('path').forEach((p, i) => p.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0, offset: 0.55 }, { strokeDashoffset: 0, offset: 0.8 }, { strokeDashoffset: 100 }], { duration: 950, delay: i * 70, easing: 'ease-out', fill: 'forwards' }));
      els.push(svg);
      for (let i = 0; i < (big ? 4 : 2); i++) {
        const leaf = add(f.e[i % 2], { left: D.x - 12 + 'px', top: D.y - 12 + 'px', opacity: '0' });
        leaf.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: `translate(${(i - 1.5) * 28}px,${-30 - i * 8}px) rotate(200deg)`, opacity: 0 }], { duration: 750, delay: 300 });
        els.push(leaf);
      }
      return done(els, 1100);
    }
    if (f.beam) {                                             // a laser beam zaps across
      const len = Math.hypot(D.x - A.x, D.y - A.y), ang = Math.atan2(D.y - A.y, D.x - A.x) * 180 / Math.PI;
      const beam = add('', { left: A.x + 'px', top: A.y + 'px', width: len + 'px', height: (big ? 10 : 6) + 'px', background: f.beam, boxShadow: `0 0 12px ${f.beam}`, borderRadius: '9px', transformOrigin: '0 50%', transform: `rotate(${ang}deg) scaleX(0)` });
      beam.animate([{ transform: `rotate(${ang}deg) scaleX(0)` }, { transform: `rotate(${ang}deg) scaleX(1)`, offset: 0.4 }, { transform: `rotate(${ang}deg) scaleX(1)`, opacity: 1, offset: 0.75 }, { transform: `rotate(${ang}deg) scaleX(1)`, opacity: 0 }], { duration: 650, fill: 'forwards' });
      return done([beam], 700);
    }
    if (f.cloud || f.rain) {                                  // a storm cloud or falling stars land on the other pet
      const n = big ? 5 : 3;
      if (f.cloud) {
        const c = add('🌩️', { left: D.x - 22 + 'px', top: D.y - 90 + 'px', fontSize: '2.6rem' });
        c.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 800, fill: 'forwards' });
        els.push(c);
      }
      for (let i = 0; i < n; i++) {
        const el = add(f.e[i % f.e.length], { left: D.x - 14 + (i - (n - 1) / 2) * 20 + 'px', top: D.y - 70 + 'px', opacity: '0' });
        el.animate([{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translateY(70px)', opacity: 1, offset: 0.85 }, { transform: 'translateY(70px) scale(1.6)', opacity: 0 }], { duration: 600, delay: 150 + i * 70, easing: 'ease-in' });
        els.push(el);
      }
      return done(els, 800 + n * 70);
    }
    // everything else: things fly from the attacker over to the other pet
    const n = big ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const el = add(f.e[i % f.e.length], { left: A.x - 14 + 'px', top: A.y - 14 + 'px', fontSize: big ? '2.2rem' : '1.7rem', opacity: '0' });
      const wob = (i - (n - 1) / 2) * 18;
      el.animate([{ transform: 'translate(0,0) scale(.6)', opacity: 0 }, { opacity: 1, offset: 0.15 },
        { transform: `translate(${(D.x - A.x) / 2 + wob}px,${(D.y - A.y) / 2 - 30 - Math.abs(wob)}px) scale(1)`, offset: 0.5 },
        { transform: `translate(${D.x - A.x}px,${D.y - A.y}px) scale(1.4)`, opacity: 1, offset: 0.9 },
        { transform: `translate(${D.x - A.x}px,${D.y - A.y}px) scale(1.8)`, opacity: 0 }],
        { duration: 800, delay: i * 90, easing: 'linear' });
      els.push(el);
    }
    return done(els, 850 + n * 90);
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

  window.PetBattle = { TYPES, STRONG, mult, fighter, newBattle, play, arenaHTML, wireArena, pickTeam, live, current: () => view, redraw: () => draw(), typeOf };
})();
