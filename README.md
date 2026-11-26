# LetsLudo

A Ludo board game for 2 to 4 players sharing one device (pass-and-play). Plain HTML, CSS and JavaScript with no build step.

## Play

Open `index.html` in any modern browser. To host it, turn on GitHub Pages for this repository (Settings → Pages → deploy from the `main` branch, root folder).

Roll with the dice button or the Space key, then tap a highlighted token to move it. When there is only one possible move, it is made for you.

## Rules used

- A 6 is needed to bring a token out of the yard onto its start square.
- Tokens move clockwise around the board, then up their own coloured home column to the centre.
- Landing on an opponent's token sends it back to its yard. Start squares and star squares are safe.
- Rolling a 6, capturing, or getting a token home earns another roll. Three 6s in a row ends the turn.
- The exact number is needed to reach the centre.
- Play continues after the first winner until every place is decided.

Ludo has many house rules. These choices are ours: extra rolls for captures and for getting a token home, the three-sixes rule, and tokens of different colours sharing a safe square (there are no blocks).

## Code

- `rules.js` holds the game rules with no DOM code.
- `game.js` draws the board and runs turns.
- `style.css` is the styling.
- `test/rules.test.js` tests the rules: run `node --test`.
