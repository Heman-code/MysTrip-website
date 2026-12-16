// Last Trip Standing game service. SERVER ONLY.
//
// Every rule is applied here, on the server; API routes only check the
// session, rate-limit, parse input and call these methods. Rules of thumb:
//   • The browser only ever sees display data (views below). No outcomes
//     before answering, no user ids, no WhatsApp/registration numbers,
//     no clues or results before their time.
//   • "Not in this squad" and "no such squad" are the same answer (no probing).
//   • Questions are stored when issued; a refresh can't re-roll or restart a timer.
//   • Deadlines are applied lazily whenever a squad is read, and by a cron as backup.

import { BITE, CHAPTERS, COUNCIL, END_SCREENS, OPENING, RULES } from "../content/story";
import { getLocation, type LocationRow } from "../content/locations";
import { fill } from "../content/fill";
import type { ChapterNo } from "../content/types";
import type { Rng } from "../engine/rng";
import { selectQuestion, findQuestion } from "../engine/select";
import { answerDeadline, readBeatMs, toPublicQuestion, type PublicQuestion } from "../engine/view";
import {
  applyStrangerReturn, markBitten, resolveAnswer, resolveBite, rollBite, runVars, GameRuleError,
} from "../engine/resolve";
import {
  assertValidVote, councilMode, pickClues, resolveSquad,
  type DuoChoice, type Member, type SquadResult, type VoteTarget,
} from "../engine/council";
import type { BiteChoice, Choice, RunState } from "../engine/state";
import { normaliseCode } from "../engine/names";
import { GameStore, type IssuedQuestion, type MemberRow, type SquadContext, type SquadRow } from "../store/repo";
import { GameDbError } from "../store/sql";
import { GameError, notFound } from "./errors";
import { buildReveal, type RevealView } from "./reveal";
import { FINISHER, FINISHER_SOURCE, couponCode } from "../prizes";
import { couponLabel } from "../../coupon-label";

export interface GameConfig {
  startsAt: number;
  closesAt: number;
  /** Squads a player can be in at once (forming / playing / council). */
  maxActiveSquads: number;
  /** Squads a player can create over the whole contest. */
  maxCreatedSquads: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  startsAt: Date.parse(RULES.startsAt),
  closesAt: Date.parse(RULES.closesAt),
  maxActiveSquads: 3,
  maxCreatedSquads: 25,
};

/** Who is calling. The route builds this from the session and the users table. */
export interface Player {
  userId: string;
  displayName: string;
  profileComplete: boolean;
}

const HOUR = 3_600_000;
const OPTION_KEYS = ["A", "B", "C", "D"] as const;

// ── Views (everything the browser can receive) ─────────────────────────────

export interface MemberView {
  memberId: string;
  name: string;
  isMe: boolean;
  isCreator: boolean;
  started: boolean;
  finished: boolean;
  /** Creator only: this member can be removed for not starting (G8). */
  removable?: boolean;
}

export interface SquadView {
  id: string;
  code: string;
  name: string;
  status: SquadRow["status"];
  isCreator: boolean;
  /** Shown once the squad is locked (the location is a surprise until then). */
  location: string | null;
  members: MemberView[];
  min: number;
  max: number;
  me: { memberId: string; chapter: number; finished: boolean };
  /** Your Rs 100 finisher coupon, once you've finished any game (one per person). */
  myCoupon: { code: string; label: string; used: boolean } | null;
  councilClosesAt: number | null;
  contestClosesAt: number;
}

export interface SquadListItem {
  id: string;
  code: string;
  name: string;
  status: SquadRow["status"];
  memberCount: number;
  isCreator: boolean;
}

export type TurnView =
  | {
      /**
       * A chapter's title card and cold open, played BEFORE its question is
       * issued (the server clock starts at issue). Nothing is stored; the
       * client plays it, then calls start.
       */
      kind: "INTRO";
      chapter: ChapterNo;
      chapterTitle: string;
      sound: string;
      coldOpen: string;
      /** Chapter 1 of a fresh run: the opening screens. */
      opening: string[] | null;
      hearts: number;
    }
  | {
      kind: "QUESTION";
      chapter: ChapterNo;
      chapterTitle: string;
      sound: string;
      /** Chapter 7: the stranger comes back (shown for preludeMs before the question; the clock allows for it). */
      prelude: string | null;
      preludeMs: number;
      question: PublicQuestion;
      /** Server-measured time left to answer; 0 = answer now counts as "You froze." */
      remainingMs: number;
      hearts: number;
    }
  | { kind: "BITE"; chapter: 6; chapterTitle: string; sound: string; scene: string; options: readonly string[]; hearts: number }
  | { kind: "FINISHED"; alive: boolean; hearts: number; endScreen: string; prelude: string | null }
  | { kind: "WAITING"; status: "forming" }
  | { kind: "COUNCIL" }
  | { kind: "REVEALED" }
  | { kind: "EXPIRED" };

