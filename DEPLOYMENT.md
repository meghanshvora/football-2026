# Deploying Golden Gavel to Vercel (free)

You have already done the hard parts:

- ✅ MongoDB Atlas cluster running (`cluster0.9flp2vj.mongodb.net`)
- ✅ Network access open to `0.0.0.0/0`
- ✅ Code pushed to `github.com/meghanshvora/football-2026`
- ✅ Season data imported — 40 fixtures, 208 stat lines already scored

So this is really just **Step 1 below**, about ten minutes. The rest is
day-to-day operation.

---

## Step 1 — Deploy on Vercel

### 1.1 Collect your five environment variables

A paste-ready file has been generated for you (it is gitignored, so it never
reaches GitHub):

```bash
cat vercel-env.txt
```

It contains exactly these five, and nothing else:

| Name | Where it comes from |
|---|---|
| `MONGODB_URI` | your Atlas string, starts `mongodb+srv://` |
| `MONGODB_DB_NAME` | `football_auction` |
| `PITCH_API_KEY` | your Pitch API key |
| `PITCH_API_SEASON` | `2026/2027` |
| `LEAGUE_ADMIN_TOKEN` | the token in your `.env.local` — needed to open `/manage` |

> `PITCH_API_BASE_URL` is optional; it defaults to `https://api.pitchapi.dev`.
> The old `ADMIN_USERNAME` / `ADMIN_PASSWORD` / `ADMIN_SYNC_TOKEN` in your
> `.env.local` are leftovers from the deleted admin panel — do not add them.

### 1.2 Import the repository

1. Go to <https://vercel.com/new>.
2. Sign in **with GitHub** if you have not already.
3. First time only: Vercel asks for repository access. Choose **Only select
   repositories** → pick `football-2026` → **Install**.
4. `football-2026` now appears in the list → click **Import**.

### 1.3 Configure

Vercel detects Next.js and fills in Framework, Build Command and Output
Directory. **Change none of them.**

Leave **Root Directory** as `./`, and leave **Build Command**, **Output
Directory** and **Install Command** untouched — all three toggles stay off so
Vercel uses the Next.js defaults.

Open **Environment Variables**. The fastest route is the **paste the .env
contents** link: click it and paste the whole of `vercel-env.txt` in one go.
Otherwise add the five keys one at a time with **Add More**.

Leave **Environments** on **Production and Preview**.

> Vercel applies new variables to Production, Preview and Development by
> default. Leave that alone.

### 1.4 Deploy

Click **Deploy**. The build takes roughly two minutes.

When it finishes you get a URL like `https://football-2026.vercel.app`. That is
the public site — share it with the league.

### 1.5 Check it

Open the URL and confirm:

- `/` shows all five teams with points
- `/players` lists players; clicking one opens their gameweek history
- `/manage` asks for a token — paste your `LEAGUE_ADMIN_TOKEN`

If `/` shows teams on zero points, the app is talking to a different database
than the one you imported into — re-check `MONGODB_URI`.

### Changing an environment variable later

Vercel injects them at build time, so editing one does **not** affect the live
site until you rebuild:

**Project → Settings → Environment Variables** → edit → then
**Deployments → ⋯ on the newest deployment → Redeploy**.

---

## Nightly automation (GitHub Actions)

`.github/workflows/matchday.yml` runs `npm run matchday` automatically at
**05:00 IST (23:30 UTC)** every night, so results land without anyone pressing
anything.

It runs the CLI directly against Atlas rather than calling the website, which
matters: Vercel's Hobby plan caps functions at 60 seconds and allows only **one
cron per day** with up to an hour of drift. The Actions runner has neither limit,
so a long back-fill cannot time out.

### One-time setup

Add four repository secrets — **Settings → Secrets and variables → Actions →
New repository secret**. The values are the same ones you put into Vercel:

| Secret | Value |
|---|---|
| `MONGODB_URI` | your Atlas connection string |
| `MONGODB_DB_NAME` | `football_auction` |
| `PITCH_API_KEY` | your Pitch API key |
| `PITCH_API_SEASON` | `2026/2027` |

`LEAGUE_ADMIN_TOKEN` is **not** needed here — the CLI talks to MongoDB directly
and never goes through the website's auth.

### Running it by hand

**Actions → Matchday → Run workflow.** Do this once after adding the secrets to
confirm they work; the schedule itself cannot be tested until it fires.

### Things to know

- **Scheduled workflows are disabled after 60 days of repository inactivity.**
  Any commit, or one manual *Run workflow*, re-arms them. Mid-season this will
  not come up; over a summer break it will.
- GitHub schedules are best-effort and can be delayed under load. The single
  05:00 IST run is timed for after European evening kickoffs have settled.
- Runs are idempotent — already-ingested fixtures are skipped — so a night with
  no football costs a few seconds.
- Cost: roughly 2 minutes per run, about 60 of the 2,000 free minutes a month.
- The `matchday` concurrency group prevents two runs overlapping.

You can still press **Run matchday sync** on `/manage` at any time; the two
paths do exactly the same work.

## Running a matchday

**After each round of matches**, open `/manage` and press **Run matchday sync**.

That single button:

1. Pulls every match that has finished since last time, across **all enabled
   competitions**
2. Scores every player under the league rules
3. Links any player making their first appearance, and back-fills their earlier
   matches
4. Updates player clubs when someone has transferred
5. Applies `league-config.json`
6. Recomputes the entire points ledger

Safe to press repeatedly — anything already imported is skipped.

### From your laptop instead

```bash
npm run matchday                # same thing, with a fuller report
npm run matchday:dry            # show what would happen, change nothing
npm run matchday -- --round 4   # just gameweek 4
npm run matchday -- --force     # re-import everything from scratch
```

