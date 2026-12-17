/**
 * Lobby protocol (presence, chat, cheers, invites). Short keys keep frames small.
 * A lesson key is `bookId * 100 + lessonId`.
 */
import { MAX_SOCIAL_IMAGE_LENGTH, stripControl, type RaceRoomSummary, type SocialColor } from './quizRace';
import { maskChat } from './nameFilter';
import { COVER_PRESETS, type CoverPreset } from './coverPresets';

export const CHEER_PHRASES = ['加油！', '好棒！', '一起考試？', '等我一下'] as const;
/** 'test' (the lesson's mock test) reaches only clients that subscribe with v: 3; older ones see it as 'lesson'. */
export const ACTIVITIES = ['lesson', 'cards', 'quiz', 'grammar', 'reading', 'writing', 'race', 'test'] as const;
export type Activity = typeof ACTIVITIES[number];
export const CHAT_MAX = 300;
/** The one class chat. Lesson channels (a lesson key) still work for apps from before November 2026. */
export const GLOBAL_CHAT = 0;
/** Unread counts stop here; the app shows 9+ long before. */
export const UNREAD_CAP = 99;
export const CHAT_KEEP = 50;
export const CHAT_TTL_MS = 24 * 3_600_000;
/**
 * The privacy update (2026-11-21, Taiwan time; first set for 2026-12-01, moved up by the owner): from then on the class chat keeps its newest 1,000 lines for at
 * most 180 days (loaded 50 at a time), and friends, private messages and offline profiles turn on.
 */
export const SOCIAL_UPDATE_FROM = Date.parse('2026-11-21T00:00:00+08:00');
export const socialUpdateOpen = (now: number) => now >= SOCIAL_UPDATE_FROM;
export const CLASS_CHAT_KEEP = 1000;
export const CLASS_CHAT_MAX_AGE_MS = 180 * 24 * 3_600_000;
export const SOCIAL_FRAME_BYTES = 4096;
/** The Lobby has no room: the app waits minutes before asking again (each ask is a billed request). */
export const LOBBY_FULL_ERROR = 'Study together is full. Try again shortly.';
/** The Lobby lists at most this many open rooms (newest first); a full list may not include every open room. */
export const ROOM_LIST_CAP = 20;
/** The Lobby answers at most one Online snapshot request per socket in this window; earlier ones are dropped. */
export const ROSTER_GAP_MS = 3000;

/** Plain text only; cap visible characters and remove control/bidi spoofing characters. */
export function chatText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const clean = stripControl(value.replace(/[\r\n\t]+/g, ' ')).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  return Array.from(clean).slice(0, CHAT_MAX).join('');
}

/** Per account per day (UTC): chat lines (lesson, global and party chat each), cheers, party invites, @everyone. */
/** `dm`: private-message pings (a message, a friend request or answer); the database itself allows 300 messages a day. */
export const DAILY_LIMITS = { chat: 300, cheer: 200, invite: 60, everyone: 3, dm: 500 } as const;
export const DAILY_LIMIT_ERROR = 'You\u2019ve reached today\u2019s limit. Try again tomorrow.';
export const EVERYONE_LIMIT_ERROR = `@everyone works ${DAILY_LIMITS.everyone} times a day. Try again tomorrow.`;
/** Most blocked accounts (the database caps the list at the same size); 100 IDs fit in one 4 KB frame. */
export const BLOCK_MAX = 100;
export const utcDay = (now: number) => Math.floor(now / 86_400_000);

/** `d`/`n`: the UTC day and lines sent that day (absent in rows saved before the daily limit). */
export interface ChatRate { times: number[]; text: string; at: number; d?: number; n?: number }
/** Stored by account so reconnecting cannot reset the chat cooldown or the daily count. */
/** True when this account has used today's chat lines (the cooldown is the other reason a line is refused). */
export const chatDailyFull = (previous: ChatRate | null, now: number) => previous?.d === utcDay(now) && (previous.n ?? 0) >= DAILY_LIMITS.chat;
export function nextChatRate(previous: ChatRate | null, text: string, now: number): ChatRate | null {
  const times = (previous?.times ?? []).filter(time => now - time < 10_000);
  if (times.length >= 5 || (previous && (now - previous.at < 1000 || (previous.text === text && now - previous.at < 30_000)))) return null;
  const day = utcDay(now);
  const sent = previous?.d === day ? previous.n ?? 0 : 0;
  if (sent >= DAILY_LIMITS.chat) return null;
  return { times: [...times, now], text, at: now, d: day, n: sent + 1 };
}