export interface AnswerView {
  outcome: "SAFE" | "HIT" | "FATAL";
  timedOut: boolean;
  line: string | null;
  hearts: number;
  died: boolean;
  finished: boolean;
  endScreen: string | null;
  /** True for the Bite choice (shown without a safe/hit label). */
  bite: boolean;
  /** The next chapter's intro (never its question: that starts the clock). */
  next?: TurnView;
}

export interface CouncilView {
  mode: "VOTE" | "DUO" | "NONE";
  opening: string;
  prompt: string;
  clues: string[];
  /** Vote targets: everyone but you, plus "TRUST". Duo: TRUST / LEAVE. */
  choices: { value: string; label: string }[];
  myAnswer: string | null;
  answered: number;
  total: number;
  closesAt: number;
}

export interface RevealResponse extends RevealView {
  squadName: string;
  /** Still in the prize draw from this squad (before the per-player cap and the MUJ check). */
  meInDraw: boolean;
  meMemberId: string;
  /** Location name, for the squad card. */
  location: string;
  /** Your Instagram share claim, if any (an admin verifies it). */
  myShare: { handle: string; verified: boolean } | null;
}

// ── Service ────────────────────────────────────────────────────────────────

export class GameService {
  constructor(
    private readonly store: GameStore,
    private readonly rng: Rng,
    private readonly now: () => number = Date.now,
    private readonly config: GameConfig = DEFAULT_CONFIG,
  ) {}

  private assertOpen() {
    const t = this.now();
    if (t < this.config.startsAt) throw new GameError("not_open", "The game hasn't opened yet.");
    if (t >= this.config.closesAt) throw new GameError("closed", "The game closed at 11:59 PM on 31 December.");
  }

  /**
   * Squad + your membership in one query, after applying any deadline that
   * is due (rarely: then it reloads). Not a member → not_found.
   */
  private async load(squadId: string, userId: string, withSeen = false): Promise<SquadContext> {
    if (!isUuid(squadId)) throw notFound();
    const ctx = await this.store.loadContext(squadId, userId, withSeen);
    if (!ctx) throw notFound();
    if (!this.deadlineDue(ctx)) return ctx;
    await this.applyDeadlines(squadId);
    const again = await this.store.loadContext(squadId, userId, withSeen);
    if (!again) throw notFound();
    return again;
  }

  private deadlineDue({ squad, total, answered }: Pick<SquadContext, "squad" | "total" | "answered">): boolean {
    const t = this.now();
    const closed = t >= this.config.closesAt;
    if (squad.status === "forming" || squad.status === "playing") return closed;
    if (squad.status === "council") {
      // No clue cards = a confession: there's no vote, so it goes straight to the reveal.
      // (Normally done the moment the Council opens; this catches one left half-way.)
      const noVote = Array.isArray(squad.clues) && squad.clues.length === 0;
      return noVote || closed || answered >= total || (squad.councilOpenedAt != null && t >= squad.councilOpenedAt + RULES.councilWindowHours * HOUR);
    }
    return false;
  }

  // ── Lobby ──────────────────────────────────────────────────────────────

  // Making or joining a squad needs only a sign-in: details are asked for
  // just before Chapter 1 (startTurn), once the player is hooked.
  async createSquad(p: Player): Promise<SquadView> {
    this.assertOpen();
    const counts = await this.store.squadCounts(p.userId);
    if (counts.active >= this.config.maxActiveSquads) {
      throw new GameError("too_many_squads", `You're already in ${counts.active} squads. Finish one first.`);
    }
    if (counts.created >= this.config.maxCreatedSquads) {
      throw new GameError("too_many_squads", "You've created the maximum number of squads for this contest.");
    }
    const sq = await this.store.createSquad(p.userId, p.displayName, this.rng);
    return this.squadView(sq.id, p.userId);
  }

