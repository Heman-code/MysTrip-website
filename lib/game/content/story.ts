// Narration, scenes and reveal copy (Bible: "Opening scene", "Director's cut",
// "The Bite", "Campfire Council", "Endings and reveal").
// Placeholders are filled by the engine; see locations.ts for the fill rules.
// Engine-only placeholders: {code} {n} {hearts} {death_line} {name} {voted}
// {vial_holder} {stranger} {needed} {item_name}.

import { LTS_WINDOW } from "./window";
import type { ChapterNo, Item } from "./types";

/** Placeholder until the mascot is named (open decision in the Bible). */
export const NARRATOR = "the Tribe Leader";
export const GAME_NAME = "Last Trip Standing";

export const OPENING = {
  screens: [
    "31 December. Your last trip of the year. You and your squad are in {location}, at a {stay}. Dinner was great. Someone fell asleep mid-sentence. The group chat is finally quiet.",
    '2:13 AM. Your phone buzzes. One message from an unknown number: "DON\'T OPEN YOUR DOOR. Whatever it sounds like." Then the network goes.',
    "I'm the Tribe Leader. I've taken a thousand students on trips this year. Tonight I can't take you anywhere. Tonight you take yourselves. Seven chapters. Three hearts. One of you might not be who you think. Make it to sunrise. Make it to 2027.",
  ],
  button: "Start Chapter 1",
  buttonSignedOut: "Start Chapter 1 (sign in to play)",
  afterFirstLogin: "You're in. Your squad code is {code}. Send it to the friends you'd trust with your life. You might need to.",
} as const;

export type SoundCue = "scream" | "footsteps" | "handle" | "car-alarm" | "heartbeat" | "fire" | "helicopter";

export const CHAPTERS: Record<ChapterNo, { title: string; sound: SoundCue; coldOpen: string }> = {
  1: { title: "2:13 AM", sound: "scream", coldOpen: "The {stay} is quiet in the way places go quiet right after something happens." },
  2: { title: "The Room", sound: "footsteps", coldOpen: "'We're leaving,' someone whispers. 'Now.' You get ten seconds to choose what comes with you." },
  3: { title: "The Stay", sound: "handle", coldOpen: "The corridor light flickers. Downstairs, a TV is still playing the news. Nobody is watching it." },
  4: { title: "The Streets", sound: "car-alarm", coldOpen: "{Street} looks like a photograph: one shoe in the road, a scooter on its side, a phone ringing on the pavement." },
  5: { title: "The Encounter", sound: "heartbeat", coldOpen: "An hour of running. Your legs are shaking. Then you hear it: something behind you that isn't walking." },
  6: { title: "Trust", sound: "fire", coldOpen: "4:40 AM. You've found somewhere to hide. Everyone is still here. Someone has been very quiet." },
  7: { title: "Sunrise", sound: "helicopter", coldOpen: "Grey light. A loudspeaker, kilometres off: 'Survivors to {landmark}. Last trucks leave at 6:30.'" },
};

export const TIMER_SECONDS = 15;
export const TIMEOUT_LINE = "You froze.";

/** Chapter 4: LOUD player whose hiding option fails. */
export const STANDARD_LOUD_LINE =
  "Remember Chapter 1? You made noise. It's been following you ever since. Hiding only works if nobody's looking for you.";

/** Chapter 5: wrong item for "Use what you took from the room". */
export const CH5_FAIL_TEMPLATE =
  "You reached into your bag for {needed}. You packed {item_name}. Chapter 2 called. It wants a word.";
export const NEEDED: Record<Item, string> = {
  LIGHT: "a light",
  KEY: "a key",
  MED: "a first-aid kit",
  TOOL: "something to hit with",
};
/** Player timed out in Chapter 2 and took nothing (decision log #5). */
export const NO_ITEM_NAME = "nothing at all";

/**
 * Shown for a HIT or FATAL whose option has no line in the Bible.
 * WRITER TODO: the Bible wants every death line to name the choice that
 * caused it; the content check lists every option that still uses these.
 */
export const FALLBACK_LINE = {
  HIT: "That one cost you a heart.",
  FATAL: "That was the last choice you made tonight.",
} as const;

/** After Chapter 4, before Chapter 5. */
export const UNKNOWN_NUMBER_MESSAGE = "Don't trust everyone you're with.";

export const STRANGER_RETURN = {
  HELPED: "The {stranger} you helped is waiting at the corner. 'This way. I know a shortcut.'",
  IGNORED: "Nobody waits for you. Nobody owes you.",
  LOCKED: "The {stranger} you locked out is standing at the end of the lane. They've changed.",
} as const;
/** LOCKED costs a heart before the Chapter 7 question; this is the line if it kills. */
export const STRANGER_LOCKED_DEATH_LINE = "You locked the {stranger} out in Chapter 3. They remembered.";

export const BITE = {
  scene:
    "4:40 AM. You're washing your face in a broken sink when you see it. A bite mark on your forearm. Small. Clean. You don't remember when it happened. You know how this works. A few hours. Maybe less. Your squad is asleep in the corner. Nobody saw.",
  options: ["Wake them up and tell the truth", "Roll your sleeve down and say nothing"] as const,
  confessed:
    "You wake them. Nobody says anything for a long time. Then you ask the only question that matters: \"Does anyone have something? Anything?\" They start going through their bags. You'll find out at the Campfire.",
  hidden: "You roll your sleeve down. Your hands are shaking. You tell yourself it's the cold.",
  /** Added to the clue pool when the bitten player hides it. */
  forcedTells: ["Someone's hands were shaking all morning.", "Someone had a fever and blamed the {weather}."],
  liarDiedLine: "They turned. Obviously.",
  ghostVialLine: "Even ghosts pack well.",
} as const;

