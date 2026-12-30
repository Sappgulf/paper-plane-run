# Paper Plane Run

A handcrafted Three.js paper-flight adventure: nine cut-paper places, an endless
sky with forks in it, a story to fly through, and a course workshop.

**Live:** https://paper-plane-run.vercel.app

```bash
npm install && npm run dev
```

## The core loop

**The slingshot.** Every flight starts from a rubber band strung between two posts, a
different pair in each place. Pull back anywhere on the screen: further is faster, sideways
aims, and a dotted line shows where you would go. Let go inside the gold part of the meter
for a short tailwind. The plane is flying on the same frame you release. See
[`src/game/slingshot.js`](src/game/slingshot.js) and [`src/sky/launchpad.js`](src/sky/launchpad.js).

**Height is fuel.** A paper plane only ever falls. Diving turns height into speed and
climbing spends that speed again, always at a loss. Green streamers mark rising air,
the only free height there is. Cross the centre of the column marked by gold
arrows to earn three stars once per updraft. The air close to the ground holds you up for a few
seconds, then wears out. See [`src/sky/flight.js`](src/sky/flight.js).

**Tuck and flare.** Hold to fold the wings and drop fast. Let go and the speed comes
back as a climb and a few stars, more of them the lower you dared to go. The charge bar shows the reward for releasing now.
It turns gold below seven metres once a flare is charged. Dive at least four metres
and fill the bar below seven metres to see **Glide**. Release then for a brief
stretch of faster, flatter flight. Deep Flare extends it from 0.65 to 1.07 seconds.

**Rolls and loops.** Every plane can roll out of trouble. The Moves tree in the Hangar
turns the roll into a shove that knocks hazards away, adds a loop, a spring that
bounces off the ground, a second wind and wingmates who collect with you.
Wingmates tuck and bank with you. Their stars are included in your total and
itemised on the results screen. In the Hangar, use **Can afford** to see only
the next ranks you can buy with your current wallet and prerequisites.

The roll timer counts down to the next dodge. Tap up to 150 ms early to queue
the next roll. Pausing or losing a fold clears that input.
Hit a flying hazard in the first half of a roll to earn 3★ plus 1★ per
Barrel Roll level, once per roll. Boost, Star Rush and recovery time disable the bonus.

**Lost letters.** Within 155 metres, the route card points toward the envelope.
A bullseye means you are lined up. The first two letters in each place pay
10★ each and the third pays 25★. Star Magnet upgrades increase collection
reach, and an active magnet adds another three metres.

**Crosswinds.** Lean against the wind arrow. Keep the dot inside the gauge
by staying within seven metres of your entry line without losing a fold.
Earn 3★ plus one per Gust Reader level. Gust Guard reduces the push.

**Star streaks.** Collect another star before the timer runs out. Every ten
pickups earn two extra stars. Each Steady Hands level adds 0.4 seconds and
one bonus star per ten. Star Rush and Golden Hour multiply the pickup value,
including gold stars, before the flat bonus. Losing a fold breaks the streak.

**Clean climbs.** Fly below 3.6m at over 16m/s to earn a skim tier every
38 forward metres, up to five tiers. Climb above 5.5m for 2–6 extra stars.
Ground contact or recovery breaks the streak. Skim Purse adds a star per
level to each tier.

**Power-ups.** A second shield, magnet or tailwind carries over up to half a
charge, including shield duration upgrades. The flight display shows seconds left.

**Folds.** A knock costs a fold, not the flight: four on Easy, three on Normal, two on
Hard. The wings glow amber during brief protection after a knock. Tape found
on the way mends one.

**Perfect arches.** Fly through the gold target inside an arch for three extra stars.
Each further perfect pass adds one more bonus star, up to six per arch.
Arch Bounty adds one second of magnet time per level on a perfect pass,
keeping a longer active timer. A regular pass or a lost fold resets the streak. Skipping a gate keeps it alive.
The rest of the opening still pays its usual reward. Medal courses, the tutorial and
custom layouts keep their own targets.

**Race last flight.** After a solo Classic flight, race the previous plane on the same
seed and starting sky. The distance to beat is shown at launch. Fly Again gives
you a new course. Your recorded rival stays on its chosen route at a fork.

**Places and crossroads.** The valley is 80 m wide and 46 m high. Every 800 m the road
ends at two signed hoops, and the one you fly through picks the next place. Each place
has five scenes of its own, a landmark that always turns up, and three lost letters.
Places you have reached become starting points on the menu.