export type PartyChatClientMessage = { type: 'chat'; text: string; mentions?: string[] } | { type: 'chat-report'; id: number };
/** A room player's own photo link, sent again before the signed link expires; no `image` removes it. */
export type RacePhotoMessage = { type: 'photo'; image?: string };
export type PartyChatServerMessage =
  | { type: 'chat-history'; code: string; messages: ChatMessage[] }
  | { type: 'chat-message'; code: string; message: ChatMessage };

export interface Person { u: string; n: string; c: SocialColor; l: number | null; a: Activity | null; i?: string }
export { COVER_PRESETS, type CoverPreset };
/**
 * What a classmate sees when visiting a profile. Asked for on demand and answered by the owner's own device;
 * the Worker only forwards it and never stores it. `ci` cover photo URL, `b` book, `s` first review (ms),
 * `w` words known, `k` characters known, `st` day streak.
 */
export interface ProfileCard { cv: CoverPreset; ci?: string; b: number; s?: number; w: number; k?: number; st: number }
const cardCount = (value: unknown, max: number): number | null => (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max ? Number(value) : null);
/** Shape and bounds only; the Worker separately checks that `ci` is the sender's own signed cover URL (socialImage with `owner`). */
export function parseProfileCard(value: unknown): ProfileCard | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  const cv = COVER_PRESETS.find(preset => preset === data.cv);
  const b = cardCount(data.b, 9);
  const w = cardCount(data.w, 100_000);
  const st = cardCount(data.st, 10_000);
  if (!cv || !b || w === null || st === null) return null;
  const k = cardCount(data.k, 100_000);
  const s = Number.isSafeInteger(data.s) && Number(data.s) > 0 ? Number(data.s) : null;
  const ci = typeof data.ci === 'string' && data.ci.length <= MAX_SOCIAL_IMAGE_LENGTH ? data.ci : null;
  return { cv, b, w, st, ...(k !== null ? { k } : {}), ...(s !== null ? { s } : {}), ...(ci ? { ci } : {}) };
}
/**
 * `r` turns the line into a room card (an open room announced in the chat). `w`: the lesson the sender was in when
 * writing (class chat only, never for people hidden from Online). `a`: an @everyone line (class chat only).
 */
export interface ChatMessage { id: number; l: number; u: string; n: string; c: SocialColor; t: string; ts: number; r?: RaceRoomSummary; i?: string; w?: number; a?: 1 }
export interface MentionNotice { key: string; channel: number; room?: string; message: ChatMessage; read: boolean }
export interface LessonCount { n: number; f: Person[] }

export type LobbyClientMessage =
  /** A fresh sign-in token, so the connection can stay open past its time limit without a new ticket and socket. */
  | { t: 'auth'; jwt: string }
  | { t: 'here'; l: number | null; a: Activity | null; show: boolean; i?: string }
  /** `online`: the social panel is open (rooms stream, one Online snapshot). `v: 2`: rooms stream only while it is. */
  | { t: 'sub'; online: boolean; chat: number | null; v?: 2 | 3 | 4 }
  /** A fresh Online snapshot (people in this lesson first, then the most recently active; capped). */
  | { t: 'roster' }
  /** `all`: @everyone (class chat only, a few times a day). */
  | { t: 'say'; l: number; text: string; mentions?: string[]; all?: true }
  | { t: 'cheer'; to: string[]; p: number }
  | { t: 'invite'; to: string[]; code: string }
  | { t: 'report'; id: number }
  | { t: 'mention-read'; key: string }
  | { t: 'mention-open'; key: string }
  /** The class chat was seen up to this message (the account's read spot only moves forward). */
  | { t: 'read'; id: number }
  /** The class chat lines before `before` (after the privacy update). */
  | { t: 'older'; before: number }
  /** I just sent `to` a private message (stored in the database): ping them to load it. */
  | { t: 'dm'; to: string }
  /** This account is being deleted: remove its lines and notices from the Lobby. */
  | { t: 'forget' }
  | { t: 'card-ask'; u: string }
  | { t: 'card'; to: string; v: ProfileCard | null }
  /** The sender's whole block list (account IDs); the Lobby hides both sides of each pair from each other. */
  | { t: 'blocks'; v: string[] };

