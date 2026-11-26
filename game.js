// LetsLudo browser UI. Game rules live in rules.js (window.Ludo).
(function () {
  'use strict';
  const L = window.Ludo;
  const $ = (id) => document.getElementById(id);

  const YARD_ORIGIN = { red: [0, 0], green: [0, 9], yellow: [9, 9], blue: [9, 0] };
  const YARD_SLOTS = [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]];
  // Where finished tokens rest inside the centre triangle of their colour.
  const FINISH_SPOT = { red: [7, 6.2], green: [6.2, 7], yellow: [7, 7.8], blue: [7.8, 7] };
  const STEP_MS = 140;

  let game = null;
  let phase = 'roll'; // roll | pick | busy | over
  let roll = null;
  let movable = [];
  let tokenEls = []; // tokenEls[player][token]
  let override = null; // { player, token, progress } while a token is animating
  let selectedCount = 4;
  let forcedRoll = null; // test hook only

  // ---------- Setup ----------
  function renderNameFields() {
    const colors = L.SEATS[selectedCount];
    $('nameFields').innerHTML = colors.map((c, i) => `
      <label><span class="swatch" style="background:var(--${c})"></span>
      <input id="name${i}" maxlength="16" placeholder="${cap(c)}" aria-label="${cap(c)} player name"></label>`).join('');
  }

  document.querySelectorAll('.count-picker button').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCount = Number(btn.dataset.count);
      document.querySelectorAll('.count-picker button').forEach((b) => b.classList.toggle('selected', b === btn));
      renderNameFields();
    });
  });

  $('startBtn').addEventListener('click', () => {
    const names = L.SEATS[selectedCount].map((_, i) => $('name' + i).value.trim());
    startGame(selectedCount, names);
  });
  $('newGameBtn').addEventListener('click', showSetup);
  $('playAgainBtn').addEventListener('click', () => {
    $('winner').hidden = true;
    startGame(game.players.length, game.players.map((p) => p.name));
  });

  function showSetup() {
    $('setup').hidden = false;
    $('game').hidden = true;
    $('newGameBtn').hidden = true;
    $('winner').hidden = true;
  }

  function startGame(count, names) {
    game = L.createGame(count, names);
    phase = 'roll';
    roll = null;
    movable = [];
    override = null;
    $('log').innerHTML = '';
    $('setup').hidden = true;
    $('game').hidden = false;
    $('newGameBtn').hidden = false;
    buildBoard();
    log(`New game: ${game.players.map((p) => p.name).join(', ')}.`);
    render();
  }

  // ---------- Board ----------
  function buildBoard() {
    const board = $('board');
    board.innerHTML = '';
    const special = new Map(); // "r,c" -> classes
    L.TRACK.forEach(([r, c], i) => {
      const cls = ['track'];
      if (L.SAFE.has(i)) cls.push('safe');
      for (const color of L.COLORS) if (L.START[color] === i) cls.push(color, 'start');
      special.set(r + ',' + c, cls);
    });
    for (const color of L.COLORS) {
      for (const [r, c] of L.HOME_COLUMN[color]) special.set(r + ',' + c, ['home', color]);
    }
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const cls = special.get(r + ',' + c);
        if (!cls) continue; // yards and centre are drawn as larger blocks
        const el = document.createElement('div');
        el.className = 'cell ' + cls.join(' ');
        el.style.gridArea = `${r + 1} / ${c + 1}`;
        board.appendChild(el);
      }
    }
    for (const color of L.COLORS) {
      const [r, c] = YARD_ORIGIN[color];
      const yard = document.createElement('div');
      yard.className = 'yard ' + color;
      yard.dataset.color = color;
      yard.style.gridArea = `${r + 1} / ${c + 1} / span 6 / span 6`;
      yard.innerHTML = '<div class="yard-inner"></div>';
      board.appendChild(yard);
    }
    const center = document.createElement('div');
    center.className = 'center';
    board.appendChild(center);

    const layer = document.createElement('div');
    layer.className = 'tokens';
    board.appendChild(layer);
    tokenEls = game.players.map((pl, pi) => pl.tokens.map((_, ti) => {
      const el = document.createElement('button');
      el.className = 'token ' + pl.color;
      el.setAttribute('aria-label', `${pl.name} token ${ti + 1}`);
      el.innerHTML = '<span></span>';
      el.addEventListener('click', () => onTokenClick(pi, ti));
      layer.appendChild(el);
      return el;
    }));
  }

  function progressOf(pi, ti) {
    if (override && override.player === pi && override.token === ti) return override.progress;
    return game.players[pi].tokens[ti];
  }

  function spotFor(color, progress, ti) {
    if (progress === L.YARD) {
      const [or, oc] = YARD_ORIGIN[color];
      return [or + YARD_SLOTS[ti][0], oc + YARD_SLOTS[ti][1]];
    }
    if (progress === L.FINISH) return FINISH_SPOT[color];
    return L.cellOf(color, progress);
  }

  function renderTokens() {
    const groups = new Map();
    game.players.forEach((pl, pi) => pl.tokens.forEach((_, ti) => {
      const p = progressOf(pi, ti);
      const [r, c] = spotFor(pl.color, p, ti);
      const key = p === L.YARD ? `yard${pi}-${ti}` : `${r},${c}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ pi, ti, r, c });
    }));
    for (const list of groups.values()) {
      list.forEach(({ pi, ti, r, c }, k) => {
        const el = tokenEls[pi][ti];
        let dr = 0, dc = 0, scale = 1;
        if (list.length > 1) {
          // Fan out tokens sharing a square so each stays clickable.
          scale = 0.72;
          const angle = (k / list.length) * Math.PI * 2 - Math.PI / 2;
          dr = Math.sin(angle) * 0.22;
          dc = Math.cos(angle) * 0.22;
        }
        el.style.top = ((r + dr) * 100) / 15 + '%';
        el.style.left = ((c + dc) * 100) / 15 + '%';
        el.style.transform = `scale(${scale})`;
        const canPick = phase === 'pick' && pi === game.current && movable.includes(ti);
        el.classList.toggle('movable', canPick);
        el.classList.toggle('moving', !!override && override.player === pi && override.token === ti);
        el.disabled = !canPick;
      });
    }
  }

  // ---------- Panel ----------
  function renderDice(value) {
    const layout = {
      1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9],
    }[value] || [];
    $('dice').innerHTML = Array.from({ length: 9 }, (_, i) =>
      layout.includes(i + 1) ? `<i class="pip" style="grid-area:${Math.floor(i / 3) + 1}/${(i % 3) + 1}"></i>` : '').join('');
  }

  function render() {
    const pl = game.players[game.current];
    $('turn').innerHTML = `<span class="swatch" style="background:var(--${pl.color})"></span>${esc(pl.name)}'s turn`;
    $('dice').disabled = phase !== 'roll';
    $('dice').style.borderColor = `var(--${pl.color})`;
    renderDice(roll);
    $('hint').textContent =
      phase === 'roll' ? 'Tap the dice or press Space to roll' :
      phase === 'pick' ? `You rolled ${roll}. Pick a token to move.` : '';
    document.querySelectorAll('.yard').forEach((y) => y.classList.toggle('active', y.dataset.color === pl.color));
    $('players').innerHTML = game.players.map((p, i) => {
      const home = p.tokens.filter((t) => t === L.FINISH).length;
      const place = game.ranking.indexOf(i);
      const status = place >= 0 ? ordinal(place + 1) : `${home}/4 home`;
      return `<li class="${i === game.current && !game.over ? 'current' : ''}">
        <span class="swatch" style="background:var(--${p.color})"></span>${esc(p.name)}
        <span class="count">${status}</span></li>`;
    }).join('');
    renderTokens();
  }

  function log(text) {
    const li = document.createElement('li');
    li.textContent = text;
    $('log').prepend(li);
  }

  // ---------- Turn flow ----------
  function rollDice() {
    if (!game || phase !== 'roll') return;
    phase = 'busy';
    render();
    const dice = $('dice');
    dice.classList.add('rolling');
    const spin = setInterval(() => renderDice(1 + Math.floor(Math.random() * 6)), 70);
    setTimeout(() => {
      clearInterval(spin);
      dice.classList.remove('rolling');
      roll = forcedRoll || 1 + Math.floor(Math.random() * 6);
      forcedRoll = null;
      afterRoll();
    }, 450);
  }

  function afterRoll() {
    const pl = game.players[game.current];
    if (L.registerRoll(game, roll).forfeit) {
      log(`${pl.name} rolled a third 6 in a row and loses the turn.`);
      return finishTurn(false, 700);
    }
    movable = L.movableTokens(game, roll);
    if (movable.length === 0) {
      log(`${pl.name} rolled ${roll}: no moves.`);
      return finishTurn(roll === 6, 700);
    }
    phase = 'pick';
    render();
    // Auto-move when every option is the same move (e.g. only one token, or all in the yard).
    const options = new Set(movable.map((ti) => pl.tokens[ti]));
    if (options.size === 1) setTimeout(() => moveToken(movable[0]), 350);
  }

  function onTokenClick(pi, ti) {
    if (phase !== 'pick' || pi !== game.current || !movable.includes(ti)) return;
    moveToken(ti);
  }

  function moveToken(ti) {
    if (phase !== 'pick') return;
    phase = 'busy';
    const pi = game.current;
    const pl = game.players[pi];
    const from = pl.tokens[ti];
    const to = L.destination(from, roll);
    const path = [];
    for (let p = from === L.YARD ? 0 : from + 1; p <= to; p++) path.push(p);

    let step = 0;
    const tick = () => {
      if (step < path.length) {
        override = { player: pi, token: ti, progress: path[step++] };
        render();
        setTimeout(tick, STEP_MS);
        return;
      }
      override = null;
      const result = L.move(game, ti, roll);
      describe(pl, roll, result);
      movable = [];
      if (game.over) {
        phase = 'over';
        render();
        return setTimeout(showWinner, 600);
      }
      finishTurn(result.extraTurn, 250);
    };
    tick();
  }

  function describe(pl, value, result) {
    let text = `${pl.name} rolled ${value}`;
    if (result.from === L.YARD) text += ' and brought a token out';
    else if (result.reachedHome) text += ' and got a token home';
    else text += ' and moved';
    if (result.captured.length) {
      const names = result.captured.map((h) => game.players[h.player].name).join(' and ');
      text += `, capturing ${names}`;
    }
    log(text + '.');
    if (result.playerFinished) log(`${pl.name} finished in ${ordinal(game.ranking.length)} place!`);
    if (result.extraTurn) log(`${pl.name} rolls again.`);
  }

  function finishTurn(extraTurn, delay) {
    phase = 'busy';
    render();
    setTimeout(() => {
      L.endTurn(game, extraTurn);
      phase = 'roll';
      render();
    }, delay);
  }

  function showWinner() {
    const first = game.players[game.ranking[0]];
    $('winnerTitle').textContent = `${first.name} wins!`;
    $('winnerList').innerHTML = game.ranking.map((pi) => {
      const p = game.players[pi];
      return `<li><span class="swatch" style="display:inline-block;vertical-align:middle;margin-right:8px;background:var(--${p.color})"></span>${esc(p.name)}</li>`;
    }).join('');
    $('winner').hidden = false;
  }

  $('dice').addEventListener('click', rollDice);
  document.addEventListener('keydown', (e) => {
    if ((e.code === 'Space' || e.code === 'Enter') && phase === 'roll' && !$('game').hidden) {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      e.preventDefault();
      rollDice();
    }
  });

  // ---------- Helpers ----------
  function cap(s) { return s[0].toUpperCase() + s.slice(1); }
  function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n] || 'th'); }
  function esc(s) { return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }

  // Test hook: lets automated tests force dice values.
  window.LetsLudo = {
    get game() { return game; },
    get phase() { return phase; },
    setNextRoll(v) { forcedRoll = v; },
  };

  renderNameFields();
})();