**Light and weather.** Time moves on while you fly, so any place can be seen in the
morning, by day, at dusk or at night, with rain, thunder, snow, wind or mist. Weather
changes the air as well as the picture: gusts, lift and how many gold stars are out.
Lightning marks where it will land before it does. See [`src/sky/weather.js`](src/sky/weather.js).

**Giants.** Each place builds to a big moment. Stay in the paper dragon's tail wind to
catch it, fly through the rings a whale leaves as it leaps, or fill the empty place in a
flock of a thousand cranes. See [`src/sky/chase.js`](src/sky/chase.js).

**Race a friend.** Every Fly, Daily or Weekly flight can be sent as a link. The link holds
the whole race: the route's seed, the turns taken, the plane and where it was at every
moment. There is no server and no account. See [`src/game/challenge-share.js`](src/game/challenge-share.js).

## How it is built

| File | What it does |
|---|---|
| `src/sky/flight.js` | The plane: speed, height, banking, tuck, moves, folds. No drawing |
| `src/sky/course.js` | Deals each stretch of road from a seed: scenes, stars, updrafts, forks |
| `src/sky/run.js` | One flight from launch to landing, for every mode |
| `src/sky/foes.js` | Flocks, kites, balloons, biplanes, scissors, lightning and the hawk |
| `src/sky/chase.js`, `beasts.js` | The giants: how they fly, and how they are folded |
| `src/sky/weather.js`, `downpour.js` | The light and weather of each stretch, and what falls from the sky |
| `src/music.js`, `audio.js` | A small band that plays by the bar, and every sound effect |
| `src/sky/places.js`, `kit.js` | The nine places, cut from a shared kit of arches, towers, ships, books |
| `src/sky/deep.js`, `bigdesk.js` | Pieces for the reef and the giant's desk |
| `src/sky/race.js`, `medals.js` | Medal courses: one ring race per place, with times to beat |
| `src/sky/houses.js`, `greens.js` | Streets of houses in nine shapes and four styles; trees, boats, stairs, gardens |
| `src/sky/launchpad.js` | The slingshot stand in each place, and its rubber band |
| `src/sky/geo.js`, `material.js` | Paper geometry, and the shaders for paper, water, sky and shadow |
| `src/sky/stage.js`, `show.js`, `hud.js` | Drawing, camera and the flight readout |
| `src/flight-engine.js` | Joins flight, input, sound, saves and screens |
| `src/main.js` | Menu, Journey, Hangar, board, course editor |

The flight, the course and the hazards know nothing about Three.js, so the tests fly
whole routes in Node. The same seed always lays the same route: daily and weekly
flights are the same for everyone. All the scenery is cut in code, one mesh per 80 m,
which keeps a full view at around 20 draw calls.

## Living Journey

Choose **Begin Journey** from the main menu to start or resume a deterministic four-flight adventure. Each stop offers a safe and risky route with a visible modifier, objective, and reward multiplier. Every destination has authored arrival, escalation, and signature encounters with seeded lane and timing variation, so retries remain recognizable without rerolling.

The chapter also has words. [`src/journey-story.js`](src/journey-story.js) is a
lookup table of authored copy — a chapter premise, a briefing for the stop you
are standing at, a line per route saying what that way through actually is, a
line per pilot saying what they make of taking it, an arrival line on the
results screen and a closing line on the postcard that turns on whether the
Red Dart was beaten. It holds no state and reaches nothing, so `journey.js`
stays a pure state machine and the prose can be rewritten without touching
route generation. Before it, every card read out its modifier and there was no
reason the letter had to get anywhere.

**Chapter 1** runs Paper City → Harbor → Storm → Aurora (formation / Red Dart finale). Finishing Chapter 1 unlocks **Chapter 2 · Desk After Dark**: Golden Fold → Midnight Desk → Stapler Alley → Desk Showdown (formation / Red Dart race).

Milo and Pip each have three cosmetic-only mastery levels covering routes, formation clears, near misses, risky finishes, destinations, and finales. Earlier gate progress remains credited. Mastery can unlock portraits, trails, and postcard borders; stars remain the only spendable upgrade currency.

Completing a chapter unfolds an illustrated destination postcard. **Hangar → Postcards** stores an artwork grid with route history, objectives, stamps, pilot mastery decorations, totals, and share fallback copy. Destination paper-diorama images ship in both the Vercel build and the offline iOS bundle. Navigator is available immediately; collecting four distinct Journey stamps unlocks Daredevil. Classic and every existing game mode remain directly available from the main menu.

## Controls