  async joinSquad(p: Player, rawCode: string): Promise<SquadView> {
    this.assertOpen();
    const code = normaliseCode(String(rawCode ?? ""));
    if (!code) throw new GameError("bad_request", "That doesn't look like a squad code.");
    const counts = await this.store.squadCounts(p.userId);
    try {
      const { squadId, already } = await this.store.joinSquad(code, p.userId, p.displayName);
      if (!already && counts.active >= this.config.maxActiveSquads) {
        // Joined over the limit in a race: undo (still forming, so leaving is allowed).
        await this.store.leaveSquad(squadId, p.userId).catch(() => {});
        throw new GameError("too_many_squads", `You're already in ${counts.active} squads. Finish one first.`);
      }
      return this.squadView(squadId, p.userId);
    } catch (err) {
      if (err instanceof GameDbError) {
        if (err.code === "not_found") throw new GameError("not_found", "No squad with that code.");
        if (err.code === "squad_full") throw new GameError("squad_full", "That squad is full (4 max).");
        if (err.code === "squad_locked") throw new GameError("squad_locked", "That squad has already started.");
      }
      throw err;
    }
  }

  async listSquads(userId: string): Promise<SquadListItem[]> {
    const rows = await this.store.listSquadsForUser(userId);
    return rows.map((s) => ({ id: s.id, code: s.code, name: s.name, status: s.status, memberCount: s.memberCount, isCreator: s.creatorId === userId }));
  }

  async getSquad(squadId: string, userId: string): Promise<SquadView> {
    await this.load(squadId, userId);
    return this.squadView(squadId, userId);
  }

  async lockSquad(squadId: string, userId: string): Promise<SquadView> {
    this.assertOpen();
    await this.load(squadId, userId);
    const r = await this.store.lockSquad(squadId, userId);
    if (r === "not_creator") throw new GameError("not_creator", "Only the squad's creator can start the game.");
    if (r === "too_few") throw new GameError("too_few", "You need at least 2 players.");
    if (r === "not_forming") throw new GameError("squad_locked", "This squad has already started.");
    if (r !== "ok") throw notFound();
    return this.squadView(squadId, userId);
  }

  async leaveSquad(squadId: string, userId: string): Promise<void> {
    const { squad } = await this.load(squadId, userId);
    if (squad.creatorId === userId) throw new GameError("not_creator", "You created this squad. Disband it instead.");
    try {
      await this.store.leaveSquad(squadId, userId);
    } catch (err) {
      if (err instanceof GameDbError && err.code === "squad_locked") throw new GameError("squad_locked", "The game has started. You can't leave now.");
      throw err;
    }
  }

  async disbandSquad(squadId: string, userId: string): Promise<void> {
    const { squad } = await this.load(squadId, userId);
    if (squad.creatorId !== userId) throw new GameError("not_creator", "Only the creator can disband the squad.");
    if (!(await this.store.disbandSquad(squadId, userId))) throw new GameError("squad_locked", "The game has started. It can't be disbanded now.");
  }

  async renameSquad(squadId: string, userId: string): Promise<SquadView> {
    const { squad } = await this.load(squadId, userId);
    if (squad.creatorId !== userId) throw new GameError("not_creator", "Only the creator can change the name.");
    if (!(await this.store.renameSquad(squadId, userId, this.rng))) throw new GameError("squad_locked", "The name is fixed once the game starts.");
    return this.squadView(squadId, userId);
  }

  async removeIdleMember(squadId: string, userId: string, memberId: string): Promise<SquadView> {
    const { squad } = await this.load(squadId, userId);
    if (squad.creatorId !== userId) throw new GameError("not_creator", "Only the creator can remove a player.");
    const target = (await this.store.getMembers(squadId)).find((m) => m.id === memberId);
    if (!target) throw new GameError("bad_request", "That player isn't in this squad.");
    const r = await this.store.removeIdleMember(squadId, userId, target.userId, RULES.inactiveRemovalHours);
    const messages: Record<string, string> = {
      started: "They've already started playing.",
      too_soon: `You can remove someone who hasn't started ${RULES.inactiveRemovalHours} hours after the game began.`,
      too_few: "A squad needs at least 2 players.",
      is_creator: "You can't remove yourself.",
      not_playing: "Players can only be removed while the game is on.",
    };
    if (r !== "ok") throw new GameError("not_now", messages[r] ?? "That player can't be removed.");
    // Removing the last unfinished player may mean everyone left has finished.
    await this.tryOpenCouncil(squadId);
    return this.squadView(squadId, userId);
  }

