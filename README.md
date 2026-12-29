# Ball Knowledge

A daily football and basketball board that opens one row at a time. Two columns,
five rows: name an athlete for each sport, fill the row, and the next one opens
beneath it, narrower than the one above.

```
                     FOOTBALL                     NBA                     answers
HOLDS THE BACK       Keeper or defender           Center                  284 / 221
GIANTS               Played for Tottenham         Played for the Nets      64 / 86
BIG CLUB, BIG PRIZE  Chelsea + Champions League   Mavericks + All-Star     56 / 45
CLUB AND DECADE      Barcelona, born in 1970s     Celtics, born in 1970s   21 / 17
SWITCHED SIDES       Juventus + PSG               Heat + Raptors           10 / 11
```

Twelve guesses for the whole board, right or wrong. How far down you get is the
score; rarity is the tiebreaker.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 144 tests
npm run build      # typecheck, then bundle to dist/
```

The build output is a static site with no backend — the whole game, database
included, is ~85 KB gzipped.

### Why Vite 6 and not 8

**Do not upgrade Vite past 6.x without upgrading Node first.** Vite 7 and 8
require Node `^20.19.0 || >=22.12.0`; this machine runs 20.12.2. Vite 8 also
pulls in rolldown, whose native binding declares the same floor — and npm
*silently skips* optional dependencies whose engines do not match, so the binding
never installs and Vitest dies with a misleading "npm has a bug related to
optional dependencies" message. It is not an npm bug; it is the Node version.

Vite 6.4.3 ships the patched `esbuild ^0.25.0`, clears the advisory
(GHSA-67mh-4wv8-2f99) and runs on Node 20.12. `npm audit` reports zero
vulnerabilities on this pairing. Once Node is on 20.19+/22.12+, Vite 8 and
Vitest 4 become available.

## The daily run (rough version)

`/daily.html`, next to the board. One theme a day asked of both sports, five
picks shared between them, at least one in each. A pick pays 10 to 100 by how
well known the name is among the right answers; a wrong one pays nothing. The
weaker sport counts twice, and the total becomes a score out of 100. The rules
are in [daily.ts](src/engine/daily.ts), the questions in
[daily.ts](src/data/daily.ts). `/daily.html?try=1` to `?try=7` plays any theme
without saving it.

Answers are read from Wikipedia tables by
`npx vite-node scripts/build-stats.ts`, which checks its head count where the
article gives one and stops if an answer is missing from the roster.

## How it works

### Athletes are records, not per-cell lists

The original prototype hand-wrote a list of names for each region × sport cell.
That does not scale: adding a region means writing a new list per sport, and the
same player can drift between classifications.

Here each athlete is a record, and categories are predicates over those records.
A cell's pool is the intersection of two of them. This is what made adding a
whole sport cheap — one roster file plus one line in `sports.ts`, no engine
changes — and, when three of them were cut again, what made removing one cheap
too. It is also what makes a new axis a matter of adding categories. A whole row of the board is
a pool window plus a group cap: see [levels.ts](src/engine/levels.ts).

Rosters live in [src/data/rosters/](src/data/rosters/) as pipe-delimited text:

```
Name | Country | pop | alias; alias
Sadio Mane|Senegal|30|Sadio Mané
```

`pop` is a rough estimate of how many players would think of that athlete, and
only orders search results. A malformed row throws at module load rather than
disappearing silently.

Current database: **1629 athletes**, 924 football and 705 NBA. The last 260 were
added by comparing the roster with the most famous players missing from it, since
refusing a correct answer is the worst mistake this game can make.

### Rarity is scored against the question

An answer is ranked against the other correct answers to the same question. The
best known is worth 10 points, the least known 100, and the rest fall between.
For "Man Utd + Champions League winner", Cristiano Ronaldo is 10 and Park Ji-sung
about 60. See [scoring.ts](src/engine/scoring.ts).

Fame is the number of Wikipedia languages that cover a player, with NBA All-Stars
always ahead of players who never were one. Without that, role players from abroad
outrank most All-Stars.

The old score was `100 - pop`, one hand-made number per athlete whatever the
question. Nine footballers in ten scored over 90, so it hardly separated anyone.

What it still cannot see is whether a player comes to mind *for that question*.
George Weah is famous, but few remember him at Chelsea. Only counting real
answers fixes that.

### Themed rows: one theme, a question per sport

The hard rows used to be hard because the answers were obscure. "Ukraine" has
twelve footballers here, and a casual fan of the big clubs knows one or two.
A question that both sports share and that stays narrow is nearly always about
geography or spelling: only three were left for the last row, all spelling.

So a row now has one theme and each sport gets its own question about it. The
narrow rows are hard because you must connect two things you already know.

| theme | football | NBA |
|---|---|---|
| Giants | Played for Liverpool | Played for the Bulls |
| The prize | Won the Ballon d'Or | Won MVP |
| Winners | World Cup winner, born in the 1980s | All-Star, born in the 1980s |
| Club and decade | Man Utd, born in the 1990s | Heat, born in the 1990s |
| Club and position | Juventus, midfielder | Warriors, point guard |
| Big club, big prize | Barcelona + World Cup winner | Lakers + Olympic gold |
| Switched sides | Real Madrid + Man Utd | Heat + Cavaliers |

The fifteen clubs, eighteen teams and their prizes are listed in
[career.ts](src/data/career.ts), and the themes are in
[themes.ts](src/engine/themes.ts). "Barcelona + World Cup winner" means the
player did both at some point, not together, and the info panel says so.

**Every question needs famous answers.** Five on rows 1-3 and three on rows 4-5.
Famous means among the 150 athletes of that sport with the most Wikipedia
languages, and for the NBA also an All-Star; without that, role players from
abroad count as famous. Anyone else who fits is still a correct answer, and
scores more.

**What a board may hold:**

- Rows 4 and 5 are always themed, and so is at least one of rows 1-3.
- Each theme, club and prize appears at most once.
- No cell gives away another: in neither column may one question contain another.
- At most one spelling row, only on rows 1-3, and on about half of the boards.
- At most one row about a decade of birth, on about two boards in three. Left to
  chance they were four rows in ten, most of them the 1980s.
- No question returns within a week. Even weeks are drawn on their own and odd
  weeks around both neighbours, so any day's board can be built without chaining
  back to day one. If nothing fresh fits, the board is redrawn; a repeat is the
  last resort, about one question in several thousand.

### Shared rows

These ask both sports the same thing, and live on rows 1-3.

| group | examples |
|---|---|
| **Blend — two conditions at once** | Up front · 1990s, Runs the play · Africa |
| **Country cluster** | Former Yugoslavia, Former Soviet Union, Baltic states, West Africa |
| Role — the same job in both sports | Plays up front, Runs the play, Holds the back |
| Region | Africa, Eastern Europe, Asia & Oceania |
| Country | 22 of them: Latvia, Lithuania, Slovenia, Greece, Ukraine, China... |
| Born decade | Born pre-1970, Born 2000s |
| Surname / given-name initial | Surname E, Given name S |
| Surname ending letter | Surname ends C, Surname ends T |
| Surname contains a letter | Surname has Z, Surname has J, Surname has W |
| Wikipedia reach | Global name, Deep cut |

`country -> region` resolves through one table in [regions.ts](src/data/regions.ts),
so classification is auditable in one place. Country and letter rows are
**generated, not hand-listed**: the set grows with the roster and can never
contain a heading no board can use.

**Clusters group countries the way the two sports actually talk about them.**
"Western Europe" is a cartographer's bucket; "the former Yugoslavia" is a thing
fans of both games have opinions about, and it is one of the very few groupings
deep on both sides of this board — 38 footballers against 50 NBA players. The
former Soviet Union is 40 and 38, the Baltic states 16 and 20. These are
hand-written rather than generated, because the whole point is that a person
decided these countries belong together.

**A surname is the last word of the name, whole.** Gilgeous-Alexander is a G,
"Porter Jr" is a P, and Son Heung-min is an S. Splitting on hyphens once filed
Caldwell-Pope under P and refused him for C. Family-name-first players are listed
by hand in [categories.ts](src/engine/categories.ts).

Every cluster names its members under the heading, and so does every region: a
grouping whose membership you have to guess is worse than no grouping. The lists
are ordered by roster depth rather than alphabetically, because they get
truncated to fit and the first names are the whole message — alphabetical made
"Eastern Europe" read *"Albania, Armenia, Azerbaijan +20"*, three countries with
four players between them, hiding Serbia, Croatia and Ukraine.

**Blends are what stopped the board being a spelling test.** A blend asks two
conditions at once ("from the former Yugoslavia *and* born in the nineties"),
which is a different and harder act than either alone. They are a declared
product of places, periods and roles. Only pairings that read as one
question are generated — a place and an era is a person you can picture, a
surname letter and a birth decade is two questions stapled together. A
blend is a strict subset of both its parents, so a nesting check keeps
"Eastern Europe" off any board showing "Eastern Europe · 1980s". They carry
their own group, so the per-group cap stops a board becoming nothing but
compounds.

**Roles are the only rows where the two columns rhyme.** A midfielder and a
point guard are the same idea in two different games, and no other row can ask
that. Wikidata's P413 is ~98% populated in both sports, but they use entirely
separate entities — football's forward is `Q280658`, the NBA's small forward is
`Q308879` — so there is no shared value to key on and the bridge is drawn by
hand in [categories.ts](src/engine/categories.ts). Positions are stored raw
rather than pre-bucketed, so that mapping can be rethought without another
fetch, and filtered to a vocabulary on the way in because P413 is not confined
to the sport an athlete is filed under: Michael Jordan carries `outfielder`.

On their own the three roles are broad enough for row one and nothing else —
331 forwards in football, 319 in the NBA — so blending is what carries them
down the board.

### Cut after playing rather than measuring

Six families were measured as viable, shipped, and then removed because they
were not *fun*. Viability is a floor, not a reason.

| cut | was | why |
|---|---|---|
| Exact birth years | 32 rows | Nobody enjoys recalling a birth year to the year |
| Consecutive year pairs | 33 rows | Same, with extra bookkeeping |
| World Cup / Olympic year | 2 rows | A cute rule that reads as arbitrary in play |
| Shares a birth city | 1 row + 14 blends | The pairings that justify it are invisible from the heading |
| Born in a capital | 1 row + 11 blends | A fact about a city, not about an athlete |
| Triple national | 1 row | Viable at 7 and 8, and unguessable |
| Height | 2 rows | Guessing, not knowing |
| Dual national | 1 row + blends | Nobody knows who holds two passports |
| Name shape | 7 rows | "Names same length" is counting letters, not knowing players |

That is 65 of 72 date rows gone. They had been carrying the deep end — the
windows for rows 3 and 4 fell from 96 and 108 candidates to 60 and 74. The
roster expansion that followed took them back to 72 and 81.

Row six went the other way, 62 candidates down to 54, and adding players made it
*worse*: a bigger roster pushes rows up out of a tight band from below. That row
is now gone — see below.

Things measured and rejected before shipping: **birth cities as rows**,
**surname length**, **fame from the `pop` field** (unanswerable at the
boundary), **cross-sport clubs**, **jersey numbers**, **US college**,
**handedness**.

### Five rows, not six

The sixth row was the one the data could not feed. Its 6-17 band held 54
candidates against 81 in the middle of the board, and the roster expansion made
it worse rather than better — a bigger roster pushes rows *up* out of a tight
band from below, so the bottom of a six-row board gets thinner as the database
grows. Boards were repeating their last row every eighth day.

Cutting it and re-spreading the same difficulty arc across five windows fixed
that: the bottom row went from 54 candidates to 78, and the most-repeated row on
the board fell from 13% of boards to 7%. Guesses fall with it, from fifteen for
twelve cells to twelve for ten — two spare rather than three, because a shorter
board should not have a proportionally more generous budget.

### Every row is a match ticket

The board used to be one grid of pale boxes: an empty cell was light pink on
pink, an answered one was white on pink, and the only colour on it was a 9px
points pill. Headings for a country, a spelling rule and a blend were set
identically, and Football and NBA were the same black word. Everything was on
screen and nothing read at a glance.

Each open row is now a ticket. The stub on the left carries the row number in
figures and tears green once the row is cleared, so progress reads down the
left edge. The body has the heading at full width, with a tag naming the kind
of question (Country, Letters, Era, Two at once...) so a player knows whether to
think about places or spelling before reading the whole label. The next row
waits below as a dashed, sealed ticket.

The three cell states no longer share a look. An empty cell is a dashed slot
with a solid "+" disc; an answer is a white card standing off the ticket,
with the surname in display type; a refused guess is red
and says so. Football is green and the NBA orange from the column heading down
to every score, and the refusal red was pushed toward rose in dark mode where
it otherwise sat next to the NBA's orange.

**Club colours lie across the top of a cell**, like a scarf: one club fills the
band, two share it, and a prize is gold. Cells that name neither get their
sport's colour. The band sits on top because side edges took width from the
names. Only colours are used, set per club in [career.ts](src/data/career.ts):
crests and logos are trademarks.

**A question is set on two lines**, the club or prize in bold and the condition
under it. Once answered it shrinks to a caption above a thin rule, so it no
longer runs into the player's first name.

Surnames are fitted to the cell from the measured letter widths of their widest unbreakable run, so
"Papastathopoulos" shrinks to one line where it can and "Gilgeous-Alexander"
breaks at its hyphen. A run too long for a 320px phone gets one soft hyphen at
the vowel-consonant boundary nearest its middle ("Papasta-thopoulos") rather
than CSS `hyphens: auto`, which needs a dictionary for the page language and
these names are not English words. "Jr" stays with the surname.

### Motion is feedback, not decoration

Every animation in the game marks a moment the player caused, and nothing
animates on its own. A correct answer stamps in with the points a beat behind
the name, so the cell is awarded rather than merely filled. A refused guess
shakes the cell, washes it red and says "Not a fit" — the bottom bar flashes
too, but the bar is at the far edge of the screen and the player is looking at
the cell they aimed at, which is where the refusal belongs. The rarity score counts up rather than
snapping, because it is the one number that rewards a good answer and a jump
from 0 to 80 reads as a re-render. A new ticket fades in and its row number
lands a beat after it. The end of a board lets the verdict, the share block and
the streak land in sequence.

All of it sits behind one `prefers-reduced-motion` guard, and the score
count-up checks that query itself rather than ticking silently under a
`transition: none`.

### Guessing happens inside the ticket

Tapping a cell used to slide a sheet up over the board, with the question in
10px grey capitals and every result looking alike whatever its sport. Now the
ticket itself opens: a second perforation tears across under its cells and the
search unfolds below it, so the question, the other half of the row and the
answer being chosen sit together. The rest of the board fades back, and the
open ticket scrolls to the top of the screen, leaving room for a phone keyboard.

The tapped cell previews the name a pick would place before a guess is spent
on it. Results carry their sport's colour, the column's own sport comes first,
and the other sport's names fade without becoming unpickable. A wrong guess
leaves the ticket open with the failed name selected, ready to be typed over;
a right one folds it and the card lands. The guesses left are counted in the
drawer as dots, where the player is looking, rather than only in the bar the
drawer would otherwise cover.

The drawer is a single element owned by [picker.ts](src/ui/picker.ts). The board
re-renders from scratch on every guess, so the picker parks it on `<body>` when
closed and the app moves it back into the open ticket after each render.

### The picker confirms a name, it does not supply one

`MIN_QUERY_LENGTH` is four. At two characters the search was answering the
board: typing "ha" listed Haaland, Harden and Hardaway, so a cell you could not
name was solvable by trying a couple of letters and reading the options. Four
means you arrive with a name in mind and the list checks your spelling. The
result list is five long rather than eight for the same reason, and the sheet
says why it is empty while the query is still short — a silent box reads as "no
such player" and the guess gets abandoned.

### Rows open one at a time

[levels.ts](src/engine/levels.ts) defines each row as a pool window. What makes
a row hard is the **ceiling** on how many answers a cell accepts, not the floor:

| row | answers per cell | famous answers | shared questions | themed, football / NBA |
|---|---|---|---|---|
| 1 | 38-450 | 5+ | 17 + 20 spelling | 39 / 49 |
| 2 | 26-110 | 5+ | 4 + 27 spelling | 75 / 83 |
| 3 | 16-65 | 5+ | 0 + 16 spelling | 83 / 91 |
| 4 | 10-32 | 3+ | not used | 97 / 148 |
| 5 | 6-22 | 3+ | not used | 86 / 141 |

A ceiling rather than a floor because two columns of football and basketball —
the two deepest rosters in the game — are *easier* than a five-sport 3x3, not
harder. Fewer columns is fewer places to hide, not a harder question.

**The windows overlap on purpose.** Disjoint bands looked tidier but starved the
top three rows at ten candidates each, so the same headings came round every few
days. Overlapping them roughly doubles the candidates, and the board stays
honest because [grid.ts](src/engine/grid.ts) requires each row to be strictly
tighter than the row above rather than trusting the bands to arrange it. That is
the promise the row numbers make, so it is a test rather than a convention.

Rows are drawn one per window from a seeded shuffle, not enumerated as whole
boards: the product of five windows is far too large to enumerate. When the rows
picked so far leave nothing for the next one, the board is redrawn from the next
seed, which is just as repeatable.

## Enrichment pipeline

```bash
npx vite-node scripts/resolve-people.ts    # after a roster change: tie each athlete to an article
npx vite-node scripts/enrich-roster.ts     # regenerate src/data/enrichment.json
npx vite-node scripts/check-enrichment.ts  # spot-check known values
npx vite-node scripts/row-viability.ts     # pool size for every row x column
npx vite-node scripts/probe-dive.ts        # windows, airtime, sample boards, repeat horizon
npx vite-node scripts/category-stats.ts    # what rows exist, per group, and how often they air
npx vite-node scripts/sample-boards.ts     # read a few boards the way a player meets them
npx vite-node scripts/merge-roster.ts <batches.json> [--dry]  # validated roster merge
npx vite-node scripts/list-regions.ts      # every region and its member countries
npx vite-node scripts/list-unmatched.ts    # athletes with no enrichment data
npx vite-node scripts/analyze-axes.ts      # country vs region row depth
npx vite-node scripts/letters-and-balance.ts  # letter viability and sport balance
npx vite-node scripts/probe-axes.ts        # data coverage for candidate new axes
npx vite-node scripts/probe-gender.ts      # women per sport (see its caveat)
```

`enrichment.json` is **generated, so do not hand-edit it**. It is committed so
builds stay offline and reproducible. Current coverage of the 1629 athletes:
all have a birth year and a position, 1627 a height, 1310 at least one listed club and 687 at
least one prize. The rest never played for a listed club or won a listed prize.

**Step 1 decides who each athlete is.** [people.json](scripts/people.json) ties
every athlete to one English Wikipedia article. A match must pass a sport check
and a name check, and no two athletes may share an article. Matching on names
alone had given Sergio Ramos the birth year 1941 and Harry Maguire 1928. The
script keeps entries that still pass, so corrections by hand survive, and prints
whatever it could not settle.

**Step 2 looks everything up from that article.** Birth years, positions, clubs and
prizes come from Wikipedia categories, which are more complete than Wikidata: Wikidata
missed 13 of 72 Lakers. Wikidata also had no position for Neymar,
Figo or Bale. Height, citizenship and language count come from Wikidata. Which category stands for which club or prize is set in
[career-sources.ts](scripts/career-sources.ts), and the few prizes Wikipedia
leaves out of its categories are in `HONOUR_FIXES` there.

**To pick up transfers**, delete `.cache/wiki` and run step 2 again. Responses
are cached there, and without deleting it the run reads the old ones. Wikimedia
limits requests strictly, so a fresh run is slow on purpose.

Things that corrupt the data quietly if skipped:

1. **Units.** `wdt:P2048` returns a bare number, so Tacko Fall arrives as "93".
   Querying through the statement node returns the unit, and anything outside
   120-260 cm is dropped.
2. **Labels.** Wikidata is moving names from English into `mul`. Asking for
   English alone returns nothing, without an error.
3. **Errors that look like answers.** A busy Wikipedia search replies with
   status 200 and an error in the body. Requests throw and retry rather than
   return nothing.

## Data judgement calls

Athletes are placed by the nationality they are publicly identified with, not
birthplace: Embiid and Olajuwon are in Africa. Türkiye and the South Caucasus
group with Eastern Europe, matching UEFA. All of it lives in one table.

A club counts if the player was there at any point, and women's sides count for
their club. A franchise that moved keeps its earlier cities when it kept its
name. The Thunder are the exception: Oklahoma City only, because nobody calls
Gary Payton a Thunder player.

## Layout

```
src/
  data/         rosters, regions, sports, clubs and prizes, parser, generated enrichment
  engine/       rng, categories, themes, fame, levels, pools, grid, dive, scoring, search, storage, share
  ui/           board, picker sheet, results, app wiring
