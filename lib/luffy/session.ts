import { createHash } from 'crypto';
import { CAPS, LIMITS, MAX_LIMIT, START_LIMIT, UNLOCK_MIN_RELEVANT, hashSalt } from './config';
import type { CountsAs } from './guardrails';
import { del, get, pipeline, setEx, setNx } from './redis';

/**
 * Per-session state (Upstash Redis, 24 h), the question limits, and the daily caps.
 * Stored per session: counts, the {category, intent} of each counted question, the
 * off-track streak, abuse count, why it stopped, and the visitor's relevant questions
 * (only for the end-of-conversation summary). Nothing else is stored.
 */

export const INTENTS = ['hiring', 'project', 'learning', 'casual'] as const;
export type Intent = (typeof INTENTS)[number];

/** "on_topic" or a guardrail category's counts_as. */
export type Kind = 'on_topic' | CountsAs;

export type StopReason = 'limit' | 'off_track';

export type SessionState = {
  /** Counted questions so far (neutral ones don't count). */
  count: number;
  /** Current limit: START_LIMIT, or MAX_LIMIT once unlocked. */
  allowed: number;
  questions: { category: string; intent: Intent; relevant: boolean }[];
  offTrackStreak: number;
  abuse: number;
  stopped: StopReason | null;
  /** The visitor's relevant questions, for the summary only. */
  relevantQuestions: string[];
};

export const newSession = (): SessionState => ({
  count: 0,
  allowed: START_LIMIT,
  questions: [],
  offTrackStreak: 0,
  abuse: 0,
  stopped: null,
  relevantQuestions: [],
});

const key = (id: string) => `luffy:s:${id}`;
const lockKey = (id: string) => `luffy:lock:${id}`;

export async function loadSession(id: string): Promise<SessionState> {
  const raw = await get(key(id));
  if (!raw) return newSession();
  try {
    const saved = JSON.parse(raw) as Omit<Partial<SessionState>, 'stopped'> & { stopped?: string | null };
    // Sessions saved under the old 5/10/15 rules: their "flow_complete" stop is now
    // "limit", and an old limit of 5 becomes START_LIMIT.
    const stopped: StopReason | null = saved.stopped === 'flow_complete' ? 'limit' : (saved.stopped as StopReason | null) ?? null;
    const allowed = saved.allowed === MAX_LIMIT ? MAX_LIMIT : START_LIMIT;
    return { ...newSession(), ...saved, allowed, stopped };
  } catch {
    return newSession();
  }
}

export const saveSession = (id: string, state: SessionState) => setEx(key(id), JSON.stringify(state), LIMITS.sessionTtlSeconds);

/** One question at a time per session. */
export const acquireLock = (id: string) => setNx(lockKey(id), '1', LIMITS.lockSeconds);
export const releaseLock = (id: string) => del(lockKey(id));

const isRelevant = (kind: Kind) => kind === 'on_topic' || kind === 'on_topic_redirect';

/**
 * Count one question and apply the rules (pure: returns the new state). Neutral
 * questions change nothing. Streak: gibberish / off_topic +1, on_topic resets it,
 * on_topic_redirect leaves it as it is; abuse is counted separately. Early stops come
 * first, then the 10 → 15 unlock check, then the limit.
 */
export function countQuestion(
  state: SessionState,
  q: { category: string; kind: Kind; intent: Intent; text: string }
): SessionState {
  if (q.kind === 'neutral') return state;
  const relevant = isRelevant(q.kind);
  const next: SessionState = {
    ...state,
    count: state.count + 1,
    questions: [...state.questions, { category: q.category, intent: q.intent, relevant }],
    offTrackStreak:
      q.kind === 'gibberish' || q.kind === 'off_topic'
        ? state.offTrackStreak + 1
        : q.kind === 'on_topic'
          ? 0
          : state.offTrackStreak,
    abuse: state.abuse + (q.kind === 'abuse' ? 1 : 0),
    relevantQuestions: relevant ? [...state.relevantQuestions, q.text.trim().slice(0, 200)] : state.relevantQuestions,
  };

  if (next.offTrackStreak >= LIMITS.offTrackStreak || next.abuse >= LIMITS.abuseTotal) {
    return { ...next, stopped: 'off_track' };
  }
  if (next.count === START_LIMIT && next.allowed === START_LIMIT) {
    // Only on_topic counts here (on_topic_redirect is "relevant" for the summary, not for this).
    const onTopic = next.questions.slice(0, START_LIMIT).filter((x) => x.category === 'on_topic').length;
    return onTopic >= UNLOCK_MIN_RELEVANT ? { ...next, allowed: MAX_LIMIT } : { ...next, stopped: 'limit' };
  }
  if (next.count >= next.allowed) return { ...next, stopped: 'limit' };
  return next;
}

/** For the contact page: the main purpose and a short list of the relevant questions. */
export function contactFor(state: SessionState): { purpose: 'job' | 'freelance' | 'question'; summary: string } {
  // The most common intent among relevant questions (a tie → "question").
  const tally = (intent: Intent) => state.questions.filter((q) => q.relevant && q.intent === intent).length;
  const hiring = tally('hiring');
  const project = tally('project');
  const other = Math.max(tally('learning'), tally('casual'));
  const purpose = hiring > project && hiring > other ? 'job' : project > hiring && project > other ? 'freelance' : 'question';
  let summary = '';
  for (const q of state.relevantQuestions) {
    const line = `• ${q}`;
    if ((summary ? summary.length + 1 : 0) + line.length > LIMITS.summaryMaxChars) break;
    summary += (summary ? '\n' : '') + line;
  }
  return { purpose, summary };
}

// ── Daily caps (midnight Toronto) ──

function torontoClock(now: Date): { date: string; secondsToMidnight: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: CAPS.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  );
  const elapsed = Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, secondsToMidnight: 24 * 3600 - elapsed };
}

/** A salted hash of the IP: raw IPs are never stored. */
export function hashIp(ip: string): string {
  return createHash('sha256').update(`${hashSalt()}:${ip}`).digest('hex').slice(0, 32);
}

/** Count one message against both caps; true when either is over. */
export async function overDailyCap(ipHash: string, now = new Date()): Promise<boolean> {
  const { date, secondsToMidnight } = torontoClock(now);
  const expireAt = Math.floor(now.getTime() / 1000) + secondsToMidnight;
  const ipKey = `luffy:cap:ip:${ipHash}:${date}`;
  const siteKey = `luffy:cap:site:${date}`;
  const [ipCount, , siteCount] = await pipeline([
    ['INCR', ipKey],
    ['EXPIREAT', ipKey, expireAt],
    ['INCR', siteKey],
    ['EXPIREAT', siteKey, expireAt],
  ]);
  return Number(ipCount) > CAPS.perIpPerDay || Number(siteCount) > CAPS.sitePerDay;
}