| Input | Action |
|--------|--------|
| Drag back and let go, or hold **Space** and release | Launch. Drag sideways or use the arrows to aim |
| Mouse, arrows / WASD, left stick | Steer |
| Drag anywhere on the sky (touch) | Steer |
| **Space**, mouse button, or the **Tuck** button | Hold to dive, let go to flare |
| **Q** / **E**, double-tap a direction, or the **Roll** button | Roll. Hold up as well for a loop |
| Shift | Level out |
| Esc | Pause |
| M | Toggle sound |

## Settings

In **Hangar → Logbook & tools → Settings**, the progress kit exports wallet,
planes, upgrades, lifetime counters, missions, awards, Journey, mastery,
postcards, local/seeded records, ghosts, and settings. Download the JSON backup
in a browser, or select and copy its text in the offline iOS app. Restore by
choosing a file or pasting the save, then preview it before applying.

Backups use version 1, accept established game keys only, and are limited to
2 MB and 300 records. Unsupported or invalid data is rejected before writing.
The current profile is saved before restore; **Undo last restore** remains
available after reload. A failed write rolls back the previous profile.
Analytics, service-worker flags, unrelated storage, and the recovery copy are
excluded. This is a portable local save; it does not add cloud sync. Custom
editor routes continue to travel through their existing share codes.

In the route editor, choose a low, middle, or high flight height before
placing birds, scissors, stars, or powers. Buildings remain on the ground.
The map labels each flying item's height. With a keyboard, focus the map,
move its cursor with the arrow keys, and press Enter or Space to place an item.

Menu → **⚙️ Settings** for season override, graphics, accessibility.

## APIs

- `GET/POST /api/leaderboard`
- `GET/POST /api/analytics`

The leaderboard uses Upstash Redis through Vercel's `KV_REST_API_URL` and
`KV_REST_API_TOKEN` environment variables. If both `SCORES_KV_REST_API_URL`
and `SCORES_KV_REST_API_TOKEN` are set, they win, so a replacement database
can be connected in Vercel with the connection name `SCORES`. Upstash archives
free databases that get no requests for a few weeks, so `vercel.json`
schedules one read of the board each day. All-time boards retain the best
100 runs per difficulty; daily and weekly boards retain the best 30 per
period and expire 90 days after their last submission. Reads return the top
15. Daily and weekly runs are assigned to their server-issued start period,
even if they finish after a UTC boundary. Device scores remain separate.

An online run receives a single-use ticket at launch. The server checks the
mode and current daily/weekly seed, integer score bounds (1–100,000,000m and
0–1,000,000 stars), and conservative elapsed-time limits of 5,000m and 500
stars per second with a 30-second allowance. Tickets expire after 48 hours;
identical retries are idempotent. These checks reject malformed and grossly
implausible results, but the client still reports its own score: they cannot
prove a plausible run was played honestly. The API limits submissions to 60
per IP per minute. If the service is unavailable, a flight remains playable
and the app reports that the online score was not saved.

The connected Redis resource uses the free plan with automatic upgrades and
eviction disabled. Its quotas and availability are provider limits; once a
limit is reached, online scores can be unavailable until capacity returns.
Earlier memory-only global scores cannot be migrated. Existing iOS installs
need an updated native bundle to submit using the ticket protocol.

Analytics remains an optional best-effort Vercel function and returns aggregate
funnel counts only.

## Verification

```bash
npm test
npm run build
npm run verify:bundle-budget
npm run build:ios
npm run verify:ios-parity
npm run test:e2e        # dev server
npm run test:e2e:prod   # the real production bundle
```

`test/sky-flight.test.js` holds the plane to its rules: no climb is ever free, a knock
costs one fold, upgrades change the flight. `test/sky-route.test.js` cuts every scene of
every place and flies whole routes with the pilot in `test/sky-pilot.js`. The browser
specs in `e2e/` cover the menus, the Hangar, saves, and launching, flying, pausing and
landing on desktop and phone sizes.

The version before this rebuild is commit `4dc5de5`.

## iOS

A native Swift/Xcode app shell (`ios/`) embeds this exact web build offline
in a `WKWebView` — same code, same assets, same physics, not a separate
reimplementation. A private `paper-plane://game/` origin lets WebKit execute
the shared ES-module bundle without a network connection.
`npm run ios:generate` builds and syncs that shared game into the native app,
while `npm run verify:ios-parity` detects bundle drift. See
[ios/README.md](ios/README.md) for build steps. `npm run ios:release` makes the
App Store archive on a Mac.
