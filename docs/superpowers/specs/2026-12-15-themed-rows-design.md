# Themed rows

Status: approved and built on 15 December 2026. The README describes the game as it now works.

What changed while building:

- **More players.** The roster was missing 260 famous players (114 football, 146 NBA), so correct answers would have been refused. They were added, for 1,629 in total.
- **No repeats within a week.** Themed questions came back too often, so a board now avoids the questions asked in the days around it.
- **Higher minimums.** With more players, rows 1–4 need at least 38, 26, 16 and 10 answers, or the row below could not always be tighter.
- **Surnames are read whole.** Gilgeous-Alexander counts as G, not A.

The numbers below are from before the build.

## Goal

A casual fan of the big clubs and the NBA should be able to play the whole board. Today the hard rows are hard because the answers are obscure. They should be hard because you have to connect two things you already know.

## What changes for the player

A row has one theme, and each sport gets its own question about it. The board stays at 5 tickets, 2 sports and 12 guesses.

| Row | Theme | Football | NBA | Answers (football / NBA) |
|---|---|---|---|---|
| 1 | Plays up front | Forward or striker | Small or power forward | 279 / 166 |
| 2 | Giants | Played for Liverpool | Played for the Bulls | 59 / 48 |
| 3 | Winners | World Cup winner born in the 1980s | All-Star born in the 1980s | 21 / 31 |
| 4 | Big club, big prize | Barcelona + World Cup winner | Lakers + Olympic gold with the USA | 22 / 14 |
| 5 | Switched sides | Real Madrid + Man Utd | Heat + Cavaliers | 9 / 7 |

On the ticket, the theme is the row heading and each question sits in its own cell. The open ticket, the info panel and the end-of-game answers show the same question.

"Barcelona + World Cup winner" means the player did both at some point. They need not have happened together. The info panel will say so.

## Approaches considered

1. **Themed pairs (chosen).** Keeps football × NBA and gives the hard rows familiar questions.
2. **One sport per board.** Simpler, but loses what makes the game different from existing grid games.
3. **Keep shared questions and only remove the obscure ones.** Too few are left: 3 for row 5, all about spelling.

## The themes

| Theme | Football | NBA |
|---|---|---|
| Giants | 15 big clubs | 18 teams |
| The prize | World Cup, Champions League, Euros, Ballon d'Or | All-Star, MVP, Finals MVP, Olympic gold, Hall of Fame, No. 1 pick |
| Winners by decade | a prize + decade of birth | a prize + decade of birth |
| Club by decade | a club + decade of birth | a team + decade of birth |
| Big club, big prize | a club + a prize | a team + a prize |
| Switched sides | two clubs | two teams |

Football clubs: Real Madrid, Barcelona, Atlético, Man Utd, Man City, Chelsea, Arsenal, Liverpool, Tottenham, Bayern, Dortmund, Juventus, Inter, Milan, PSG.

NBA teams: Lakers, Celtics, Bulls, Warriors, Heat, Knicks, Spurs, Rockets, Cavaliers, 76ers, Mavericks, Thunder, Suns, Clippers, Nets, Bucks, Raptors, Nuggets.

## Difficulty

Every question must have enough **famous** answers: at least 5 on rows 1–3 and at least 3 on rows 4–5.

- Famous in football: among the 150 players with the most Wikipedia languages.
- Famous in the NBA: the same test, and also an All-Star. Without that, foreign role players count as famous.

Less famous players are still correct answers and still score more. The current limits on answers per row stay, and each row must still be tighter than the one above.

Questions that pass these rules:

| Row | Shared questions today | Themed, football | Themed, NBA |
|---|---|---|---|
| 4 | 13 | 80 | 88 |
| 5 | 3 | 91 | 126 |

## How a board is put together

- Rows 4 and 5 are always themed, and so is at least one of rows 1–3.
- A club appears at most once on a board, and so does each theme.
- At most one spelling row, on rows 1–3 only, and on no more than half of the boards. That is about 1 row in 10; letter rows alone are 1 in 3 today.
- Shared questions such as decade, country and position stay on rows 1–3.

## Data

Clubs and prizes come from each player's English Wikipedia categories. In the test they covered 1,317 of 1,374 players, and club names were consistent. Our earlier source, Wikidata, listed Barcelona, Arsenal and PSG twice each and lacked 13 of 72 Lakers.

Rejecting a correct answer is the worst mistake this game can make, so:

1. **Fix existing errors first.** The live game has wrong birth years for Sergio Ramos (1941), Harry Maguire (1928), Rodri, Marcelo, Rafael Márquez and Michael Owen. Lu Dort is in the list twice.
2. **Match every player to the right person.** The test mixed up Ronaldo and Ronaldinho. The script will compare name, sport and birth year, and report any conflict.
3. **Fill the 57 gaps.** A famous player with no club data fails the tests.
4. **Check by hand** the Ballon d'Or and MVP lists, and every two-club question used on row 5.

Transfers will date the data. Re-running the script refreshes it, and the result is saved in the project, so the game still needs no server.

## Code

- `src/engine/categories.ts`: a row can carry a separate label and hint for each sport; new theme questions. Checking an answer already works per player, so the guess logic stays as it is.
- `src/engine/grid.ts`, `levels.ts`: the famous-answer minimum and the board rules above.
- `src/data`, `scripts/enrich-roster.ts`: clubs and prizes for each player; the fixes above.
- `src/ui`: the question inside each cell, the open ticket, the info panel and the results.

## Tests

- 365 days of boards meet every rule above.
- Known answers are accepted (Beckham for Real Madrid + Man Utd) and wrong ones rejected (Messi for the same question).
- No player is stored twice, and no birth year is out of range.
- The longest questions fit at 320px, in light and dark.

## Not included

NBA championship winners (Wikipedia has no category for them), players' numbers, teammates, new sports, and the app's name.