The CLI also prints the squad-rules audit and every player's score, so it is
worth running locally now and then.

> **When to prefer the laptop:** if more than roughly 15 fixtures are waiting,
> the browser request can hit Vercel's 60-second function limit. Run it locally
> once, then go back to the button.

---

## Competitions — leagues, cups and Europe

The sync is competition-driven, not league-driven. The list lives in MongoDB
(`config.competitions`) and is created automatically on first run:

| Competition | Status |
|---|---|
| Premier League | ✅ scoring |
| La Liga | ✅ scoring |
| Champions League | ⏳ enabled, no 2026/2027 fixtures published yet |
| Europa League | ⏳ enabled, no 2026/2027 fixtures published yet |
| Conference League | ⏳ enabled, no 2026/2027 fixtures published yet |

**European competitions are already switched on.** Pitch has the competitions
and they are free, but it has published **no 2026/2027 fixtures** for any of
them — only the completed 2025/2026 season. Every sync reports this:

```
Champions League: no fixtures published for 2026/2027 yet
```

The moment Pitch publishes them, the next **Run matchday sync** picks them up
and scores them under the same rules. No code change, no redeploy. Player IDs
are stable across competitions, and clubs that are not in La Liga or the Premier
League (Bayern, PSG) are created automatically as they appear.

**Domestic cups cannot be scored.** Pitch carries no FA Cup, Carabao Cup or
Copa del Rey — they are not in its competition list at all. If you need those,
they would have to come from a different data provider.

European appearances count for points but deliberately do **not** change a
player's league or club for squad-eligibility purposes — those come only from
La Liga and Premier League matches.

### Turning a competition off

If you decide Europe should not count, flip `enabled` to `false`:

```js
db.config.updateOne(
  { _id: 'app_config' },
  { $set: { 'competitions.2.enabled': false } }   // index 2 = Champions League
)
```

Run it from Atlas → Browse Collections → `config`, or `mongosh`. Then press
**Run matchday sync**.

---

## Captains and vice-captains

Captain scores **2x**, vice-captain **1.5x**, for the whole season.

1. Go to `/manage`.
2. For each team pick a Captain and a Vice-Captain. They save immediately and
   cannot be the same player.
3. Once all five teams are set, press **Lock captains for the season**.

After locking the dropdowns disappear and the choices are read-only, matching
the rule that a captain cannot change once the squad is complete. The lock
refuses to engage until every team has both roles filled, so nobody is stranded
scoring at 1x.

### If a captain is ruled out for the season

The rules allow a change only in that case. Unlocking is deliberately not a
button:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/manage/lock \
  -H "x-league-token: YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"locked": false}'
```

Change the captain in `/manage`, then lock again.

---

## Things the API cannot tell us

Pitch has **no data at all** for penalties saved, penalties missed or own-goal
hat-tricks, and no Man-of-the-Match flag. Those come from `league-config.json`,
which you edit and commit:

```json
{
  "captains": {},
  "adjustments": [
    { "player": "Alisson Becker", "round": "2", "type": "penalty_saved", "count": 1 },
    { "player": "Erling Haaland", "round": "3", "type": "penalty_missed", "count": 1 },
    { "player": "Cole Palmer",    "round": "1", "type": "motm" },
    { "player": "Harry Maguire",  "round": "2", "type": "bonus", "points": -5, "note": "forfeit" }
  ]
}
```

| Type | Effect |
|---|---|
| `penalty_saved` | +5 each, set `count` for more than one |
| `penalty_missed` | −2 each |
| `motm` | forces Man of the Match (+5) for that player's match |
| `own_goal_hattrick` | −30 |
| `bonus` | any number of points via `points` |

`round` is the gameweek number shown on the site.

Man of the Match is otherwise awarded **automatically** to the highest-rated
player in each match, so a `motm` entry is only needed to overrule it.

**The file is the whole truth, not a running log.** Delete a line and its effect
is undone on the next sync — including handing a forced Man of the Match back to
whoever the ratings picked.

To apply:

```bash
git add league-config.json
git commit -m "GW3 adjustments"
git push
```

Vercel redeploys automatically on push. Then press **Run matchday sync**.

> The `captains` block in this file is ignored once captains are locked — the
> website is always the authority on captaincy.

---

## Cost and limits

| | Free allowance | What this league uses |
|---|---|---|
| Vercel Hobby | 100 GB bandwidth/month, 60s per function | Nowhere near it |
| MongoDB M0 | 512 MB storage | A few MB for a full season |
| Pitch API | Unlimited on the free plan | ~3 requests per new fixture |

Nothing here will cost money.

Two things worth knowing:

- Vercel Hobby is for non-commercial use. A private friends league qualifies.
- Free Atlas clusters pause after 60 days idle. A weekly matchday keeps it awake.

---

## Troubleshooting

**`/manage` says "LEAGUE_ADMIN_TOKEN is not set on the server"**
The variable is missing in Vercel, or was added after the last build. Add it,
then redeploy.

**Teams show 0 points**
The app is pointed at an empty database. Check `MONGODB_URI` in Vercel matches
the Atlas string in your `.env.local`.

**"Run matchday sync" times out**
Too many fixtures pending. Run `npm run matchday` locally once, then use the
button again.

**A player shows 0 points all season**
They have not appeared in a single match in any enabled competition, so Pitch
has no ID for them yet. `/manage` lists these per squad. Nothing to fix — they
link themselves and back-fill automatically the first time they play.

**Connection errors from Vercel to MongoDB**
Atlas Network Access must include `0.0.0.0/0` — yours already does.