scripts/        enrichment and data-analysis tools (not part of the build)
tests/          data integrity, enrichment, themes and a year of boards, game rules, search, DOM
```

The engine has no DOM dependency and the UI holds no game rules.
`tests/app.dom.test.ts` mounts the real `index.html` under jsdom and plays a full
board through actual clicks, catching markup drift a typecheck cannot.

## Ideas not yet built

- **Unlockable difficulty layers.** A layer is an allowed set of category groups
  plus a `minPool` floor — both already fields on a mode, so the machinery
  exists. Early layers stay wide (regions and countries at 15+ answers a cell);
  later ones unlock the name-shape and origin rows and drop the floor to 4.
- **More sports.** The strongest remaining variety lever: going from 5 to 7
  columns takes column combinations from 10 to 35 and deepens every row at once.
- **Women's row.** Gender is already collected (99%). Blocked on the NBA column
  being structurally men-only: renaming it "Basketball" and adding ~25 WNBA
  players takes the row from 3 viable columns to 4. F1 will never qualify —
  five women have ever started a Grand Prix.
- **Sporting families.** Schumacher, Gasol, Williams, the Diaz brothers. Works
  in all five sports and rewards real fandom; needs hand-curated tags.
- **Visual headings.** Flags work for the 14 country rows, but regions, decades
  and letters need icons or typography instead — and league logos are
  trademarks, so custom pictograms are the safer route.
- **Measured rarity.** Score by what players actually answer. Needs a small server
  and enough daily players; the fame ranking stays as the fallback.

Rejected with reasons: **handedness** (21% coverage, and zero for UFC),
**height rows** (guessing, not knowing), and **cross-sport clubs** — the row that
originally motivated the duel. Real Madrid's football and basketball sections are
separate Wikidata items with no shared parent, and across a 240-athlete sample
exactly one club QID was naturally shared. Real Madrid works with hand-mapped
QIDs; Barcelona, Bayern, Beşiktaş, Fenerbahçe and Benfica all appear in both
sports and none reaches six on both sides. That is one row, not a family.