export type LobbyServerMessage =
  | { t: 'error'; message: string }
  | { t: 'me'; u: string }
  | { t: 'counts'; v: Record<string, LessonCount>; n?: number; f?: Person[] }
  /** v: 4 only. Photo addresses of the faces in `counts`, by account; `counts` then carries none, so a count change stays small. */
  | { t: 'photos'; v: Record<string, string> }
  | { t: 'people'; l: number | null; v: Person[] }
  | { t: 'online'; v: Person[] }
  /** Class chat only: `r` this account's read spot (0 = none), `n` lines from others after it (capped), `more` older lines exist. */
  | { t: 'history'; l: number; v: ChatMessage[]; r?: number; n?: number; more?: boolean }
  | { t: 'older'; v: ChatMessage[]; more: boolean }
  /** A friend sent me a private message. */
  | { t: 'dm'; from: string }
  | { t: 'msg'; m: ChatMessage }
  | { t: 'cheer'; from: Person; p: number }
  | { t: 'invite'; from: Person; room: RaceRoomSummary }
  | { t: 'rooms'; v: RaceRoomSummary[] }
  | { t: 'mentions'; v: MentionNotice[] }
  | { t: 'mention'; v: MentionNotice }
  | { t: 'mention-read'; key: string }
  | { t: 'mention-open'; key: string; v: MentionNotice | null }
  | { t: 'card-ask'; from: string }
  | { t: 'card'; u: string; v: ProfileCard | null };

const lessonKey = (value: unknown): number | null => (Number.isInteger(value) && Number(value) >= 0 && Number(value) < 1000 ? Number(value) : null);
const ROOM_CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

/** Bounded account IDs; callers must independently validate channel eligibility. */
export function mentionIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64))].slice(0, 8);
}

/** Validates one client frame; throws on anything malformed. */
export function parseLobbyMessage(value: unknown): LobbyClientMessage {
  if (!value || typeof value !== 'object') throw new Error('Invalid message.');
  const data = value as Record<string, unknown>;
  if (data.t === 'here') {
    const a = (ACTIVITIES as readonly unknown[]).includes(data.a) ? data.a as Activity : null;
    const i = typeof data.i === 'string' && data.i.length <= MAX_SOCIAL_IMAGE_LENGTH ? data.i : undefined;
    return { t: 'here', l: lessonKey(data.l), a, show: data.show !== false, ...(i ? { i } : {}) };
  }
  if (data.t === 'sub') return { t: 'sub', online: data.online === true, chat: lessonKey(data.chat), ...(data.v === 2 || data.v === 3 || data.v === 4 ? { v: data.v } : {}) };
  if (data.t === 'auth' && typeof data.jwt === 'string' && data.jwt.length <= SOCIAL_FRAME_BYTES) return { t: 'auth', jwt: data.jwt };
  if (data.t === 'roster') return { t: 'roster' };
  if (data.t === 'say' && lessonKey(data.l) !== null && typeof data.text === 'string') {
    const text = maskChat(chatText(data.text));
    const mentions = mentionIds(data.mentions);
    if (text) return { t: 'say', l: Number(data.l), text, ...(mentions.length ? { mentions } : {}), ...(data.all === true && Number(data.l) === GLOBAL_CHAT ? { all: true as const } : {}) };
  }
  if (data.t === 'cheer' && Array.isArray(data.to) && Number.isInteger(data.p) && Number(data.p) >= 0 && Number(data.p) < CHEER_PHRASES.length) {
    const to = data.to.filter((id): id is string => typeof id === 'string' && id.length <= 64).slice(0, 8);
    if (to.length) return { t: 'cheer', to, p: Number(data.p) };
  }
  if (data.t === 'invite' && Array.isArray(data.to) && typeof data.code === 'string' && ROOM_CODE.test(data.code)) {
    const to = data.to.filter((id): id is string => typeof id === 'string' && id.length <= 64).slice(0, 8);
    if (to.length) return { t: 'invite', to, code: data.code };
  }
  if (data.t === 'mention-open' && typeof data.key === 'string' && data.key.length <= 100) return { t: 'mention-open', key: data.key };
  if (data.t === 'mention-read' && typeof data.key === 'string' && data.key.length <= 100) return { t: 'mention-read', key: data.key };
  if (data.t === 'report' && Number.isInteger(data.id) && Number(data.id) > 0) return { t: 'report', id: Number(data.id) };
  if (data.t === 'read' && Number.isSafeInteger(data.id) && Number(data.id) > 0) return { t: 'read', id: Number(data.id) };
  if (data.t === 'older' && Number.isSafeInteger(data.before) && Number(data.before) > 0) return { t: 'older', before: Number(data.before) };
  if (data.t === 'forget') return { t: 'forget' };
  const accountId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64;
  if (data.t === 'card-ask' && accountId(data.u)) return { t: 'card-ask', u: data.u };
  if (data.t === 'dm' && accountId(data.to)) return { t: 'dm', to: data.to };
  if (data.t === 'card' && accountId(data.to)) return { t: 'card', to: data.to, v: parseProfileCard(data.v) };
  if (data.t === 'blocks' && Array.isArray(data.v) && data.v.length <= BLOCK_MAX) return { t: 'blocks', v: [...new Set(data.v.filter(accountId))] };
  throw new Error('Invalid message.');
}