  /** Issued on first ask; a coupon failure never breaks the game screen. */
  private async finisherCoupon(userId: string): Promise<SquadView["myCoupon"]> {
    for (let i = 0; i < 2; i++) {
      try {
        const c = await this.store.finisherCoupon(userId, couponCode("LTS"), FINISHER, FINISHER_SOURCE);
        return c && { ...c, label: couponLabel(FINISHER.discountPercent, FINISHER.maxDiscountAmount) };
      } catch (e) {
        if (!(e instanceof GameDbError && e.code === "duplicate")) return null; // a code clash retries once
      }
    }
    return null;
  }

  private async squadView(squadId: string, userId: string): Promise<SquadView> {
    const squad = await this.store.getSquad(squadId);
    if (!squad) throw notFound();
    const members = await this.store.getMembers(squadId);
    const me = members.find((m) => m.userId === userId);
    if (!me) throw notFound();
    const isCreator = squad.creatorId === userId;
    const idleCutoff = this.now() - RULES.inactiveRemovalHours * HOUR;
    const removableNow = isCreator && squad.status === "playing" && squad.lockedAt != null && squad.lockedAt <= idleCutoff && members.length > 2;
    return {
      id: squad.id,
      code: squad.code,
      name: squad.name,
      status: squad.status,
      isCreator,
      location: squad.status === "forming" ? null : getLocation(squad.locationId)?.name ?? null,
      members: members.map((m) => ({
        memberId: m.id,
        name: m.displayName,
        isMe: m.userId === userId,
        isCreator: m.userId === squad.creatorId,
        started: m.startedAt != null,
        finished: m.finishedAt != null,
        ...(isCreator ? { removable: removableNow && m.userId !== userId && m.startedAt == null } : {}),
      })),
      min: RULES.squadMin,
      max: RULES.squadMax,
      me: { memberId: me.id, chapter: me.chapter, finished: me.finishedAt != null },
      myCoupon: me.finishedAt != null ? await this.finisherCoupon(userId) : null,
      councilClosesAt: squad.councilOpenedAt ? squad.councilOpenedAt + RULES.councilWindowHours * HOUR : null,
      contestClosesAt: this.config.closesAt,
    };
  }

  // ── Play ───────────────────────────────────────────────────────────────

  /** What this player should see now. Issues (and stores) the next question if needed. */
  /** What this player should see now. Never issues anything: a new chapter comes back as its INTRO. */
  async getTurn(squadId: string, userId: string): Promise<TurnView> {
    const ctx = await this.load(squadId, userId);
    return this.turnFrom(ctx.squad, ctx.me, ctx.seen, false);
  }

  /**
   * Start `chapter` after its intro has played: issues (and stores) its
   * question or the Bite. Idempotent: an already-issued scene comes back
   * as it is. A stale chapter number gets the current chapter's INTRO.
   * Playing needs a complete contest profile (name and WhatsApp).
   */
  async startTurn(squadId: string, userId: string, chapter: unknown, opts: { profileComplete?: boolean; attempt?: number } = {}): Promise<TurnView> {
    const { profileComplete = true, attempt = 0 } = opts;
    if (!Number.isInteger(chapter)) throw new GameError("bad_request", "Which chapter?");
    if (!profileComplete) throw new GameError("profile_required", "Add your details to start playing.");
    const ctx = await this.load(squadId, userId, true);
    return this.turnFrom(ctx.squad, ctx.me, ctx.seen, ctx.me.state.chapter === chapter, attempt);
  }

