/* Pet Pals online: live pet battles with friends (the battle itself is in battle.js). */
(function () {
  const P = window.PPO, S = window.PPO_social, B = window.PetBattle;
  if (!P || !B || window.PPO_battle) return;
  const tok = () => P.session.token;
  let ok = false, off = false, rooms = [], asked = {}, autoJoin = {}, watching = null, timer = null;

  const call = (fn, args) => P.rpc(fn, Object.assign({ p_token: tok() }, args));
  const BMSG = { room_gone: 'That battle is over now.', too_many_rooms: 'You already have 3 battles going. Finish one first!' };
  const oops = e => toast(BMSG[e && e.code] || P.say(e));
  const other = r => (r.me === 'a' ? r.b : r.a) || {};
  const refreshArena = () => { if (currentTab === 'games' && playView === 'arena') render(); };

  async function list() {
    try {
      rooms = await call('pp_battle_list', {});
      const first = !ok; ok = true; off = false;
      if (first) refreshArena();
    } catch (e) { if (!ok && !off) { off = true; refreshArena(); } return; }
    for (const r of rooms) {
      // a friend challenged me: ask once
      if (r.status === 'asking' && r.me === 'b' && !asked[r.id]) { asked[r.id] = true; askPopup(r); }
      // my challenge was accepted: jump into the battle
      if (r.status === 'active' && autoJoin[r.id]) {
        delete autoJoin[r.id];
        if (currentTab !== 'battle' && !activeGame) { toast(`⚔️ ${other(r).nickname} said yes! Battle time!`); join(r.id); }
        else toast(`⚔️ ${other(r).nickname} is ready to battle! Go to Play → Arena.`);
      }
    }
    refreshArena();
  }

  function askPopup(r) {
    openModal(`<h2>⚔️ Battle challenge!</h2><p><b>${esc(r.a.nickname)}</b> wants to battle you!</p>
      <button class="btn" id="bYes">⚔️ Battle!</button> <button class="btn ghost" id="bNo">No thanks</button>`, box => {
      box.querySelector('#bYes').onclick = () => { closeModal(); answer(r.id); };
      box.querySelector('#bNo').onclick = async () => { closeModal(); try { await call('pp_battle_answer', { p_battle: r.id, p_yes: false }); } catch (e) {} list(); };
    });
  }

  function answer(id) {
    B.pickTeam('Pick 3 pets to battle with', async team => {
      try {
        const r = await call('pp_battle_answer', { p_battle: id, p_yes: true, p_pets: team.map(p => p.id) });
        watch(r);
      } catch (e) { oops(e); list(); }
    });
  }

  async function challenge(friendId, team) {
    try {
      const r = await call('pp_battle_open', { p_friend: friendId, p_pets: team.map(p => p.id) });
      if (r.status === 'active') return watch(r);
      autoJoin[r.id] = true;
      toast(`⚔️ Challenge sent to ${other(r).nickname}! Waiting for them…`);
      list();
    } catch (e) { oops(e); }
  }

  async function join(id) {
    try { watch(await call('pp_battle_view', { p_battle: id })); } catch (e) { oops(e); list(); }
  }
  async function cancel(id) {
    try { await call('pp_battle_quit', { p_battle: id }); } catch (e) {}
    delete autoJoin[id]; list();
  }

  // While a battle is on screen, keep asking the server for the other player's moves.
  const api = {
    act: async (id, turn, act) => {
      try { show(await call('pp_battle_act', { p_battle: id, p_turn: turn, p_act: act })); }
      catch (e) { if (e.code !== 'resync') oops(e); pollNow(); throw e; }
    },
    quit: async id => { try { show(await call('pp_battle_quit', { p_battle: id })); } catch (e) { oops(e); } },
    end: async (id, w) => { try { await call('pp_battle_end', { p_battle: id, p_winner: w }); } catch (e) {} list(); },
    close: () => { watching = null; clearTimeout(timer); list(); },
  };
  function show(r) { if (watching === r.id) B.live(r, api); }
  function watch(r) {
    watching = r.id;
    B.live(r, api);
    pollNow();
  }
  async function pollNow() {
    clearTimeout(timer);
    if (!watching) return;
    const id = watching;
    try {
      const r = await call('pp_battle_view', { p_battle: id });
      show(r);
      if (r.status !== 'active') { watching = null; list(); return; }
    } catch (e) { /* try again soon */ }
    if (watching === id) timer = setTimeout(pollNow, 1500);
  }

  window.PPO_battle = {
    ready: () => ok,
    off: () => off,
    friends: () => (S && S.friends ? S.friends() || [] : []),
    open: () => rooms,
    challenge, answer, join, cancel,
  };
  list();
  setInterval(() => { if (!document.hidden && !watching) list(); }, 8000);
})();
