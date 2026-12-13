# Content changes from the Bible, and open writing issues

Run `npm run game:content` for the live report. Content lives in `lib/game/content/`.

## A. Changes made so the text reads correctly in every location

The Bible's placeholder values didn't fit its own templates once filled in
(e.g. "Take the an auto with no driver", "at the the fort's main gate gate",
"The humid, music from somewhere thickens", "Khasi homestay aunty … He hasn't moved").
A regression test keeps these from coming back.

| Where | Bible | Now |
|---|---|---|
| Location table | `{street}`, `{landmark}`, `{ride}` without consistent articles | Each value carries its own article ("the beach road", "Chapora Fort", "an auto with no driver"); templates never add one |
| Location table | `{weather}` = "humid, music from somewhere" etc. | `{weather}` is now a noun (Manali snow, Goa sea haze, Jaisalmer desert wind, Kashmir fog over the lake, Meghalaya rain, Rishikesh river mist, Udaipur mist off the lake, Ladakh freezing dust, Mumbai sea mist, Kerala plantation fog, GHS winter fog). **Please check these — they're mine.** The Bible's text is kept as `mood`. |
| MUJ `{stay}` | "your room in a GHS block" | "GHS block" (the old value only fit the opening, which GHS replaces with its own intro) |
| MUJ `{location}` | — | "Jaipur" ("a pharmacy in Jaipur", "Doors in Jaipur do not") |
| Host pronouns | always "he" | `{he}/{his}/{him}` follow the host; Meghalaya's aunty is "she" (1.3, 3.2, 3.9 and their lines) |
| `{local}` | listed as a placeholder | dropped (no column for it) |
| 1.3, 3.2, 3.9 | "He…", "his belt" | `{He}…`, `{his} belt` |
| 3.3 | "coming up the {street}" | "coming up {street}" |
| 4.1 | "The {street} is empty" / "The whole {street} heard it" / "Take the {ride}" | "{Street} is empty" / "All of {street} heard it" / "Take {ride}" |
| 4.6 | "A {ride} sits by the road" | "{Ride} sits by the road" |
| 4.7 | "The {weather} thickens." | "The {weather} gets worse." |
| 7.9 | "at the {landmark} gate" | "at {landmark}" |
| Cold open 4 | "The {street} looks like…" | "{Street} looks like…" |
| 5.5A | Special line naming the power bank | Standard failure template (the special line is wrong for anyone who didn't take the power bank) |
| Ch 5 failure | "for a {needed}. You packed a {item_name}." | Article included in the value, so "an electric kettle" / "nothing at all" read right |
| Ch 2 options | — | Each option has a short `itemName` for the Ch 5 failure line ("power bank", "rolling pin"…). Mine; please skim. |
| Reveal fate line | "died in Chapter 3, asked the {host} if he was okay" | "died in Chapter 3. {death line}" — the Bible's version needs a past-tense summary for every option, which doesn't exist yet |

Lines only HIT/FATAL options without a narrator line fall back to: HIT "That one cost you a heart." / FATAL "That was the last choice you made tonight."

## B. Writing issues the checker found — all resolved 14 Dec

Fixed as described in DESIGN-DECISIONS.md S1–S3 (new lines written, options
shortened, safe options added, "blood" removed). `npm run game:content` now
reports 0 errors and 0 warnings. Original list, for the record:

1. **No option is safe for everyone** (the Bible's rule) in **4.1, 4.7 and GHS-G4.1**. Every option costs a heart either for QUIET or LOUD players.
2. **26 HIT/FATAL options have no narrator line** (they use the fallback above): 4.4D, 4.7D, 4.9C, 5.2C, 5.2D, 5.4D, 5.5B, 5.5C, 5.5D, 5.6B, 5.6D, 5.7B, 5.7D, 5.8B, 6.2D, 7.1D, 7.3A, 7.3D, 7.4B, 7.5A, 7.5D, GHS-G4.1B, GHS-G5.1B, GHS-G5.1D, GHS-G5.2B, GHS-G5.2D.
3. **Options over 12 words:** 2.3C (17), 2.8B (14 in the longest location), 2.4C, 2.6C, GHS-G3.2D, GHS-G5.1B (12 each).
4. **"blood" in 5.6** — the Bible says no gore words.