  private async turnFrom(squad: SquadRow, me: MemberRow, seen: Set<string>, issue: boolean, attempt = 0): Promise<TurnView> {
    const squadId = squad.id;
    const userId = me.userId;
    if (squad.status === "forming") return { kind: "WAITING", status: "forming" };
    if (squad.status === "expired") return { kind: "EXPIRED" };
    if (squad.status === "revealed") return { kind: "REVEALED" };
    const location = getLocation(squad.locationId)!;
    let run = me.state;

    if (run.chapter === 8) {
      return squad.status === "council" ? { kind: "COUNCIL" } : this.finishedView(run, null);
    }
    this.assertOpen();

    const cur = me.currentQuestion;
    if (cur?.kind === "BITE" || run.pendingBite) {
      return this.biteView(run);
    }
    if (cur?.kind === "QUESTION" && cur.chapter === run.chapter) {
      return this.questionView(run, cur, location, null);
    }
    if (!issue) return this.introView(run, location);

    // Self-heal: the squad's bite is ours but the run doesn't show it (a lost race between two tabs).
    if (squad.bittenUserId === userId && run.alive && run.chapter === 6 && !run.pendingBite && !run.bite) {
      run = markBitten(run);
      const bite: IssuedQuestion = { kind: "BITE", chapter: 6, questionId: "BITE", issuedAt: this.now(), deadline: null };
      return this.saveAndShow(squadId, me, run, bite, location, null, attempt);
    }

    // Issue the next scene.
    let prelude: string | null = null;
    if (run.chapter === 6 && !run.bite && !run.pendingBite && rollBite(squad.bittenUserId != null, this.rng)) {
      if (await this.store.claimBite(squadId, userId)) {
        run = markBitten(run);
        const bite: IssuedQuestion = { kind: "BITE", chapter: 6, questionId: "BITE", issuedAt: this.now(), deadline: null };
        return this.saveAndShow(squadId, me, run, bite, location, null, attempt);
      }
    }
    if (run.chapter === 7 && !run.strangerApplied) {
      const scene = applyStrangerReturn(run);
      run = scene.state;
      prelude = scene.text;
      if (scene.died) {
        if ((await this.store.saveRun(me.id, me.version, run, null)) == null) return this.retryTurn(squadId, userId, run.chapter, attempt);
        await this.tryOpenCouncil(squadId);
        return this.finishedView(run, prelude);
      }
    }

    const avoid = new Set(seen);
    for (const a of run.answers) avoid.add(a.questionId);
    const q = selectQuestion(run.chapter as ChapterNo, location, this.rng, avoid);
    const pub = toPublicQuestion(q, run.chapter as ChapterNo, runVars(run));
    const issuedAt = this.now();
    const issued: IssuedQuestion = {
      kind: "QUESTION", chapter: run.chapter, questionId: q.id, issuedAt,
      deadline: answerDeadline(issuedAt, pub) + (prelude ? readBeatMs(prelude) : 0),
    };
    return this.saveAndShow(squadId, me, run, issued, location, prelude, attempt);
  }

  private async saveAndShow(
    squadId: string, me: MemberRow, run: RunState, issued: IssuedQuestion, location: LocationRow, prelude: string | null, attempt: number,
  ): Promise<TurnView> {
    // The stranger scene's text must survive a refresh, so it's stored with the question.
    const toStore = prelude ? { ...issued, prelude } : issued;
    if ((await this.store.saveRun(me.id, me.version, run, toStore)) == null) return this.retryTurn(squadId, me.userId, me.state.chapter, attempt);
    return issued.kind === "BITE" ? this.biteView(run) : this.questionView(run, toStore, location, prelude);
  }

  private retryTurn(squadId: string, userId: string, chapter: number, attempt: number): Promise<TurnView> {
    if (attempt >= 2) throw new GameError("conflict", "Something changed at the same moment. Try again.");
    return this.startTurn(squadId, userId, chapter, { attempt: attempt + 1 });
  }

  private introView(run: RunState, location: LocationRow): TurnView {
    const chapter = run.chapter as ChapterNo;
    const vars = runVars(run);
    const ch = CHAPTERS[chapter];
    const fresh = chapter === 1 && run.answers.length === 0;
    return {
      kind: "INTRO",
      chapter,
      chapterTitle: ch.title,
      sound: ch.sound,
      coldOpen: fill(ch.coldOpen, vars),
      opening: fresh ? [...(location.intro ? [fill(location.intro, vars)] : []), ...OPENING.screens.map((s) => fill(s, vars))] : null,
      hearts: run.hearts,
    };
  }

  private questionView(run: RunState, cur: IssuedQuestion & { prelude?: string }, location: LocationRow, prelude: string | null): TurnView {
    const chapter = cur.chapter as ChapterNo;
    const q = findQuestion(chapter, cur.questionId, location);
    if (!q) throw new GameError("conflict", "This question is no longer available.");
    const vars = runVars(run);
    const ch = CHAPTERS[chapter];
    const shown = prelude ?? cur.prelude ?? null;
    return {
      kind: "QUESTION",
      chapter,
      chapterTitle: ch.title,
      sound: ch.sound,
      prelude: shown,
      preludeMs: shown ? readBeatMs(shown) : 0,
      question: toPublicQuestion(q, chapter, vars),
      remainingMs: Math.max(0, (cur.deadline ?? 0) - this.now()),
      hearts: run.hearts,
    };
  }

  private biteView(run: RunState): TurnView {
    return {
      kind: "BITE", chapter: 6, chapterTitle: CHAPTERS[6].title, sound: CHAPTERS[6].sound,
      scene: fill(BITE.scene, runVars(run)), options: BITE.options, hearts: run.hearts,
    };
  }

