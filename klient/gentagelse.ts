/**
 * Spaced repetition med fem kasser (Leitner). Et nyt ord begynder i kasse 1. Kan man et ord, der er forfaldent, rykker det
 * én kasse op, og ellers går det tilbage til kasse 1. Et svar før tid rykker ikke ordet op, så et lært ord har man altid
 * kunnet på flere forskellige dage. Kortene, quizzen og kategorierne deler kasserne.
 */
import { record, type Saver } from './lager.ts';

export const PROGRESS_KEY = 'bouldering-lingo-progress-v1';
/** Dage, til et ord er forfaldent igen. Pladsen er kassens nummer. */
export const INTERVALS: readonly number[] = [0, 0, 1, 3, 7, 14];
const MAX_BOX = 5;
export const LEARNED_BOX = 4;

/** Sådan ligger et ord i lageret. `due` er en dag fra `dayNumber`. */
export interface Card { box: number; due: number; seen?: number }
/** Formatet er det samme som på det gamle site. Felter og ord, vi ikke kender, bliver stående. */
interface State { v: number; cards: Record<string, Card> }
export interface Progress { total: number; seen: number; learned: number; pct: number }
export interface Queue { due: string[]; fresh: string[]; items: string[] }
export type Store = ReturnType<typeof createStore>;

/** Dagen på den besøgendes eget ur, talt fra 1970. */
export function dayNumber(date: Date): number {
    return Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
}

/** En ny liste i tilfældig rækkefølge. */
export function shuffle<T>(list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const empty = (): State => ({ v: 1, cards: {} });
const parse = (raw: unknown): State | null => (isObject(raw) && isObject(raw['cards']) ? raw as unknown as State : null);
/** Et ord, som ikke er til at læse, tæller som et nyt. */
function cardIn(state: State, id: string): Card | null {
    const c: unknown = state.cards[id];
    return isObject(c) && Number.isFinite(c['box']) && Number.isFinite(c['due']) ? c as unknown as Card : null;
}

export function createStore(storage: Saver | null, now: () => Date = () => new Date()) {
    const saved = record(storage, PROGRESS_KEY, parse, empty);
    const today = (): number => dayNumber(now());
    return {
        get: (id: string): Card | null => cardIn(saved.load(), id),
        /** Gemmer svaret og giver ordets nye kasse. */
        answer(id: string, knew: boolean): number {
            const state = saved.load();
            const before = cardIn(state, id);
            const due = !before || before.due <= today();
            const from = before?.box ?? 1;
            const box = !knew ? 1 : due ? Math.min(MAX_BOX, from + 1) : from;
            state.cards[id] = { ...before, box, due: today() + (INTERVALS[box] ?? 0), seen: (before?.seen ?? 0) + 1 };
            saved.save(state);
            return box;
        },
        /** Det, der skal øves: forfaldne ord med den laveste kasse forrest og så højst `maxNew` nye i tilfældig rækkefølge. */
        queue(ids: readonly string[], maxNew = Infinity): Queue {
            const state = saved.load();
            const due: (Card & { id: string })[] = [];
            const fresh: string[] = [];
            for (const id of ids) {
                const c = cardIn(state, id);
                if (!c) fresh.push(id);
                else if (c.due <= today()) due.push({ ...c, id });
            }
            const first = due.sort((a, b) => a.box - b.box || a.due - b.due).map((c) => c.id);
            const mixed = shuffle(fresh);
            return { due: first, fresh: mixed, items: [...first, ...mixed.slice(0, maxNew)] };
        },
        progress(ids: readonly string[]): Progress {
            const state = saved.load();
            const seen = ids.map((id) => cardIn(state, id)).filter((c) => c !== null);
            const learned = seen.filter((c) => c.box >= LEARNED_BOX).length;
            return { total: ids.length, seen: seen.length, learned, pct: ids.length ? Math.round((learned / ids.length) * 100) : 0 };
        },
        reset: (): void => saved.save(empty()),
    };
}
