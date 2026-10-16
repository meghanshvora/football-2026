# Golden Gavel

Fantasy-style scoring webapp for the Golden Gavel Auction League 2026 — a private
auction league among friends, covering La Liga and Premier League players.

## Stack

- Next.js 14 (App Router) + TypeScript
- MongoDB (native driver)
- MUI
- [Pitch API](https://pitchapi.dev) — unlimited requests on the free plan

## The matchday workflow

After each set of matches, one command does everything:

```bash
npm run matchday
```

It pulls every match that has finished and not been ingested, computes points
per player, back-fills any player who has just become resolvable, and prints
team standings plus a per-player score breakdown.

```bash
npm run matchday:dry              # show what would be ingested, write nothing
npm run matchday -- --round 3     # limit to one gameweek
npm run matchday -- --force       # re-ingest fixtures already processed
```

Already-processed fixtures are skipped, so it is safe to run repeatedly. The
same thing is available in the admin UI at `/admin/sync`.

## Setup

```bash
npm install
cp .env.local.example .env.local   # fill in your values
npm run seed:leagues               # resolve La Liga + Premier League IDs
npm run seed:clubs                 # pull clubs for both leagues
npm run seed:rules                 # insert scoring rules v1
npm run seed:teams                 # seed the five auction squads
npm run map:index                  # build the Pitch player index
npm run map:players -- --apply     # link squad players to Pitch IDs
npm run matchday                   # ingest and score
npm run dev
```

## Competitions

The sync is competition-driven: Premier League, La Liga, Champions, Europa and
Conference League. Pitch carries no domestic cups, so FA Cup / Carabao / Copa
del Rey cannot be scored from this provider.

**Only Premier League and La Liga clubs score.** A player earns points in any
competition his club enters, Europe included — but the club he lines up for must
play in one of the two auctioned leagues. The moment he turns out for anyone
else, that appearance is worth nothing: Nick Woltemade keeps the 6 points he
took for Newcastle and scores nothing for Juventus in the Europa League. He
stays in his squad, marked "left the leagues", and starts scoring again if he
returns to either league.

The rule is enforced in three places so no path can reintroduce the points: the
sync refuses to write the appearance, `recalculateAllPoints` refuses to score a
stat line left behind by an older ingest, and `sweepIneligibleScoring` deletes
anything already stored. `npm run matchday` runs all three. To repair existing
data without touching the Pitch API at all:

```bash
npm run fix:eligibility:dry   # report which appearances would stop scoring
npm run fix:eligibility       # strip them and rewrite team totals
```

European appearances never change a player's league or club for
squad-eligibility — those come only from the two domestic leagues.

## Scoring

Implemented from the league rules document. Points are per match action; no
points for minutes played.

| Action | Points |
|---|---|
| Goal | GK +10 · DEF +6 · MID +5 · FWD +4 |
| Assist | GK +5 · DEF +4 · MID +3 · FWD +3 |
| Hat-trick (goals) | GK +100 · DEF +30 · MID +15 · FWD +10 |
| Hat-trick (assists) | GK +100 · DEF +30 · MID +15 · FWD +10 |
| Chance created | GK +3 · DEF +1.5 · MID +1 · FWD +1 |
| Shot on target | GK +5 · DEF +2 · MID +1.5 · FWD +1 |
| Dribble | GK +3 · DEF +2 · MID +1.5 · FWD +1 |
| Clean sheet | GK & DEF +4 · MID +1 |
| Save | GK +2 each, plus +1 per 3 saves |
| Clearance | GK +0.25 · DEF +0.5 · MID +1 · FWD +1.5 |
| Ball recovered | +1 for outfield players (not GK) |
| Goal conceded (GK/DEF) | −1 each |
| Yellow card | GK −1 · DEF −0.5 · MID −1 · FWD −2 |
| Red card | GK −5 · DEF −4 · MID −3 · FWD −3 |
| Own goal | GK −2 · DEF −2 · MID −3 · FWD −4 |
| Penalty won | GK +5 · DEF +4 · MID +2 · FWD +2 |
| Penalty conceded | GK −3 · DEF −2 · MID −2.5 · FWD −3 |
| Tackle / interception | +0.5 each |
| Block | GK +1 · DEF +1 · MID +1.5 · FWD +2 |
| Foul committed | GK −1 · DEF −0.5 · MID −0.5 · FWD −0.5 |
| Big chance created | GK +5 · DEF +3 · MID +2 · FWD +2 |
| Big chance missed | GK −0.5 · DEF −0.5 · MID −1 · FWD −2 |
| Clearance off the line | GK +2 · DEF +3 · MID +4 · FWD +5 |
| Last-man tackle | GK +2 · DEF +2 · MID +3 · FWD +4 |
| Hit the woodwork | GK +5 · DEF +2 · MID +1.5 · FWD +1 |
| Error leading to goal | GK −4 · DEF −3 · MID −2 · FWD −1 |
| Man of the Match | +5 |
| Captain / vice-captain | 2x / 1.5x |

**Clean sheet** requires any minutes played (not the FPL 60-minute threshold).

**Almost every rule is tapered by position**, on one principle: the more
unexpected an action is for that position, the more it is worth. Defensive work
by attackers and blame for mistakes invert it — a forward blocking a shot earns
more than a defender does, and a striker missing a big chance is judged harder
than a defender missing one.

**Man of the Match** is awarded automatically to the highest match rating in
each fixture. Override it with a `motm` entry in `league-config.json`.

### Changing a rule

Edit the value in `DEFAULT_SCORING_RULES` (`lib/scoring.ts`), then:

```bash
npm run seed:rules   # inserts a new rules version
npm run matchday     # recomputes every match under it
```

Rules are versioned, so a mid-season change is recorded rather than silently
rewriting history. `/rules` always reflects the version actually in force.

### What the API cannot give us

Own-goal hat-tricks (−30) are flagged for manual confirmation rather than
auto-applied, since the penalty is severe. Everything else in the rules
document — including penalties saved and missed — is read from match data.

Pitch also returns `position_id: null` on every player row, so all position-
dependent scoring uses the position on our own player record. That makes the
Position column in the auction sheet load-bearing: run `npm run fix:positions`
if it drifts.

There is no player-search or squad-list endpoint either. The only way to learn a
player's Pitch ID is to see them appear in a match, so a signing who has not yet
played cannot be linked — they link themselves the first time they feature, and
`npm run matchday` back-fills their earlier matches automatically.

## Deploying

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for step-by-step free hosting on Vercel +
MongoDB Atlas, plus how to run a matchday and set captains from the website.

## league-config.json

There is no admin panel. The one file you edit by hand is `league-config.json`,
read on every `npm run matchday` run.

```json
{
  "captains": {
    "Meghansh/Arin": { "captain": "Vinícius Júnior", "viceCaptain": "Bukayo Saka" }
  },
  "adjustments": [
    { "player": "Alisson Becker", "round": "2", "type": "penalty_saved", "count": 1 },
    { "player": "Erling Haaland", "round": "3", "type": "penalty_missed", "count": 1 },
    { "player": "Cole Palmer",    "round": "1", "type": "motm" },
    { "player": "Harry Maguire",  "round": "2", "type": "bonus", "points": -5, "note": "forfeit" }
  ]
}
```

Adjustment types: `penalty_saved` (+5 each), `penalty_missed` (−2 each), `motm`
(force Man of the Match), `own_goal_hattrick` (−30), `bonus` (any `points`).

It is **declarative** — the file is the whole truth, not an append-only log.
Delete a line and its effect is undone on the next run, including handing a
forced Man of the Match back to whoever the ratings picked. Unknown player or
team names are reported as warnings rather than failing the run.

## Routes

- `/` — standings with gameweek movement
- `/matchday` — points and top performers by gameweek
- `/players` — every player's score, filterable by gameweek and position
- `/players/[playerId]` — one player, gameweek by gameweek, with a full points breakdown
- `/rules` — every scoring action and which positions earn it

Scores are refreshed automatically every night by a GitHub Actions workflow
(`.github/workflows/matchday.yml`) — see [DEPLOYMENT.md](DEPLOYMENT.md).
- `/teams/[teamId]` — roster grouped by position with per-player form
- `/manage` — token-protected: run a matchday sync, set captains, lock them in

## Scripts

| Command | Purpose |
|---|---|
| `npm run matchday` | Ingest finished matches, score, report |
| `npm run matchday:dry` | Preview without writing |
| `npm test` | Scoring engine unit tests |
| `npm run map:index` | Rebuild the Pitch player index from finished matches |
| `npm run map:players` | Report unmapped squad players (`-- --apply` to link) |
| `npm run fix:positions` | Reconcile positions with the auction sheet (`-- --apply`) |
| `npm run seed:leagues` / `seed:clubs` / `seed:rules` / `seed:teams` | Initial setup |

`seed:rules` is versioned — it inserts a new scoring-rules version whenever the
values in `lib/scoring.ts` differ from what is stored, so a mid-season change is
auditable rather than a silent rewrite.

## Notes

- No cron, no admin, no login. `npm run matchday` is the whole workflow.
- A player with no minutes this season cannot be resolved to a Pitch ID yet —
  Pitch has no player-search endpoint, so the index is built from players who
  have actually appeared. They link themselves once they play; `npm run matchday`
  retries automatically and back-fills their earlier matches.
- Scores are computed on read from the points ledger, so editing
  `league-config.json` and re-running `matchday` is enough — nothing is cached.