  private finishedView(run: RunState, prelude: string | null): TurnView {
    const endScreen = run.alive
      ? fill(END_SCREENS.survived, { hearts: run.hearts })
      : fill(END_SCREENS.died, { n: run.death!.chapter, death_line: run.death!.line });
    return { kind: "FINISHED", alive: run.alive, hearts: run.hearts, endScreen, prelude };
  }

  /**
   * Answer the stored current question. `choice` is "A"–"D". After the
   * server deadline the answer counts as "You froze." Repeating an answer
   * already given returns the same result (double taps, two tabs).
   */
  async answer(squadId: string, userId: string, questionId: unknown, choice: unknown): Promise<AnswerView> {
    // "TIMEOUT": the client's countdown ran out (a player can only hurt themselves with it).
    if (typeof questionId !== "string" || (choice !== "TIMEOUT" && !OPTION_KEYS.includes(choice as never))) {
      throw new GameError("bad_request", "Pick one of the four options.");
    }
    const { squad, me, seen } = await this.load(squadId, userId, true);
    const replay = this.replay(me.state, questionId);
    if (replay) return this.withNext(replay, squad, me, seen);
    if (squad.status !== "playing") throw new GameError("not_now", "This game is no longer being played.");
    this.assertOpen();

    const cur = me.currentQuestion;
    if (!cur || cur.kind !== "QUESTION" || cur.questionId !== questionId || cur.chapter !== me.state.chapter) {
      throw new GameError("wrong_question", "That's not your current question. Refresh to continue.");
    }
    const location = getLocation(squad.locationId)!;
    const q = findQuestion(cur.chapter as ChapterNo, cur.questionId, location)!;
    const timedOut = choice === "TIMEOUT" || (cur.deadline != null && this.now() > cur.deadline);
    const result = resolveAnswer(me.state, cur.chapter as ChapterNo, q, timedOut ? "TIMEOUT" : (choice as Choice));

    const version = await this.store.saveRun(me.id, me.version, result.state, null);
    if (version == null) {
      // Lost a race with another tab: whatever got stored first is the answer.
      const again = await this.store.getMembership(squadId, userId);
      const r = again && this.replay(again.state, questionId);
      if (r) return this.withNext(r, squad, again, seen);
      throw new GameError("conflict", "Something changed at the same moment. Refresh to continue.");
    }
    const finished = result.state.chapter === 8;
    const view = this.answerView(result.state, result.state.answers.at(-1)!);
    if (finished) {
      await this.tryOpenCouncil(squadId);
      return view;
    }
    // The next chapter's intro, from what we already hold: no reload. (Its question is issued by start.)
    const next = await this.turnFrom(squad, { ...me, state: result.state, version, currentQuestion: null }, seen, false).catch(() => undefined);
    return next ? { ...view, next } : view;
  }

  async chooseBite(squadId: string, userId: string, choice: unknown): Promise<AnswerView> {
    if (choice !== "CONFESSED" && choice !== "HIDDEN") throw new GameError("bad_request", "Choose one of the two options.");
    const { squad, me, seen } = await this.load(squadId, userId, true);
    const done = this.replay(me.state, "BITE");
    if (done) return this.withNext(done, squad, me, seen);
    if (squad.status !== "playing" || !me.state.pendingBite) throw new GameError("not_now", "There's no bite to answer.");
    this.assertOpen();
    const state = resolveBite(me.state, choice as BiteChoice);
    const version = await this.store.saveRun(me.id, me.version, state, null);
    if (version == null) {
      const again = await this.store.getMembership(squadId, userId);
      const r = again && this.replay(again.state, "BITE");
      if (r) return this.withNext(r, squad, again, seen);
      throw new GameError("conflict", "Something changed at the same moment. Refresh to continue.");
    }
    const view = this.answerView(state, state.answers.at(-1)!);
    const next = await this.turnFrom(squad, { ...me, state, version, currentQuestion: null }, seen, false).catch(() => undefined);
    return next ? { ...view, next } : view;
  }

  /** A repeated answer gets the same response as the first: the stored result plus the current scene. */
  private async withNext(view: AnswerView, squad: SquadRow, me: MemberRow, seen: Set<string>): Promise<AnswerView> {
    if (me.state.chapter === 8 || squad.status !== "playing") return view;
    const next = await this.turnFrom(squad, me, seen, false).catch(() => undefined);
    return next ? { ...view, next } : view;
  }

