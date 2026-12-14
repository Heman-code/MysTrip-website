# Problems found and how they're solved

Every hole found in the Bible (story, game design, logic, security, growth), with
the solution the engine implements. Items marked **[your call]** are product
decisions that I've filled with a default so the build can continue; change
any of them and the engine changes with it.

## 1. Story and content

| # | Problem | Solution |
|---|---------|----------|
| S1 | 4.1, 4.7, GHS-G4.1 had no option safe for everyone (Bible rule). | Added one option each, grounded in the Bible's "rules of the infected" (*they can't turn a handle; a closed door is always worth something*): 4.1A "Go through a building, shutting each door behind you", 4.7D "Duck into the nearest building and shut the door", GHS-G4.1C "Slip into the parents' guesthouse and bolt the door". This also makes the hiding rule consistent: hiding in the open fails a LOUD player, a shut door doesn't. |
| S2 | 26 HIT/FATAL options had no narrator line. | Wrote all of them in the Tribe Leader's voice: each names the choice that caused it, under 30 words, no gore. |
| S3 | 6 options over 12 words; "blood" in 5.6. | Shortened; 5.6 now uses sound ("every limping step is loud"), which is the infected's own rule. |
| S4 | 4.6 "Hide inside and lock it" makes no sense for an Activa, a Royal Enfield, a roofless jeep or an e-rickshaw. | "Crouch behind it and wait" (same outcomes), line names {ride}. Kashmir ride shikara → tourist cab; Jaisalmer camel cart → old Gypsy (4.6 needs keys, pushing downhill, a horn). |
| S5 | Chapter 3 ("The Stay") is all stairs, corridors, lifts and reception desks; a houseboat and a desert tent have none. | Jaisalmer stay → "desert camp lodge near Sam"; Kashmir → "lakeside lodge on Dal Lake". |
| S6 | 7.2 "along the river" — Jaisalmer and GHS have no river. | "along the back roads". |
| S7 | 7.4 "Give it to them" hands over what you took from the room — but the vial stayed in your bag. | Giving the item away gives the vial away. The reveal says so: "P.S. {name} traded the antidote for a scooter ride." A fair trap the player can see coming. |
| S8 | Hidden liar who carried the vial themselves: "P.S. {name} had the antidote… Nobody asked" reads wrong. | Own line: "…in their own bag the whole time. They never checked." |
| S9 | LOCKED stranger takes a heart before the Ch 7 question; at 1 heart the player dies with no line. | "You locked the {stranger} out in Chapter 3. They remembered." |
| S10 | Placeholder values broke sentences in 11 places (see CONTENT-CHANGES.md). | Article/pronoun-aware fills, plus a test that fails on "the the" / "a an". |

## 2. Game design and fairness

