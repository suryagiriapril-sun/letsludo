// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const L = require('../rules.js');

test('track has 52 unique squares', () => {
  assert.strictEqual(L.TRACK.length, 52);
  assert.strictEqual(new Set(L.TRACK.map(String)).size, 52);
});

test('a 6 is needed to leave the yard', () => {
  const g = L.createGame(2);
  assert.deepStrictEqual(L.movableTokens(g, 5), []);
  assert.deepStrictEqual(L.movableTokens(g, 6), [0, 1, 2, 3]);
  const r = L.move(g, 0, 6);
  assert.strictEqual(g.players[0].tokens[0], 0);
  assert.ok(r.extraTurn);
});

test('landing on an opponent sends it home and grants another roll', () => {
  const g = L.createGame(2); // red (start 0) and yellow (start 26)
  g.players[1].tokens[0] = 2; // yellow progress 2 = track square 28
  g.players[0].tokens[0] = 25; // red at square 25
  const r = L.move(g, 0, 3); // red to square 28
  assert.strictEqual(r.captured.length, 1);
  assert.strictEqual(g.players[1].tokens[0], L.YARD);
  assert.ok(r.extraTurn);
});

test('no capture on safe squares', () => {
  const g = L.createGame(2);
  g.players[1].tokens[0] = 8; // yellow on square 34 (star)
  g.players[0].tokens[0] = 30;
  const r = L.move(g, 0, 4);
  assert.strictEqual(r.captured.length, 0);
  assert.strictEqual(g.players[1].tokens[0], 8);
});

test('exact roll needed to finish', () => {
  assert.ok(!L.canMove(54, 3));
  assert.ok(L.canMove(54, 2));
});

test('home column cells line up with each colour', () => {
  for (const c of L.COLORS) {
    const last = L.cellOf(c, L.LAST_TRACK);
    const first = L.cellOf(c, 51);
    assert.strictEqual(Math.abs(last[0] - first[0]) + Math.abs(last[1] - first[1]), 1, c);
  }
});

test('three sixes forfeit the turn', () => {
  const g = L.createGame(2);
  assert.ok(!L.registerRoll(g, 6).forfeit);
  assert.ok(!L.registerRoll(g, 6).forfeit);
  assert.ok(L.registerRoll(g, 6).forfeit);
  L.endTurn(g, false);
  assert.strictEqual(g.current, 1);
  assert.strictEqual(g.sixesInARow, 0);
});

test('game ends with a ranking when one player is left', () => {
  const g = L.createGame(2);
  g.players[0].tokens = [56, 56, 56, 55];
  const r = L.move(g, 3, 1);
  assert.ok(r.playerFinished);
  assert.ok(g.over);
  assert.deepStrictEqual(g.ranking, [0, 1]);
});
