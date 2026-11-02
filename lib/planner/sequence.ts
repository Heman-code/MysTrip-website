import { travelTimeMinutes, type LatLng } from "./geo";

// Defaults to the pure haversine estimate so the algorithm (and its unit
// tests) never need a network dependency — the DB-aware wrapper can pass a
// real Distance-Matrix-backed function in for actual accuracy.
export type TravelTimeFn = (a: LatLng, b: LatLng) => number;

export interface DayHours {
  open: string;
  close: string;
}

export interface EventWindow {
  startTime: string;
  endTime: string;
  isMustSee: boolean;
}

export interface SequenceStop {
  poiId: string;
  lat: number;
  lng: number;
  openingHours: DayHours[]; // resolved for the plan date's weekday; [] = closed that day
  avgVisitDurationMinutes: number;
  events: EventWindow[];
}

export interface SequencedStop {
  poiId: string;
  arrival: string; // "HH:MM"
  departure: string;
}

export interface SequenceResult {
  order: SequencedStop[];
  // POIs that could not be fit into today's plan under any ordering —
  // surfaced to the caller instead of being silently dropped.
  infeasible: string[];
}

export interface StartPoint extends LatLng {
  time: string; // "HH:MM"
}

export function parseTime(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function formatTime(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface StopVisit {
  arrival: number;
  departure: number;
  travel: number;
  wait: number;
}

// Schedules one stop given when and where the traveler is free. Returns null
// if the stop can't be fit, which also rules out every route with this prefix.
function visitStop(stop: SequenceStop, currentTime: number, travel: number): StopVisit | null {
  if (stop.openingHours.length === 0) return null;

  const rawArrival = currentTime + travel;
  const windows = stop.openingHours
    .map((h) => ({ open: parseTime(h.open), close: parseTime(h.close) }))
    .sort((a, b) => a.open - b.open);
  const window = windows.find((w) => w.close > rawArrival);
  if (!window) return null;

  let arrival = Math.max(rawArrival, window.open);
  if (arrival >= window.close) return null;

  // A must-see event isn't just checked against wherever normal opening-hours
  // waiting happened to land us — we actively wait for it, the way a traveler
  // would time their visit around a fixed show rather than arrive and miss it.
  const mustSeeEvents = stop.events.filter((e) => e.isMustSee);
  if (mustSeeEvents.length > 0) {
    const eventWindows = mustSeeEvents
      .map((e) => ({ start: parseTime(e.startTime), end: parseTime(e.endTime) }))
      .sort((a, b) => a.start - b.start);
    const eventWindow = eventWindows.find((w) => w.end > arrival);
    if (!eventWindow) return null; // every must-see window has already passed
    arrival = Math.max(arrival, eventWindow.start);
    if (arrival >= eventWindow.end || arrival >= window.close) return null;
  }

  const departure = arrival + stop.avgVisitDurationMinutes;
  if (departure > window.close) return null;

  return { arrival, departure, travel, wait: arrival - rawArrival };
}

interface BestRoute {
  perm: SequenceStop[];
  arrivals: number[];
  departures: number[];
  cost: number;
}

// Depth-first branch and bound over visit orders. A complete route visits every
// must-see stop, so the must-see bonus is the same for all of them and the
// objective reduces to minimising travel + wait. That cost only grows along a
// route, so a prefix can be abandoned as soon as it's infeasible or already no
// better than the best complete route, without ever losing the optimum. The
// Worker has a tight CPU budget, and trying all 40,320 orders of a full
// shortlist doesn't fit in it.
function bestFeasiblePermutation(
  stops: SequenceStop[],
  start: StartPoint,
  travelTimeFn: TravelTimeFn
): BestRoute | null {
  const n = stops.length;
  const travelFromStart = stops.map((s) => travelTimeFn(start, s));
  const travelBetween = stops.map((a) => stops.map((b) => travelTimeFn(a, b)));
  // Cheapest possible way into each stop: the remaining stops must each still
  // be reached somehow, which tightens the bound before any of them is tried.
  const cheapestInto = stops.map((_, j) =>
    Math.min(travelFromStart[j], ...stops.map((_, i) => (i === j ? Infinity : travelBetween[i][j])))
  );

  const used = new Array<boolean>(n).fill(false);
  const order: number[] = [];
  const arrivals: number[] = [];
  const departures: number[] = [];
  let best: BestRoute | null = null;

  const search = (currentTime: number, cost: number, remainingBound: number) => {
    if (order.length === n) {
      best = {
        perm: order.map((i) => stops[i]),
        arrivals: [...arrivals],
        departures: [...departures],
        cost,
      };
      return;
    }

    const last = order[order.length - 1];
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      const travel = order.length === 0 ? travelFromStart[i] : travelBetween[last][i];
      const visit = visitStop(stops[i], currentTime, travel);
      if (!visit) continue;

      const nextCost = cost + visit.travel + visit.wait;
      const nextBound = remainingBound - cheapestInto[i];
      if (best && nextCost + nextBound >= (best as BestRoute).cost) continue;

      used[i] = true;
      order.push(i);
      arrivals.push(visit.arrival);
      departures.push(visit.departure);
      search(visit.departure, nextCost, nextBound);
      used[i] = false;
      order.pop();
      arrivals.pop();
      departures.pop();
    }
  };

  search(parseTime(start.time), 0, cheapestInto.reduce((sum, t) => sum + t, 0));
  return best;
}

function leastSlackStop(stops: SequenceStop[]): SequenceStop {
  const slack = (s: SequenceStop) => {
    const span = Math.max(...s.openingHours.map((h) => parseTime(h.close) - parseTime(h.open)));
    return span - s.avgVisitDurationMinutes;
  };
  return stops.reduce((worst, s) => (slack(s) < slack(worst) ? s : worst));
}

// Exact search over the shortlist (capped at 8 stops): provably optimal and —
// unlike a greedy nearest-neighbor pass — it won't strand a plan on a stop
// that's about to close or miss a fixed-time event window entirely.
export function computeSequence(
  allStops: SequenceStop[],
  start: StartPoint,
  travelTimeFn: TravelTimeFn = travelTimeMinutes
): SequenceResult {
  let remaining = allStops.filter((s) => s.openingHours.length > 0);
  const infeasible: string[] = allStops.filter((s) => s.openingHours.length === 0).map((s) => s.poiId);

  while (remaining.length > 0) {
    const best = bestFeasiblePermutation(remaining, start, travelTimeFn);
    if (best) {
      return {
        order: best.perm.map((stop, i) => ({
          poiId: stop.poiId,
          arrival: formatTime(best.arrivals[i]),
          departure: formatTime(best.departures[i]),
        })),
        infeasible,
      };
    }

    // No ordering fits every stop — find one whose removal unblocks the rest.
    let culprit = remaining.find((candidate) => {
      const withoutCandidate = remaining.filter((s) => s.poiId !== candidate.poiId);
      return withoutCandidate.length === 0 || bestFeasiblePermutation(withoutCandidate, start, travelTimeFn) !== null;
    });
    if (!culprit) culprit = leastSlackStop(remaining);

    infeasible.push(culprit.poiId);
    remaining = remaining.filter((s) => s.poiId !== culprit!.poiId);
  }

  return { order: [], infeasible };
}

export interface EarlierStartSuggestion {
  suggestedTime: string; // "HH:MM"
  resolvedPoiIds: string[]; // infeasible at the chosen time, feasible at suggestedTime
  tightPoiIds: string[]; // must-see events caught with a comfortable margin at suggestedTime, but barely at the chosen time
}

const CANDIDATE_OFFSETS_MINUTES = [30, 60, 90, 120];
export const EARLIEST_FLOOR_MINUTES = 6 * 60; // 06:00 — don't suggest an unreasonably early start
const TIGHT_MUST_SEE_BUFFER_MINUTES = 10;

// Stops whose scheduled arrival lands within TIGHT_MUST_SEE_BUFFER_MINUTES of
// a must-see event's *end* — the traveler would catch only the tail end.
function findTightMustSeeStops(stops: SequenceStop[], result: SequenceResult): string[] {
  const tight: string[] = [];
  for (const entry of result.order) {
    const stop = stops.find((s) => s.poiId === entry.poiId);
    const mustSeeEvents = stop?.events.filter((e) => e.isMustSee) ?? [];
    if (mustSeeEvents.length === 0) continue;

    const arrival = parseTime(entry.arrival);
    const hitWindow = mustSeeEvents
      .map((e) => ({ start: parseTime(e.startTime), end: parseTime(e.endTime) }))
      .find((w) => arrival >= w.start && arrival < w.end);
    if (hitWindow && hitWindow.end - arrival <= TIGHT_MUST_SEE_BUFFER_MINUTES) {
      tight.push(entry.poiId);
    }
  }
  return tight;
}

// Only two objectively-computable triggers count as "worth an earlier start":
// a stop that doesn't fit at the chosen time but would with one, and a
// must-see event caught with an uncomfortably thin margin. Nothing subjective
// (crowds, lighting, "best time of day") — there's no data for that.
export function suggestEarlierStart(
  stops: SequenceStop[],
  start: StartPoint,
  baseResult: SequenceResult,
  floorMinutes: number = EARLIEST_FLOOR_MINUTES,
  travelTimeFn: TravelTimeFn = travelTimeMinutes
): EarlierStartSuggestion | null {
  const baseTime = parseTime(start.time);
  const baseTight = findTightMustSeeStops(stops, baseResult);

  if (baseResult.infeasible.length === 0 && baseTight.length === 0) return null;

  for (const offset of CANDIDATE_OFFSETS_MINUTES) {
    const candidateMinutes = Math.max(floorMinutes, baseTime - offset);
    if (candidateMinutes >= baseTime) continue; // already at the floor, no earlier option left to try

    const candidateResult = computeSequence(stops, { ...start, time: formatTime(candidateMinutes) }, travelTimeFn);

    const resolvedPoiIds = baseResult.infeasible.filter((id) => !candidateResult.infeasible.includes(id));
    const candidateTight = findTightMustSeeStops(stops, candidateResult);
    const tightPoiIds = baseTight.filter((id) => !candidateTight.includes(id));

    if (resolvedPoiIds.length > 0 || tightPoiIds.length > 0) {
      return { suggestedTime: formatTime(candidateMinutes), resolvedPoiIds, tightPoiIds };
    }
  }

  return null;
}
