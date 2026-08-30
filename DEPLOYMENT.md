# Deploying Golden Gavel to Vercel (free)

Everything below fits in free tiers: **Vercel Hobby** for the site and **MongoDB
Atlas M0** for the database. No credit card required for either.

Total time: about 25 minutes, most of it waiting for the first data import.

---

## Before you start

You need three things. Get them all first, then deploy once.

| Thing | Where from |
|---|---|
| MongoDB connection string | MongoDB Atlas (below) |
| Pitch API key | https://pitchapi.dev — free plan, unlimited requests |
| An admin token | Any random string. Generate one with `openssl rand -hex 16` |

Your local `.env.local` already has all of these. Print them with:

```bash
cat .env.local
```

Keep that terminal open — you will paste these into Vercel.

---

## Step 1 — Put the database somewhere permanent

If your `MONGODB_URI` already points at MongoDB Atlas (it starts with
`mongodb+srv://`), **skip to Step 2**. If it points at `localhost`, Vercel cannot
reach it and you need a free Atlas cluster:

1. Sign up at <https://www.mongodb.com/cloud/atlas/register>.
2. **Create a cluster** → choose **M0 Free** → pick the region closest to you →
   Create.
3. **Database Access** → *Add New Database User* → username + password →
   role *Read and write to any database*. Save the password somewhere.
4. **Network Access** → *Add IP Address* → **Allow access from anywhere**
   (`0.0.0.0/0`). Vercel's functions do not have fixed IPs, so this is required.
5. **Database** → *Connect* → *Drivers* → copy the connection string. It looks
   like:

   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```

   Replace `USER` and `PASSWORD` with what you created in step 3.

6. Point your local app at it and import everything:

   ```bash
   # edit .env.local so MONGODB_URI is the Atlas string, then:
   npm run seed:leagues
   npm run seed:clubs
   npm run seed:rules
   npm run seed:teams
   npm run map:index
   npm run map:players -- --apply
   npm run matchday
   ```

   > **Do this locally, not on Vercel.** The first import walks all 40 finished
   > matches and takes a few minutes — far longer than Vercel's 60-second
   > function limit. Once the history is in, every later matchday is incremental
   > and runs fine from the website button.

---

## Step 2 — Get the code into GitHub

Vercel deploys from a Git repository.

```bash
cd "/Users/meghansh/Desktop/Football Auction"

git init
git add .
git commit -m "Golden Gavel auction league"
```

`.gitignore` already excludes `.env*.local`, so your keys are **not** committed.
`league-config.json` **is** committed, which is what you want.

Now create the repo and push. With the GitHub CLI:

```bash
gh repo create golden-gavel --private --source=. --push
```

Or manually: create a new **private** repo at <https://github.com/new>, then:

```bash
git remote add origin https://github.com/YOUR_USERNAME/golden-gavel.git
git branch -M main
git push -u origin main
```

---

## Step 3 — Deploy on Vercel

1. Go to <https://vercel.com/signup> and sign in **with GitHub**.
2. **Add New… → Project**.
3. Find `golden-gavel` in the list → **Import**.
4. Vercel detects Next.js automatically. **Do not change** the build settings.
5. Expand **Environment Variables** and add these five:

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | your Atlas connection string |
   | `MONGODB_DB_NAME` | `football_auction` |
   | `PITCH_API_KEY` | your Pitch API key |
   | `PITCH_API_SEASON` | `2026/2027` |
   | `LEAGUE_ADMIN_TOKEN` | your random admin token |

   `PITCH_API_BASE_URL` is optional — it defaults to `https://api.pitchapi.dev`.

   Leave every variable applied to **all** environments (Production, Preview,
   Development).

6. **Deploy**. First build takes about two minutes.

You will get a URL like `https://golden-gavel.vercel.app`. Share that with the
league — the standings, gameweek and player pages are all public.

### If you change an environment variable later

Vercel bakes them in at build time. After editing a variable go to
**Deployments → ⋯ on the newest one → Redeploy**, or just push any commit.

---

## Step 4 — Check it works

Open your new URL and confirm:

- `/` shows the five teams with points
- `/players` lists players and clicking one opens their gameweek history
- `/manage` asks for a token — paste your `LEAGUE_ADMIN_TOKEN`