| # | Problem | Solution |
|---|---------|----------|
| G1 | **The two forced liar cards give the game away.** "Hands shaking" / "fever" only ever appear when there's a liar, so after one replay (or one Instagram story) every squad knows. The Council's mystery dies. | Squads with no liar get one shaking/fever-style card 35% of the time, from an innocent. Those cards now *suggest* a liar, never prove one. |
| G2 | **15 seconds isn't enough to read.** Up to 44 words of question + 44 of options ≈ 22 s at normal reading speed; most players would "freeze" on long questions. | The question shows alone first for a reading beat (words ÷ 4 per second, 2–6 s), then the options appear and the 15 s bar starts. |
| G3 | The 15 s timer and the 7.5 s title + cold open collide: if the server starts the clock when the question is fetched, the cold open eats the time. | Cold opens are public text and play first; the question is fetched only after. Server clock = reading beat + 15 s + 4 s network grace. |
| G4 | Refreshing the page could re-roll a bad question, the bite, or the timer. | Every question, bite roll and clue set is decided once on the server and stored; a refresh gets the same question with the time remaining. |
| G5 | Does Chapter 7's HELPED stranger also save a timeout? | Yes: "any HIT in this chapter becomes SAFE" includes "You froze." |
| G6 | Timeout in Ch 1 + Ch 2 both cost a heart — could someone die before Ch 3? | No: 3 hearts, at most one lost per chapter → at least 1 heart entering Ch 3. Tested. |
| G7 | A dead liar "wins" the vote — but the Bible says the liar is "the only survivor". | One rule for everything: **survivors = (who stays per the Council table) ∩ (alive after Ch 7)**. A dead liar who wins: 0% survival, title "Betrayed From Within", and the liar alone stays in the draw (dying never removes anyone from the draw). |
| G8 | **Waiting kills squads.** The Council waits for every member to finish *and* every vote; one slow friend can stall a squad for 11 days, and nobody shares a card they haven't seen. | Council closes when all have voted **or 24 hours after it opens** (non-voters = Trust everyone). The creator can remove a locked member who hasn't started Chapter 1 within 48 hours (if 2+ remain). Nudge button + push notification when the Council opens and when the reveal is ready. **[your call]** |
| G9 | A squad whose Council never opened by 31 Dec 23:59 (someone never finished). | Resolved as "no vote = Trust everyone"; unfinished members don't make it (decision log #3). If the unfinished member is the hidden liar, they never made it to the trucks: treated as voted out, so the others aren't punished for a no-show. |
| G10 | Squad name appears on the card but the Bible never says where it comes from; free text on a public card invites abuse. | Generated from trip-flavoured word lists ("The Maggi Defenders", "Tribe of Bad Decisions"); the creator can re-roll, not type. |
| G11 | "Everyone else in that squad" gets Rs 1,000 / Rs 200 — including players removed by the vote or the bite? | Only members still eligible (same set as the chits). **[your call]** |
| G12 | The Rs 100 finisher coupon: per squad or per person? | Once per person, on their first finished game. |
| G13 | Draw cap (decision #4) vs squads: if a player's 6th squad is ignored for them, does the squad lose its entry? | The cap removes only *that player* from squads 6+; the squad still enters if any other member is eligible. |
| G14 | Winner can't travel 14–17 Jan (Bible open decision). | Next name drawn from the same squad's chits (the Bible's proposal); if none left, the next drawn squad. **[your call]** |
| G15 | **The game killed players before its own twist.** Simulation: with random answers 40% of all players died in Chapter 5 and only 38% reached Chapter 6, so the bite (the Bible's centrepiece) happened in 21–38% of squads instead of 51–76%. The cause: Chapter 5's wrong-item option was FATAL, and the Chapter 2 grab is blind, so that death felt random, which breaks the Bible's own "fair traps" rule. | Wrong item in Chapter 5 now costs a heart, never a life (the Bible's own open decision suggested this). The other FATAL options stay: those are avoidable horror-movie mistakes. Bite chance stays 30%. Realistic players (see below): ~60% reach Chapter 6, bite in 32% / 45% / 55% of duos / trios / fours — close to a coin flip, which is when the Council is most tense. Re-check after the play-test with `npm run game:simulate -- 100000 2027 <skill>`. |
| G16 | (Phase 5) G3 in practice: an answer used to return the next question already issued, so the result screen, title card and cold open ate its 15 s. | Two server calls per chapter instead of one: reading a turn never issues anything (a new chapter comes back as an **intro**); "I'm ready" issues the question and starts the clock. A refresh during an intro replays it with no clock running; a refresh mid-question resumes with the time left. Chapter 7's stranger scene gets its own reading time added to the deadline. ~15 requests per player per game. |
| G17 | (Phase 5) The client's countdown and the server's deadline must agree, and a slow network must not turn a real answer into "You froze." | The phone's countdown ends 4 s before the server's deadline (the network grace), then sends "timed out" itself (a player can only hurt themselves with it). Lost requests are retried until they land; game writes can't count twice. **Known limit:** an answer tapped in the last second on a very bad connection (over 4 s to arrive) still counts as frozen. Raise `timerGraceMs` after the play-test if this bites. |
| G18 | (Phase 5) The opening is "shown before login", but the location is a surprise until the squad starts. | Logged-out teaser says "in the mountains, at a homestay"; the real location appears in the in-game opening. |
| G19 | (Phase 5) Sound files cost download time on slow networks (plan: each loop under 200 KB). | All sounds are made in the browser (WebAudio): 0 KB to download. Off until the player picks "Play with sound"; mute is always visible; sound errors can never stop the game. Vibration on Android. |

## 3. Logic and data integrity

| # | Problem | Solution |
|---|---------|----------|
| L1 | Two members reach Chapter 6 at the same moment → two bites. | Bite roll inside a DB transaction with a squad row lock + a unique index "one bite per squad". |
| L2 | Joining a 3-member squad from two phones at once → 5 members. | Join inside a transaction with a row lock; count checked under the lock. |
| L3 | Double-tap / two tabs answer the same question twice. | Unique (run, chapter); the second answer gets the first answer's result. |
| L4 | Answering a question you weren't given, or an old one. | Server checks the answer is for the run's current, stored question. |
| L5 | Clue cards must be the same for all members. | Picked once when the Council opens, stored on the squad. |
| L6 | Randomness. | Engine takes an injected random source: seeded for tests and the simulation, `crypto.getRandomValues` on the server. |

## 4. Security and cheating

| # | Problem | Solution |
|---|---------|----------|
| C1 | Outcome codes in the browser would let anyone see the safe answer. | The browser only ever receives `{id, chapter, text, options[4]}`; a test fails if any other field leaks. |
| C2 | Can answers be cheated for prizes? | **The draw doesn't depend on answers.** Dying never removes you from the draw; only the bite rules and the vote do. So there's no prize reason to cheat answers. |
| C3 | Fake accounts to make solo squads. | Registration number and WhatsApp unique per account; only MUJ-verified names go into the live chits; winners show college ID. A fake alt can never win. |
| C4 | Guessing squad codes. | 6 characters from a 32-character alphabet without 0/O/1/I (~1.07 billion codes) + join rate limit. |
| C5 | WhatsApp numbers between squadmates. | Never shown. Nudge opens WhatsApp with a prepared message; the player picks the friend. |
| C6 | Proving the draw was fair. | Random seed made at draw time and stored with the pool size; the pick is HMAC-SHA256(seed, label) over squads sorted by id, re-runnable by anyone with `npm run game:verify-draw`. Share claims lock once the draw starts. |
| C7 | One coupon used for two bookings at once. | The coupon is claimed with one conditional UPDATE before the seat; a failed booking or a rejection gives it back. |
| C8 | Free-trip coupon used on a different trip. | Prize coupons carry a `trip_id`; checkout, quote and apply all refuse it elsewhere. |
| C9 | Finisher coupon issued twice (two tabs, two squads). | Unique (user, source) index; the insert is ON CONFLICT DO NOTHING and returns the existing coupon. |

## 5. Who can play **[your call]**

Bible open decision "How to check a player is from MUJ". Default: **anyone with a Google
account can play and share** (more players, more reach); **prizes are for MUJ students
only**: registration number asked at profile, checked against college ID for winners.
Non-MUJ players still get the experience and the card, and their squads can enter the draw
through MUJ members.

## 6. Still open for you

- Mascot name (using "the Tribe Leader"), final game name (using "Last Trip Standing").
- GHS real block names (pack says "your block" until then).
- After the play-test: bite chance (30%) and Chapter 5 harshness.

## 7. Simulation (100,000 squads each, after G15)

Reports: `sim/random-players.txt` (pure clicking) and `sim/realistic-players.txt`
(30% of the time the player picks the least-bad option).

| | Random | Realistic |
|---|---|---|
| Deaths in Ch 1–2 | 0 | 0 |
| Alive after Ch 7 | 24% | 42% |
| Squads with a bite (2 / 3 / 4) | 23 / 33 / 41% | 32 / 45 / 55% |
| Bite rate if everyone reaches Ch 6 (Bible: 51 / 66 / 76%) | 51 / 64 / 76% | 51 / 66 / 76% |
| Full squads carrying the vial (Bible: 45–50%) | 50% | 50% |
| No-liar squads shown a decoy card (target 35%) | 35% | 35% |
| Secret location (target 2%) / GHS pack share (target 60%) | 2.0% / 60% | 2.1% / 60% |

The simulation's votes are random, so its "liar wins 85%" says nothing about real
squads, who talk; the play-test will.
