# Last Trip Standing — Build Plan

Source of truth: "Last Trip Standing — Story & Question Bible" (Tab 1.docx, 14 Dec 2026).
Live window: 14 Dec 2026 → 31 Dec 2026 23:59 IST (opened early on 14 Dec at Hemant's request; the Bible says 20 Dec). Live draw: 1 Jan 2027.
Build window: 15 Dec → 19 Dec (5 days). Everything below is sized to that.

---

## 1. Rules I follow while building (non-negotiable)

1. **The doc is the spec.** If the doc is silent or contradicts itself, I stop and ask. Every answer goes in §4 "Decision log" before code changes.
2. **The server decides everything.** The browser only ever gets what the player must see *right now*: question text and four option labels. Never outcome codes, flags, which option is SAFE, who is bitten, who holds the vial, other people's votes, or clue sources. All of that stays in the database until the reveal.
3. **Every doc rule gets a test** that names the doc section it checks. No rule is "done" until its test passes.
4. **Phase gates.** A phase is finished only when its gate (§3) is fully green. I don't start the next phase with a red gate.
5. **Database changes are additive only.** New tables and new nullable columns. Nothing existing is dropped or renamed. I show you the SQL before it runs, and a Neon branch (backup) is made first.
6. **Nothing reaches mystrip.in without your OK.** Rollout uses the 0% → test → 100% Worker version split we used on 13 Dec.
7. **Free-plan budget is a hard limit.** Workers Free: 100k requests/day, 10 ms CPU per request, 3 MiB bundle. Neon free compute. Upstash free commands. Each phase measures what it costs.
8. **No secrets or personal data in code, logs, commits or URLs.** `users-export.csv` (untracked, contains user data) is never committed.
9. **Read the Next 16 docs in `node_modules/next/dist/docs/` before using any Next API** (per AGENTS.md).
10. **One branch, one commit per phase**, no push without asking.

---

## 2. Phases

### Phase 0 — Spec freeze (15 Dec, morning)
- Settle the open questions in §5 with you.
- Turn the doc into data: `lib/game/content/*.ts` — 63 core questions, MUJ pack (14), 11 locations, cold opens, death lines, clue cards, reveal lines, titles, badges. Typed, so a typo in an outcome code fails the build.
- **Gate:** a content linter passes (see Phase 1) and you sign off on the decision log.
- **Status (14 Dec):** content transcribed (63 core + 14 GHS = 77 questions, 11 locations, all story text). Checker: 0 errors, 36 writing warnings → `CONTENT-CHANGES.md` §B. Tests: `npm run test:game`. Report: `npm run game:content`.

### Phase 1 — Game engine, no database (15–16 Dec)
Pure TypeScript functions in `lib/game/engine/`, no I/O, so they can be tested exhaustively:
- Question selection (one per chapter, 60% location pack / 40% core, no repeat from the player's last game).
- Outcome resolution: SAFE / HIT / FATAL, hearts (start 3, die at 0), Chapter 4 QUIET/LOUD table, Chapter 5 item check, Chapter 7 stranger effect (HELPED turns HIT→SAFE; LOCKED −1 heart first), timer timeout.
- Flags: NOISE, ITEM, VIAL, STRANGER, SCRATCHED, TELLs, LIAR/CONFESSED.
- Bite roll (30%, at most one per squad), Council clue picking (1–2 liar cards when there is a liar, red-herring fill), vote tally, duo logic, draw eligibility table, survival rate, squad title, badges.
- Placeholder filling for all 11 locations.
- **Content linter** (checks the doc's own rules automatically): every question has 4 options; ≥1 SAFE for everyone; no FATAL in Ch 1–2; every Ch 2 question offers all 4 items; every Ch 5 question has exactly one "Use what you took" and one item-free HIT; word limits (question <45, option <12, death line <30); no gore words; no Hinglish in options; every placeholder resolves in every location.
- **Simulation:** 100,000 random squads. Must reproduce the doc's numbers: bite rate ≈51% duos / 66% trios / 76% fours (minus players already dead), full-squad vial ≈45–50%, zero deaths in Ch 1–2, survival-rate values only in {0, 25, 33, 50, 67, 75, 100}. Report also gives death rate per chapter so we can tune Chapter 5 harshness (open decision in the doc).
- **Gate:** all unit tests + linter + simulation green; I send you the simulation report.
- **Status (14 Dec):** engine done in `lib/game/engine/` (pure, injected randomness). 58 tests, 8 deliberate rule-breaks all caught. Simulation reports in `sim/`. Problems found and fixed: DESIGN-DECISIONS.md.

### Phase 2 — Database (16 Dec)
New tables (names final in Phase 0): `game_squads`, `game_squad_members`, `game_runs` (one per player per squad), `game_answers`, `game_votes`, `game_share_claims`, `game_draws`. New nullable columns on `users` for year, branch, registration number, WhatsApp.
Protections built into the schema, not just the code:
- One bite per squad (partial unique index), max 4 members (checked inside a transaction with a row lock), one vote per member, one answer per question per run (so a double-tap can't answer twice).
- **Gate:** migration SQL reviewed by you → applied to a Neon branch first → tests run against it → applied to main DB.
- **Status (15 Dec):** schema in `lib/db/schema.ts`, migration + rollback in `lib/db/migrations/`, store in `lib/game/store/`. 16 store tests on PGlite pass (5 deliberate guard breaks all caught); `drizzle-kit push` sees no difference; build OK; bundle 2,350 KiB gzip. Waiting on: Neon backup branch + test branch → `scripts/game-db-apply.ts` + `scripts/game-race-test.ts` on the branch → your OK → production.
- **Status (14 Dec):** Neon branches `pre-game-backup` (frozen copy of production, no compute) and `game-test` created. Migration applied to `game-test` (3 tables, 8 functions, 4 triggers). Live race test run 4 times, 32/32 checks pass (11 simultaneous joins → 4 members; 20 bite claims → 1; 10 saves → 1; 8 Council opens → 1; double votes → 1 each; 4 reveals → 1; remove-vs-start seen in both orders, always consistent); no leftovers. Local runs need `NODE_OPTIONS="--require ./scripts/dns-neon-preload.cjs"` (ISP DNS can't resolve *.neon.tech). Production apply: done 14 Dec with your go-ahead (3 tables, 8 functions, 4 triggers; 571 users and 39 trips intact; live site OK). `game-test` kept for Phase 4 API testing; `pre-game-backup` kept until after the 1 Jan draw. **Phase 2 complete.**

### Phase 3 — Sign-in and profile (16–17 Dec)
- Add Google login next to the current email login (today the site has email + password only). Same email = same account, so existing users keep their trips and coupons.
- Profile completion screen: name, year, branch, registration number, WhatsApp. Validation on the server. Privacy page updated to say what we collect and why.
- **Gate:** sign-in works for a new Google user, an existing email user, and a user who has both; existing login, dashboard and booking flow still work (regression check).
- **Status (14 Dec):** code done. Google button appears only when `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` are set. Account rules in `lib/auth/google-account.ts`: same email = same account; imported travellers activate in place; one welcome coupon. Fixed: email signup could have claimed a Google-only account (it has no password) → now refused. Profile at `/play/profile` + `/api/play/profile` (MUJ fields only for MUJ students; reg no + WhatsApp one per account; rate-limited; no-store). Privacy page updated. Tested on `game-test` via `scripts/dev-testdb.mjs`: email login, profile save/validation/duplicates/field-smuggling, 6/6 Google account cases (`scripts/game-google-account-test.ts`), dashboard regression. 80/80 unit tests; build OK; bundle 2,385 KiB. Google OAuth client "MysTrip web" (Cloud project `mystrip`) created and consent screen published 14 Dec; origins/redirects for mystrip.in, www.mystrip.in and localhost:3000. Real Google sign-in tested locally on `game-test`: matched the existing email account (1 account, no new coupon, password still works). `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` in `.env.local` and as Cloudflare secrets. **Phase 3 complete** (goes live with the next deploy).

### Phase 4 — Game API (17 Dec)
Small set of endpoints, each one: checks the session, checks the player is a member of *that* squad, validates input, is rate-limited, and returns only display data.
- Squad: create, join by code, lock, leave (before lock), status.
- Play: get current question, answer. The 15-second timer is enforced on the server (question issued-at time stored; answers after 15 s + small network grace count as "You froze").
- Council: get clue cards, vote. Reveal: get result (only after Council is closed).
- Deadline handling for 31 Dec 23:59 (unvoted → Trust everyone; unlocked squads expire) done when a squad is next read, plus a Cloudflare cron trigger as backup.
- **Gate:** API tests for every endpoint, including attacks: another squad's ID, answering twice in parallel, answering a question you weren't given, joining a full squad from 5 phones at once, voting before Council opens, reading the reveal early. Inspect every response for leaked fields.
- **Status (14 Dec):** service in `lib/game/service/` (rules, views, deadlines), routes under `/api/play/squads/…` (list/create, join, `[id]` status + lock/leave/disband/rename/remove, `turn`, `council`, `reveal` + share claim), all going through one wrapper (`http.ts`): session, same-site check, Upstash rate limit, 2 KB JSON cap, safe errors, `no-store`. 16 service tests on PGlite (whole games for duo/trio, forced bite, confession, 24 h Council close, 31 Dec close, cron sweep, idle removal, all the attacks); 7 deliberate rule-breaks, 6 caught (the 7th is harmless: the result doesn't exist before the reveal). End-to-end over HTTP on `game-test` (`scripts/game-api-e2e.ts`): 12/12 pass, including 4 simultaneous joins → 3 in + 1 "full", outsider 404 on every endpoint, cross-site 403, 3 parallel answers → 1 result, no ids/emails/WhatsApp/outcomes in any response. Speed: each request now loads everything in one DB query and an answer returns the next question too (one request per move): p50 0.9 s from Delhi to Neon's region, was 2 s. Deadline backup: `worker.ts` wraps the OpenNext worker with a 30-minute cron → `/api/play/cron` (secret `CRON_SECRET`, set locally and on Cloudflare; 404 without it). 96/96 tests; build OK; bundle 2,423 KiB. **Phase 4 complete** (not deployed).

### Phase 5 — Player screens (17–18 Dec)
Opening (3 screens, shown before login), lobby (create / join / share code), chapter flow (title card → cold open → question with timer → HIT/FATAL effects), personal end screen with finished/not-finished ticks, sound (off until "Play with sound", mute always visible, each loop <200 KB), vibration on Android.
- Built as one client page that talks to the API once per answer, so a full game is about 20 requests, not 100.
- **Gate:** full game played in the browser pane on mobile size; tested on a real low-end Android and an iPhone; no layout jump, no stuck state after refresh mid-chapter, works on slow 3G throttling.
- **Status (14 Dec):** screens built: `/play` (logged out: the opening teaser + sign in, keeping an invite code; logged in: your squads, join by code, create), `/play/[id]` (lobby with code, invite via share sheet or WhatsApp, live member list, creator start/rename/delete, leave; then the run: opening, title card, cold open, question with server-timed countdown, hit/death effects, the Bite; then your end screen, who has finished, a WhatsApp nudge, and the hand-off to the Council). API change (G16): chapters start with an intro, the clock starts at "I'm ready". Played in the browser pane at 375×812 and 320×568 on `game-test`: a full 3-player squad to the Campfire, a death in Chapter 5, a survivor with a hidden bite, a timeout, refresh mid-question (same question, clock kept running), refresh during an intro and on the Bite, and a simulated bad network (+2.5 s per request, every other request failing): the "Reconnecting" strip shows and the answer still counts. Found and fixed in testing: a Chapter 7 sound crashed the page (now sound can never crash the game, and a game-styled error page reloads into the saved game); the last option needed scrolling during the timer on an iPhone SE (now fits); buttons moved between story screens (now pinned). Player profile now returns to the game. 98/98 tests; API end-to-end 12/12; build OK; bundle 2,447 KiB. **Not yet done:** the real low-end Android and iPhone checks (need your phones; Phase 8 on the preview deploy). **Phase 5 complete** (not deployed).

### Phase 6 — Council, reveal and squad card (18 Dec)
Clue cards, private vote (3–4) or duo question (including the liar's decoy question), tap-through reveal, per-member fate lines, 1080×1920 squad card drawn in the browser (no server cost), Share to story via the phone's share sheet with download fallback.
- **Gate:** each row of the doc's eligibility tables played end to end with test squads; card checked on Instagram on Android and iPhone.
- **Status (14 Dec):** `Council.tsx` (the fire, the same 3 clue cards for everyone one at a time, then a private write-once vote or the duo question with a confirm step; the liar sees exactly the same duo question; waiting screen with count, 24 h close time and a WhatsApp nudge; moves to the reveal on its own), `Reveal.tsx` (story told line by line, then title, survival %, everyone's fate and badges, your draw status, the squad card, the share-bonus claim), `lib/game/client/card.ts` (1080×1920 PNG drawn in the browser, first names only, text kept out of Instagram's top/bottom bars; share sheet with the file, download where that isn't supported). Reveal API now also returns the location and your share claim. Eligibility: `eligibility.test.ts` plays all 18 table rows end to end through the service (no bite trust/paranoia/tie/missing votes, duo trust/leave, confessed cured/self-cured/uncured, hidden caught/missed/trusted, duo liar both ways, dead liar, deadline liar/innocent, ghost votes) plus privacy checks (Council view never names the bitten player, no user ids in the reveal); 3 deliberate rule-breaks all caught. Played in the browser pane at 375×812 on `game-test`: last player finishes → Campfire, clues, vote, refresh keeps the vote, other votes arrive → reveal opens by itself, card, share claim (bad handle refused, good handle saved). Fixed in testing: brief stale "Not started" after finishing; card text under Instagram's bars. 119/119 tests; build OK; bundle 2,450 KiB. **Not yet done:** posting the card to Instagram from a real Android and iPhone (Phase 8 preview deploy). **Phase 6 complete** (not deployed).

### Phase 7 — Admin and draw (18–19 Dec)
Admin page: live counts, squads, share-claim review, eligibility export, weighted squad draw with a recorded random seed (so the draw can be shown to be fair), "already won" exclusion, coupon issuing (Rs 100 for finishers, prize coupons for winners).
- **Gate:** dry-run draw on test data; coupons apply at checkout and can't be stacked.
- **Status (14 Dec):** `/admin/game` (admins only; the role is re-read from the DB on every request, so a demoted admin is out at once). Tabs: Overview (live counts, 30 s refresh), Squads, Share claims (Seen it / Not found, fixed once the draw starts), Draw (readiness, eligibility CSV, settle all squads, finisher-coupon backfill, dry run, then per prize: draw → chits to write out → "Pulled this name" → ID checked → coupons; "Can't take it" with a reason → next chit; no chits left → redraw). Irreversible buttons need a second tap within 4 s. Draw (`lib/game/admin/draw.ts`): entries = 1 + verified shares (max 4); a player's first 5 revealed squads only; chits = MUJ members with a registration number who stay; a past winner and an already-drawn squad are skipped; the pick is HMAC-SHA256(seed, label) over the squads sorted by id, and the seed, label and pool size are stored, so `npm run game:verify-draw` re-runs any pick (20,000-seed test: picks follow the weights). The real draw is refused until 31 Dec 23:59 IST has passed and no squad is still unsettled. Coupons: ₹100 for every finisher, issued once per person the first time they see their end screen or reveal (shown as a copyable card); prize coupons per the Bible table (free trip and 50% are for the chosen trip only; squadmates' coupons go to the same people as the chits, G11). Migration `0002_lts_coupons` (coupon types, `coupons.trip_id`, `coupons.source`, one coupon per person per source) applied to `game-test`. Checkout changes: a coupon is now claimed atomically when the booking is made (two bookings with one coupon → one 201, one 409); a trip-only coupon is refused on other trips; rejecting a booking gives the coupon and the seat back (two rejects at once → one); a coupon covering the whole price skips the payment QR and screenshot. Tested on `game-test` in the browser pane: share review, dry run, draw, decline with reason, record, confirm, coupons, free-trip checkout race, reject, non-admin 404, cross-site 403, CSV download. 133/133 tests (13 admin; 5 deliberate rule-breaks caught, 2 harmless ones not); build OK; bundle 2,477 KiB. **Before deploy:** apply migration 0002 to production (needs your OK; the new checkout code reads the new columns). **Phase 7 complete** (not deployed).

### Phase 8 — Hardening and play-test (19 Dec)
- Security review of the whole diff; leak audit of every API response; rate-limit check.
- Load test against a 0%-traffic Worker version: 300 simulated players at once; measure requests per game, CPU per request, DB time. Confirm we stay inside free limits at our target player count.
- Internal play-test with 3–4 real squads; tune bite % / Chapter 5 if the doc's play-test rule says so.
- Kill switch (`GAME_ENABLED`) to pause the game without a redeploy.
- **Gate:** you play a full squad game on production-like data and say go.
- **Status (14 Dec):** Security review of the game diff: request wrappers, auth/Google mapping, profile, admin, cron, checkout. Fixed: an `Origin: null` header crashed the same-site check (now 403); profile saves had no same-site check (now 403 cross-site). Leak audit (`scripts/game-api-e2e.ts`, now 15 checks): no user ids, emails, WhatsApp numbers, registration numbers, other players' coupon codes or share handles in any game response; admin API 404 for players and visitors; pages pass only ids. Rate limit: 70 reads in a burst → 59 served, 11 refused (429). Kill switch: Worker secret `GAME_ENABLED=false` pauses every game request (players see "Game paused… your game is saved" and carry on after; admin keeps working; cron skips). Load test (`scripts/game-load-test.ts`, production build on `game-test`): 300 players / 100 squads at once, ~1.5 s thinking per answer → 100/100 reached the reveal, 18.4 API requests per player, ~100 req/s peak, p50 0.56 s, p90 2.1 s, no errors. It found 2 real bugs, both fixed with tests that fail without the fix: (1) when two last votes land together, the slower voter got "The Council has spoken" although their vote counted (now goes to the reveal); (2) a confession squad left half-way (request killed between opening the Council and the reveal) showed an empty vote screen for 24 h (now any look finishes it). Free-plan budget: ~25 Worker requests per player with page loads → ~4,000 players/day inside 100k; Upstash 1 command per game request. 135/135 tests; build OK; bundle 2,472 KiB. **Needs people, not code:** real Android/iPhone play and Instagram card check; a play-test with 3–4 real squads.

### Phase 9 — Launch and run (20 Dec → 1 Jan)
- Deploy with the version split; promote to 100% on your OK.
- Daily check: errors, request count vs free limit, stuck squads, share claims.
- 31 Dec 23:59: deadline closes; 1 Jan: draw from the admin page.

---

## 3. Verification loop (run at every gate)

1. `npx tsc --noEmit` — no type errors.
2. `npx eslint app components lib` — clean.
3. Unit + API tests — all green, including the doc-rule tests.
4. `npm run build` — succeeds.
5. `npx wrangler deploy --dry-run` — bundle under 3 MiB gzip (currently ~2.4 MiB; the game must stay small).
6. Browser check in the preview pane: the feature, plus the home page, login, dashboard and a trip registration page (to prove nothing else broke).
7. Leak check: read every new API response and confirm no hidden field is in it.
8. Update §4 and the checklist below, then commit.

If any step fails: fix, then restart the loop from step 1.

---

## 4. Decision log

| # | Question | Decision | Date |
|---|----------|----------|------|
| 1 | Login | Add Google login; link existing email accounts by email. Hemant creates the Google OAuth client. | 2026-12-14 |
| 2 | Instagram share bonus | Player submits IG handle after sharing; admin ticks it off against @mystrip.in story mentions. | 2026-12-14 |
| 3 | Unfinished members at 31 Dec 23:59 | Count as "didn't make it", not eligible; Council closes and squad is revealed; others stay eligible. | 2026-12-14 |
| 4 | Squads per person | Unlimited play; only a player's first 5 revealed squads count toward the draw. | 2026-12-14 |
| 5 | Timer timeout flags | Ch 1 → LOUD; Ch 2 → no item (fails every Ch 5 item check, no VIAL); Ch 3 → IGNORED; Ch 6/7 → no TELL; Bite scene has no timer. Timeout always costs 1 heart ("You froze."). | 2026-12-14 |
| 6 | Duo, both clean | Both answer; if either picks Leave, the "Clean / Leave" row applies (neither stays in the draw). | 2026-12-14 |
| 7 | Confessed player holding the vial | Cured — "any squad member" includes themselves. | 2026-12-14 |
| 8 | Non-blocking proposals 8–12 in §5 | Accepted as proposed. | 2026-12-14 |

---

## 5. Gaps and contradictions found in the doc (need answers)

**Blocking (needed before Phase 1/2):**
1. **Login.** The site has email + password only; the doc says Google login. Adding Google needs a Google Cloud OAuth client (you create it; I can't). Add Google, or keep the existing login?
2. **Instagram share bonus (+1 per member, up to +4).** There's no way for the website to check someone's Instagram story automatically. Options: player submits their IG handle and you tick it off against @mystrip.in's story mentions in admin; or upload a screenshot; or drop the bonus.
3. **Members who never finish.** The Council waits for everyone, and the doc never says what happens at 31 Dec 23:59 if someone hasn't finished Chapter 7. Proposal: unfinished members count as "died / didn't finish", the Council closes, the squad is revealed, and the unfinished member isn't eligible.
4. **Squads per person.** Doc leaves it open. With no cap, one person with friends' accounts can make many squads. Proposal: cap at 5 *revealed* squads per player for the draw (they can still play more for fun).
5. **Timer timeout = "You froze" + lose a heart.** What flag does a timeout set? Proposal: Ch 1 → LOUD; Ch 2 → no item (fails every Ch 5 item check); Ch 3 → IGNORED; Ch 6 → no TELL; Bite scene → no timer (it's the key moment).
6. **Duo where both are clean.** The table has one answer per partner but both play. Proposal: both answer; if either chooses Leave, the leaver's row applies ("Neither").
7. **Does a confessed bitten player's own vial cure them?** Doc says "any squad member holds VIAL". Proposal: yes, including themselves.

**Non-blocking (I'll use the proposal unless you say otherwise):**
8. `{local}` is listed as a placeholder but the location table has no column for it. Proposal: drop it.
9. SCRATCHED is set in Ch 3 (3.1, 3.9) too, not only Ch 4–5 as the table says, and the doc gives no clue-card text for it. Proposal: two red-herring lines like "Someone's sleeve was torn."
10. "Nudge on WhatsApp" — showing squadmates' WhatsApp numbers to each other would leak them. Proposal: the button opens WhatsApp with a pre-written message and the squad link; the player picks the friend themselves.
11. Coupons: the current coupon system is percentage-only, one per user. Contest coupons are flat amounts (Rs 100/200/1,000) and "one coupon per booking". Needs a new coupon type; checked against current checkout so stacking is impossible.
12. Squad card names: show first names only on the public card.
13. Contest terms page (eligibility, dates, draw method, prizes, no purchase needed). The doc doesn't include one; you should have one before launch.
14. Doc's own open decisions (mascot name, game name, MUJ check, winner can't travel 14–17 Jan, bite %, Ch 5 harshness, Hinglish level, GHS block names) — still need your answers; bite % and Ch 5 can wait for the play-test.

---

## 6. Free-plan budget (to be measured in Phase 8)

- Per game (target): ~20 API requests + page load; static assets don't count against the 100k/day request limit.
- 100k requests/day ≈ 3,000–4,000 full games per day with page views on top. If we approach 70%, I'll tell you before it breaks, not after.
- Squad card is drawn in the browser, never on the server.

## 7. Ideas to get more people playing (within the doc's rules)

- Invite link `mystrip.in/play/<code>` with a rich WhatsApp/Instagram preview image, so a squad code spreads by link, not by typing.
- The opening scene is public and fast (no login), so a shared link hooks people before asking them to sign in.
- Push / WhatsApp-share reminders to squadmates who haven't finished (the Council waits for them, so this is what turns starts into reveals).
- A public "squads revealed so far" counter on the home page banner (no names).
