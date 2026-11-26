// Ludo rules engine. Pure logic, no DOM, so it runs in the browser and in Node tests.
//
// Token progress values:
//   -1        in the yard
//   0..50     on the shared track, counted from the player's own start square
//   51..55    in the player's home column
//   56        finished (reached the centre)
(function (root) {
  'use strict';

  // The 52 shared track squares as [row, col] on a 15x15 grid, clockwise,
  // starting at Red's start square.
  const TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7],
    [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14],
    [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7],
    [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0],
    [6, 0],
  ];

  const COLORS = ['red', 'green', 'yellow', 'blue']; // clockwise turn order
  const START = { red: 0, green: 13, yellow: 26, blue: 39 };
  // Start squares plus one star square per arm are safe from capture.
  const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
  const HOME_COLUMN = {
    red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  };
  const LAST_TRACK = 50;
  const FINISH = 56;
  const YARD = -1;

  // Which colours play for each player count. 2 players sit opposite each other.
  const SEATS = {
    2: ['red', 'yellow'],
    3: ['red', 'green', 'yellow'],
    4: ['red', 'green', 'yellow', 'blue'],
  };

  function trackIndex(color, progress) {
    if (progress < 0 || progress > LAST_TRACK) return null;
    return (START[color] + progress) % TRACK.length;
  }

  function createGame(playerCount, names) {
    const colors = SEATS[playerCount];
    if (!colors) throw new Error('Ludo needs 2 to 4 players');
    return {
      players: colors.map((color, i) => ({
        color,
        name: (names && names[i]) || color[0].toUpperCase() + color.slice(1),
        tokens: [YARD, YARD, YARD, YARD],
      })),
      current: 0,
      sixesInARow: 0,
      ranking: [], // player indexes in finishing order
      over: false,
    };
  }

  function canMove(progress, roll) {
    if (progress === YARD) return roll === 6;
    if (progress === FINISH) return false;
    return progress + roll <= FINISH; // exact roll needed to finish
  }

  function movableTokens(game, roll) {
    const p = game.players[game.current];
    return p.tokens.map((t, i) => (canMove(t, roll) ? i : -1)).filter((i) => i >= 0);
  }

  function destination(progress, roll) {
    return progress === YARD ? 0 : progress + roll;
  }

  // Opponent tokens sitting on the given shared-track square.
  function tokensOnSquare(game, square) {
    const found = [];
    game.players.forEach((pl, pi) => {
      pl.tokens.forEach((t, ti) => {
        if (trackIndex(pl.color, t) === square) found.push({ player: pi, token: ti });
      });
    });
    return found;
  }

  function isDone(player) {
    return player.tokens.every((t) => t === FINISH);
  }

  // Apply a move. Returns what happened so the UI can animate and report it.
  function move(game, tokenIdx, roll) {
    const pi = game.current;
    const player = game.players[pi];
    const from = player.tokens[tokenIdx];
    if (!canMove(from, roll)) throw new Error('Illegal move');
    const to = destination(from, roll);
    player.tokens[tokenIdx] = to;

    const captured = [];
    const square = trackIndex(player.color, to);
    if (square !== null && !SAFE.has(square)) {
      for (const hit of tokensOnSquare(game, square)) {
        if (hit.player !== pi) {
          game.players[hit.player].tokens[hit.token] = YARD;
          captured.push(hit);
        }
      }
    }

    const reachedHome = to === FINISH;
    let playerFinished = false;
    if (reachedHome && isDone(player) && !game.ranking.includes(pi)) {
      game.ranking.push(pi);
      playerFinished = true;
    }
    const remaining = game.players.map((_, i) => i).filter((i) => !game.ranking.includes(i));
    if (remaining.length <= 1) {
      game.ranking.push(...remaining);
      game.over = true;
    }

    const extraTurn = !game.over && !playerFinished && (roll === 6 || captured.length > 0 || reachedHome);
    return { from, to, captured, reachedHome, playerFinished, extraTurn };
  }

  // Register a roll. Returns { forfeit } when this is the third six in a row.
  function registerRoll(game, roll) {
    if (roll === 6) game.sixesInARow += 1;
    else game.sixesInARow = 0;
    if (game.sixesInARow >= 3) return { forfeit: true };
    return { forfeit: false };
  }

  function endTurn(game, extraTurn) {
    if (game.over) return;
    if (extraTurn && !game.ranking.includes(game.current)) return;
    game.sixesInARow = 0;
    const n = game.players.length;
    let next = game.current;
    do { next = (next + 1) % n; } while (game.ranking.includes(next));
    game.current = next;
  }

  // Board coordinates [row, col] (top-left of the cell) for a token, or null when in yard/finished.
  function cellOf(color, progress) {
    if (progress === YARD || progress === FINISH) return null;
    if (progress <= LAST_TRACK) return TRACK[trackIndex(color, progress)];
    return HOME_COLUMN[color][progress - LAST_TRACK - 1];
  }

  const api = {
    TRACK, COLORS, START, SAFE, HOME_COLUMN, LAST_TRACK, FINISH, YARD, SEATS,
    trackIndex, createGame, canMove, movableTokens, destination, move,
    registerRoll, endTurn, cellOf, isDone,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ludo = api;
})(typeof window !== 'undefined' ? window : globalThis);
