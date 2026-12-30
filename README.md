# Ballium

A daily trivia game for people who follow more than one sport. Pick two of football,
the NBA, F1 and the UFC. There is one theme a day, asked of both. You have five names to
share between them, and each one drops a ball into that sport's side of a painted scale. The rarer the
name, the heavier the ball. The lighter side counts twice, so the best score
comes from rare names on both sides.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # typecheck, then bundle to dist/
```

`?try=1` to `?try=42` plays any theme for practice, and `?try=3&sports=f1+ufc` with those
two sports. Nothing is saved or counted.

A shared result is a challenge: its link holds the five names in code
([src/engine/challenge.ts](src/engine/challenge.ts)), so a friend gets the same theme and the same
two sports, and both scores at the end. A link from an earlier day still works.

A visit starts on the first screen, which leads on to an unfinished game, other sports or an earlier
theme. Somebody new picks two sports instead, and a challenge or the way back from the About page goes
straight to the game.

The first name has a minute and each one after that five seconds less, `SECONDS` in
[src/ui/clock.ts](src/ui/clock.ts). The clock runs while the search is open. A name lost to it is
saved as `nobody` and scores nothing.

After today's game, "More" opens the themes of the last few days, `EXTRA_GAMES` in
[src/engine/daily.ts](src/engine/daily.ts). Only a day played on the day counts for the streak, which
forgives one missed day a week ([src/engine/calendar.ts](src/engine/calendar.ts)).

The build is a static site with no backend. Runs and streaks are kept in the
player's own browser.

## Putting it online

Every push to `main` is tested, built and put on GitHub Pages by
[pages.yml](.github/workflows/pages.yml). It needs one setting, once: on GitHub, Settings,
Pages, Source, "GitHub Actions". The address is <https://ballium.io>, set
under "Custom domain" on the same page; Cloudflare, where it was bought, points it to GitHub.
If it moves, change the address at the top of [index.html](index.html); shared
results link to wherever the game is opened.

`public/preview.jpg` is the picture chat apps show beside a link.

[about.html](about.html) is the about and privacy page. **It has to stay true:** change it, and its
date, whenever the site starts to save, count or load something new. Advertising would also need
a consent banner. [404.html](404.html) is shown at any wrong address. Nothing is loaded from other
sites except the visit counter; the fonts are our own copies ([src/fonts.css](src/fonts.css)).

Visits are counted by [GoatCounter](https://www.goatcounter.com), without cookies, at
ballium.goatcounter.com ([src/ui/visits.ts](src/ui/visits.ts)). It counts pages opened, games
finished, challenges opened, and visits by people who had finished an earlier day.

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

## The rules

They live in [src/engine/daily.ts](src/engine/daily.ts).

- Any two of the four sports, chosen before the first name. Your last pair is remembered.
  The other two can be played the same day, as a run of their own.
- Five names, at least one in each sport. A wrong name uses one up and weighs nothing.
- A right name is worth 10 to 100, by how well known it is among the right answers
  to the same question: the best known is 10, the least known 100. On a list of hundreds,
  such as everyone who played for Arsenal, points climb quickly for the first names and
  reach 100 at the 200th best known, so a long list pays a fan about as well as a short one.
- Every right name gets a paper tag, named after harder and harder shots: Tap-in or Free throw
  (under 40), Volley or Jumper (40), Screamer or Dagger (70, the wall floods with the
  sport's colour) and You know ball (95, the page goes dark, the ball falls burning and the
  whole wall turns gold). See [src/ui/tag.ts](src/ui/tag.ts) and
  [src/ui/fanfare.ts](src/ui/fanfare.ts). In a shared result they are 🟩 🟦 🟪 🟨. Nobody who
  asked for less motion sees the show.
- The score is both sides added up, plus the lighter side again. Every hundred points is a
  level: Bench, Starter, All-Star, MVP, GOAT.
- The end shows your score on a painted hill of a hundred players, with a ball of your
  stronger sport. The hundred are an estimate (`src/engine/crowd.ts`, made by
  `scripts/estimate-crowd.ts`) and the page says so: nobody's scores are collected.
- A new theme starts at midnight UTC. They come round in the order they are listed in
  [src/data/daily.ts](src/data/daily.ts), 42 of them, so six weeks pass before a repeat.
  Adding one changes which theme falls on which day, today included.
- F1 and the UFC have about thirty questions each, so some serve two themes, always two
  weeks apart or more. `tests/daily.test.ts` checks that.

### How well known a name is

Half is lasting fame: how many Wikipedias have an article on the player, with NBA
All-Stars always ahead of players who never were one. Without that, role players
from abroad outrank most All-Stars. The other half is how often people look the
player up now: reads of the English article on a typical day of the last sixty.

On a question about a famous ranking, such as most Premier League goals, the top of
that ranking counts as obvious too.

What this cannot see is whether a name comes to mind *for that question*. Only
counting real answers fixes that, which needs a small server and enough players.

## The questions

```bash
npx vite-node scripts/build-stats.ts   # who answers each question, and everyone the search box knows
npx vite-node scripts/build-views.ts   # who is looked up now
```

The first writes [stats.json](src/data/stats.json) and [players.json](src/data/players.json),
the second fills the reads into players.json. Both files are generated, so do not
hand-edit them.

Answers are read from Wikipedia tables and categories, never typed in, and matched by
Wikidata id, so a namesake cannot slip in. The script checks its head count where the
article gives one, and every answer goes into the search box: refusing a right name is
the worst mistake this game can make. Add `--show` to print the tables' names, and look
for missing years after adding one: tables often name a winner in a different way once
or twice. Then add a few known names to "get the well-known facts right" in
[tests/daily.test.ts](tests/daily.test.ts).

Wikipedia's club categories include some players who never left the academy, such as
Ryan Giggs at Man City. The well-known ones are listed in `NEVER_PLAYED` in the script,
and the few that Wikipedia misses in `PLAYED`. `scripts/check-clubs.ts` finds candidates for
both, by comparing with Wikidata and with the players' own career tables.

F1 is read by [read-f1.ts](scripts/read-f1.ts) and the UFC by [read-ufc.ts](scripts/read-ufc.ts).
An F1 driver counts once he has started a race, so test drivers do not. Indianapolis 500
drivers of 1950 to 1960 do, because the race was part of the championship.

A question needs 20 answers or more, and enough of them famous. Lists that are mostly
obscure names, such as World Cup red cards, pay well-known answers next to nothing.

**Every month or two**, delete `.cache/wiki` and run both again, for new results,
transfers and reads. Nothing updates by itself. The first takes about an hour and a half
from nothing and the second about half an hour, because Wikimedia allows ten requests a minute. Saved runs keep working: ids do not change.

## The players

The search box knows everybody who has started an F1 race, everybody with an article who
has fought in the UFC, everybody who has played in the NBA, everybody who has played in
the Premier League or for the ten football clubs that are asked about, and every male
footballer with an article in 25 languages. Players born before 1950 need 8 languages,
unless a table names them.

### The checked roster

About 2,100 of them were picked and checked by hand. The site does not use these files
directly: `build-stats.ts` takes ids, nicknames and preferred spellings from them, and
the rest is there for new questions.

Rosters live in [src/data/rosters/](src/data/rosters/) as pipe-delimited text:

```
Name | Country | pop | alias; alias
Sadio Mane|Senegal|30|Sadio Mané
```

A malformed row throws rather than disappearing silently.

```bash
npx vite-node scripts/resolve-people.ts    # after a roster change: tie each athlete to an article
npx vite-node scripts/enrich-roster.ts     # regenerate src/data/enrichment.json
npx vite-node scripts/check-enrichment.ts  # spot-check known values
npx vite-node scripts/merge-roster.ts <batches.json> [--dry]  # validated roster merge
npx vite-node scripts/list-regions.ts      # every region and its member countries
npx vite-node scripts/list-unmatched.ts    # athletes with no enrichment data
```

`enrichment.json` is **generated, so do not hand-edit it**. It is committed so
builds stay offline and reproducible.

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

## The page

The page is laid out in its own units and scaled to fit the window, so nothing
scrolls: [src/ui/layout.ts](src/ui/layout.ts). Phones get the scale above the
questions, laptops get it full height with a sport down each side.

[src/ui/scale.ts](src/ui/scale.ts) moves loose painted pieces about on a canvas: the
beam is a spring, the bowls swing from it, and the balls roll in them. The pictures are
made by the scripts in [art/](art/README.md).

The page paints before the players have arrived, as they are the biggest download.
[src/main.ts](src/main.ts) fetches the game as a separate file, and until it is here
only [src/engine/place.ts](src/engine/place.ts) says which two sports to paint, so
nothing main.ts imports directly may import the players. The scale starts with one painting of each piece;
the ones that make it flicker come once the game can be played.

With reduced motion switched on, balls land and the scale settles at once.

## Layout of the code

```
art/            Blender and Python scripts that paint the pictures
src/
  data/         questions, answers, rosters, and the generated numbers about players
  engine/       rules, scoring, search, calendar, storage
  paint/        the painted pieces
  ui/           the scale, the game screen, naming a player
scripts/        tools that build the data (not part of the site)
tests/
```

The engine has no DOM dependency. `tests/game.dom.test.ts` mounts the real
`index.html` and plays whole runs through clicks and keys, with a stand-in for the
scale, since jsdom cannot draw.

The game before this one, a board of cells to fill, is in the git history up to
`4da3e18`.