  /** The stored result for a question this run already answered, if any. */
  private replay(run: RunState, questionId: string): AnswerView | null {
    const rec = run.answers.find((a) => a.questionId === questionId);
    return rec ? this.answerView(run, rec) : null;
  }

  private answerView(run: RunState, rec: RunState["answers"][number]): AnswerView {
    const last = run.answers.at(-1) === rec;
    const finished = run.chapter === 8 && last;
    const died = !run.alive && run.death?.questionId === rec.questionId;
    return {
      outcome: rec.outcome,
      bite: rec.questionId === "BITE",
      timedOut: rec.choice === "TIMEOUT",
      line: rec.questionId === "BITE" ? (rec.choice === "CONFESSED" ? BITE.confessed : BITE.hidden) : rec.line,
      hearts: rec.heartsAfter,
      died,
      finished,
      endScreen: finished
        ? (run.alive ? fill(END_SCREENS.survived, { hearts: run.hearts }) : fill(END_SCREENS.died, { n: run.death!.chapter, death_line: run.death!.line }))
        : null,
    };
  }

  // ── Council ────────────────────────────────────────────────────────────

  private toEngineMembers(members: MemberRow[]): Member[] {
    return members.map((m) => ({ id: m.id, run: m.state }));
  }

  /** Opens the Council once everyone has finished; a squad with a confession goes straight to the reveal. */
  private async tryOpenCouncil(squadId: string): Promise<void> {
    const members = await this.store.getMembers(squadId);
    if (members.some((m) => m.finishedAt == null)) return;
    const engine = this.toEngineMembers(members);
    const r = await this.store.openCouncil(squadId, pickClues(engine, this.rng));
    if (r === "ok" && councilMode(engine) === "NONE") await this.finalize(squadId, false);
  }

  async getCouncil(squadId: string, userId: string): Promise<CouncilView> {
    const { squad, me } = await this.load(squadId, userId);
    if (squad.status !== "council") throw new GameError("not_now", squad.status === "revealed" ? "The Council has spoken." : "The Council hasn't started yet.");
    const members = await this.store.getMembers(squadId);
    const mode = councilMode(this.toEngineMembers(members));
    const vars = runVars(me.state);
    const choices = mode === "DUO"
      ? COUNCIL.duoOptions.map((label, i) => ({ value: i === 0 ? "TRUST" : "LEAVE", label }))
      : [
          ...members.filter((m) => m.id !== me.id).map((m) => ({ value: m.id, label: m.displayName })),
          { value: "TRUST", label: COUNCIL.trustEveryone },
        ];
    return {
      mode,
      opening: fill(COUNCIL.opening, vars),
      prompt: mode === "DUO" ? COUNCIL.duoPrompt : COUNCIL.votePrompt,
      clues: squad.clues ?? [],
      choices: mode === "NONE" ? [] : choices,
      myAnswer: mode === "DUO" ? me.duoChoice : me.vote,
      answered: members.filter((m) => m.vote != null || m.duoChoice != null).length,
      total: members.length,
      closesAt: squad.councilOpenedAt! + RULES.councilWindowHours * HOUR,
    };
  }

  /** Cast your vote (3–4) or duo answer. Returns whether that closed the Council. */
  async vote(squadId: string, userId: string, target: unknown): Promise<{ revealed: boolean; council: CouncilView | null }> {
    if (typeof target !== "string") throw new GameError("bad_request", "Choose someone, or Trust everyone.");
    const { squad, me } = await this.load(squadId, userId);
    if (squad.status === "revealed") return { revealed: true, council: null };
    if (squad.status !== "council") throw new GameError("not_now", "Voting is only open during the Council.");
    const members = await this.store.getMembers(squadId);
    const mode = councilMode(this.toEngineMembers(members));
    if (mode === "DUO") {
      if (target !== "TRUST" && target !== "LEAVE") throw new GameError("bad_request", "Choose Trust or Leave.");
      // Write-once: a second answer (double tap) keeps the first.
      await this.store.castDuo(me.id, target as DuoChoice);
    } else if (mode === "VOTE") {
      try {
        assertValidVote(members.map((m) => m.id), me.id, target as VoteTarget);
      } catch (e) {
        if (e instanceof GameRuleError) throw new GameError("bad_request", "That's not a valid choice.");
        throw e;
      }
      await this.store.castVote(me.id, target as VoteTarget);
    } else {
      throw new GameError("not_now", "There's no vote in this Council.");
    }
    await this.applyDeadlines(squadId); // closes the Council if that was the last vote
    const after = await this.store.getSquad(squadId);
    if (after?.status === "revealed") return { revealed: true, council: null };
    try {
      return { revealed: false, council: await this.getCouncil(squadId, userId) };
    } catch (e) {
      // Another member's vote closed the Council a moment after ours: ours counted, go to the reveal.
      if (e instanceof GameError && e.code === "not_now") return { revealed: true, council: null };
      throw e;
    }
  }