The token is stored in that browser only, so each person who should be able to
manage the league needs it once on their own device.

---

## Running a matchday

**After each set of matches**, open `/manage` and press **Run matchday sync**.

That one button does everything:

1. Pulls every match that finished since last time
2. Scores every player under the league rules
3. Links any player who has just made their first appearance, and back-fills
   their earlier matches
4. Updates player clubs when someone has transferred
5. Applies `league-config.json`
6. Recomputes the whole points ledger

It is safe to press repeatedly — matches already imported are skipped.

### Or from your laptop

```bash
npm run matchday             # same thing, with a fuller report
npm run matchday:dry         # show what would happen, change nothing
npm run matchday -- --round 4   # just gameweek 4
npm run matchday -- --force  # re-import everything from scratch
```

The CLI prints the squad-rules audit and the per-player scores, so it is worth
running locally now and then even after you deploy.

> **When to use the laptop instead of the button:** if more than ~15 fixtures are
> waiting to be imported, the browser request can hit Vercel's 60-second limit.
> Run it locally once, then go back to the button.

---

## Captains and vice-captains

Captain scores **2x**, vice-captain **1.5x**, for the whole season.

1. Go to `/manage`.
2. For each team, pick a Captain and a Vice-Captain from the dropdowns. They
   save immediately and cannot be the same player.
3. When all five teams are set, press **Lock captains for the season**.

After locking, the dropdowns disappear and the page shows the choices read-only.
This matches the league rule that a captain cannot change once the squad is
complete.

The lock refuses to engage until every team has both roles filled, so nobody
gets stranded scoring at 1x.

### If a captain is ruled out for the season

The rules allow a change only in that case. Unlocking is deliberately not a
button — do it from your laptop:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/manage/lock \
  -H "x-league-token: YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"locked": false}'
```

Change the captain in `/manage`, then lock again.

---

## Things the API cannot tell us

Pitch API has **no data at all** for penalties saved, penalties missed, or
own-goal hat-tricks, and it has no Man-of-the-Match flag. Those come from
`league-config.json`, which you edit and commit:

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

`round` is the gameweek number, matching what the site shows.

Man of the Match is otherwise awarded **automatically** to the highest-rated
player in each match, so you only need a `motm` entry to overrule it.

**The file is the whole truth, not a running log.** Delete a line and its effect
is undone on the next sync — including handing a forced Man of the Match back to
whoever the ratings picked.

To apply changes:

```bash
git add league-config.json
git commit -m "GW3 adjustments"
git push
```

Vercel redeploys automatically. Then press **Run matchday sync** on `/manage`.

> The `captains` block in this file is ignored once captains are locked, so the
> website is always the authority on captaincy.

---

## Cost and limits

| | Free allowance | What this league uses |
|---|---|---|
| Vercel Hobby | 100 GB bandwidth/month, 60s per function | Nowhere near it |
| MongoDB M0 | 512 MB storage | A few MB for a full season |
| Pitch API | Unlimited on the free plan | ~3 requests per new fixture |

Nothing here will cost money.

**Two Vercel Hobby caveats worth knowing:**

- Hobby is for non-commercial use. A private friends league is fine.
- Free Atlas clusters pause after 60 days of no activity. Running a matchday
  every week keeps it awake.

---

## Troubleshooting

**`/manage` says "LEAGUE_ADMIN_TOKEN is not set on the server"**
The variable is missing in Vercel, or you added it after the last build.
Add it, then redeploy.

**The site loads but every team has 0 points**
The database is empty — you deployed before running the local import in Step 1.
Point `.env.local` at Atlas and run `npm run matchday`.

**"Run matchday sync" times out**
Too many fixtures waiting. Run `npm run matchday` on your laptop once, then use
the button again.

**A player shows 0 points all season**
They have not appeared in a single La Liga or Premier League match, so Pitch has
no ID for them. `/manage` lists these under each squad. Nothing to fix — they
link themselves the first time they play.

**Connection errors from Vercel to MongoDB**
Network Access in Atlas must allow `0.0.0.0/0`. Vercel functions have no fixed
IP address.