export const COUNCIL = {
  opening:
    'The sun is up. You made it to {landmark}. Most of you, anyway. Before the trucks leave, the Tribe Leader lights a small fire. "One of you might not be what you were last night. Look at the clues. Talk. Then decide."',
  cardsPerSquad: 3,
  redHerrings: [
    "Someone checked their phone 14 times.",
    "Someone's bag was heavier this morning.",
    "Someone didn't laugh at a single joke after 4 AM.",
  ],
  /** Clue cards for SCRATCHED players (decision log #8, proposal 9). */
  scratchedTells: ["Someone's sleeve was torn.", "Someone kept rubbing their forearm."],
  votePrompt: "Who do you leave behind at the fire?",
  trustEveryone: "Trust everyone",
  duoPrompt: "Your partner is sleeping by the fire. Do you trust them, or do you leave before they wake up?",
  duoOptions: ["Trust", "Leave"] as const,
  duoLeftInnocent: "You left an innocent friend. The trucks don't take people who do that.",
  paranoiaLine: "Paranoia also kills.",
  /**
   * Chance that a squad with NO liar gets one shaking/fever-style card from
   * an innocent. Without it, those two forced cards would prove a liar exists
   * and the mystery dies after one replay.
   */
  decoyBiteTellChance: 0.35,
  /** Same texts as the forced liar cards, so the two are indistinguishable. */
  decoyBiteTells: BITE.forcedTells,
} as const;

export const END_SCREENS = {
  survived:
    "Sunrise. {hearts} hearts left. You made it to 2027, probably. Your squad's fate is decided at the Campfire. Chase them to finish.",
  died: "You died in Chapter {n}. {death_line} Your squad is still out there. You still get a vote at the Campfire, ghost.",
} as const;

export const REVEAL = {
  start: "The Campfire Council has spoken.",
  noBite: "Nobody was bitten tonight.",
  noBiteVotedOut: "And still, you voted out {name}.",
  noBiteTrusted: "And you trusted each other. Good call.",
  bite: "Someone in your squad was bitten in Chapter 6...",
  confessed: "{name} told the truth.",
  confessedCured: "{vial_holder} had the antidote. {name} lives.",
  confessedUncured: "Nobody had the antidote. {name} walked into the sunrise alone.",
  hidden: "{name} hid it.",
  hiddenVote: "You voted out... {voted}.",
  hiddenRight: "Right call. {name} never made it to the trucks.",
  hiddenWrong: "Wrong call. {name} survives. The rest of you are zombie food.",
  vialPs: "P.S. {vial_holder} had the antidote the whole time. Nobody asked.",
  /** The hidden liar carried the vial themselves. */
  vialPsSelf: "P.S. {name} had the antidote in their own bag the whole time. They never checked.",
  /** Someone traded the vial away in Chapter 7.4. */
  vialPsTraded: "P.S. {vial_holder} traded the antidote for a scooter ride.",
  fateSurvived: "{name}: survived with {hearts} hearts",
  // The Bible's example ("died in Chapter 3, asked the {host} if he was okay")
  // needs a past-tense summary of every option, which the Bible doesn't have;
  // until a writer adds them, the death line is used.
  fateDied: "{name}: died in Chapter {n}. {death_line}",
  closing:
    "Next time, bring people you trust. Or at least people who check their bags. See you on a real trip. No zombies, we promise. — The Tribe Leader, MysTrip",
} as const;

/** Survival rate (%) → squad title. */
export const TITLES: Record<number, string> = {
  100: "Unbreakable Tribe",
  75: "Almost Legends",
  67: "Two-Thirds Club",
  50: "Coin Toss Crew",
  33: "Last One Standing",
  25: "Sole Survivor",
  0: "Zombie Food Collective",
};
export const LIAR_WINS_TITLE = "Betrayed From Within";

export const BADGES = {
  hero: "Hero",
  antidote: "Antidote Carrier",
  ghost: "Ghost Voter",
  strangersFriend: "Stranger's Friend",
  silentWalker: "Silent Walker",
} as const;

export const CARD = { width: 1080, height: 1920, footer: "Play at mystrip.in" } as const;

/** Game rules from the Bible, in one place so the engine never hard-codes them. */
export const RULES = {
  startHearts: 3,
  biteChance: 0.3,
  squadMin: 2,
  squadMax: 4,
  packChance: 0.6,
  maxShareBonus: 4,
  /** Decision log #4: only a player's first N revealed squads count for the draw. */
  drawSquadCapPerPlayer: 5,
  /** Server-side timer: grace for mobile network delay on top of TIMER_SECONDS. */
  timerGraceMs: 4000,
  /** Reading beat before the timer starts: words / wordsPerSecond, clamped. */
  readWordsPerSecond: 4,
  readMinMs: 2000,
  readMaxMs: 6000,
  /** Council closes when everyone has voted or this long after it opens. */
  councilWindowHours: 24,
  /** Creator may remove a locked member who hasn't started Chapter 1 after this. */
  inactiveRemovalHours: 48,
  /** All times IST (lib/game/content/window.ts, shared with the website). */
  startsAt: LTS_WINDOW.startsAt,
  closesAt: LTS_WINDOW.closesAt,
} as const;