  // ── Reveal ─────────────────────────────────────────────────────────────

  async getReveal(squadId: string, userId: string): Promise<RevealResponse> {
    const { squad, me } = await this.load(squadId, userId);
    if (squad.status !== "revealed" || !squad.result) throw new GameError("not_now", "The Council hasn't spoken yet.");
    const members = await this.store.getMembers(squadId);
    const view = buildReveal(squad.result, members.map((m) => ({ memberId: m.id, name: m.displayName, run: m.state })));
    return {
      ...view,
      squadName: squad.name,
      meInDraw: squad.result.stays.includes(me.id),
      meMemberId: me.id,
      location: getLocation(squad.locationId)?.name ?? "",
      myShare: me.shareHandle ? { handle: me.shareHandle, verified: me.shareVerifiedAt != null } : null,
    };
  }

  async claimShare(squadId: string, userId: string, handle: unknown): Promise<void> {
    const h = typeof handle === "string" ? handle.trim().replace(/^@/, "").toLowerCase() : "";
    if (!/^[a-z0-9._]{1,30}$/.test(h)) throw new GameError("bad_request", "Enter your Instagram username.");
    const { squad, me } = await this.load(squadId, userId);
    if (squad.status !== "revealed") throw new GameError("not_now", "Share your card after the reveal.");
    if (!(await this.store.claimShare(me.id, h))) throw new GameError("not_now", "Your share has already been verified.");
  }

  // ── Deadlines ──────────────────────────────────────────────────────────

  /**
   * Applies whatever deadline has passed for one squad:
   *   • Council: everyone answered, or 24 h since it opened → reveal.
   *   • Contest closed: forming → expired; playing/council → revealed
   *     (unfinished members don't make it; missing votes = Trust everyone).
   * Safe to call any number of times, from any request, concurrently.
   */
  async applyDeadlines(squadId: string): Promise<void> {
    const squad = await this.store.getSquad(squadId);
    if (!squad) return;
    const t = this.now();
    const closed = t >= this.config.closesAt;
    if (squad.status === "forming") {
      if (closed) await this.store.expireSquad(squadId);
      return;
    }
    if (squad.status === "playing") {
      if (closed) await this.finalize(squadId, true);
      return;
    }
    if (squad.status === "council") {
      const members = await this.store.getMembers(squadId);
      const allIn = members.every((m) => m.vote != null || m.duoChoice != null);
      const windowOver = squad.councilOpenedAt != null && t >= squad.councilOpenedAt + RULES.councilWindowHours * HOUR;
      const noVote = councilMode(this.toEngineMembers(members)) === "NONE";
      if (allIn || windowOver || closed || noVote) await this.finalize(squadId, false);
    }
  }

  /** Computes and stores the result once; retries if a vote lands mid-way ('stale'). */
  private async finalize(squadId: string, fromPlaying: boolean): Promise<void> {
    for (let i = 0; i < 4; i++) {
      const members = await this.store.getMembers(squadId);
      const votes: Record<string, VoteTarget> = {};
      const duo: Record<string, DuoChoice> = {};
      for (const m of members) {
        if (m.vote) votes[m.id] = m.vote;
        if (m.duoChoice) duo[m.id] = m.duoChoice;
      }
      const answers = members.filter((m) => m.vote != null || m.duoChoice != null).length;
      let result: SquadResult;
      try {
        result = resolveSquad({ members: this.toEngineMembers(members), votes, duo });
      } catch {
        // A squad that can't be resolved (e.g. 1 member left) is expired rather than left stuck.
        return;
      }
      const r = await this.store.reveal(squadId, result, answers, fromPlaying);
      if (r !== "stale") return;
    }
  }

  /** Cron backup: everything due, a batch at a time. Returns how many squads it touched. */
  async sweepDeadlines(limit = 200): Promise<number> {
    const t = this.now();
    const due = await this.store.squadsDueForDeadline(new Date(t - RULES.councilWindowHours * HOUR), t >= this.config.closesAt, limit);
    for (const s of due) await this.applyDeadlines(s.id);
    return due.length;
  }
}

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}
