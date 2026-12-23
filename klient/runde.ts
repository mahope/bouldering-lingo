/**
 * Dagens runde og streaken. En dag er datoen på den besøgendes eget ur, så en runde hører til den dag, man ser på uret, også
 * når der stilles om til sommertid.
 */
import { dayNumber, shuffle, type Store } from './gentagelse.ts';
import { record, type Saver } from './lager.ts';

export const DAILY_KEY = 'bouldering-lingo-daily-v1';
export const ROUND_SIZE = 10;

/** `answers` har 1 for et ord, man kunne, og 0 for et, man ikke kunne. */
interface Round { day: number; ids: string[]; answers: number[] }
/** Formatet er det samme som på det gamle site. */
interface State { v: number; streak: number; best: number; lastDay: number | null; round: Round | null }
export interface Status { state: 'new' | 'started' | 'done'; total: number; answered: number; knew: number; streak: number; best: number }
/** `stale`: runden er ændret i en anden fane, og svaret er ikke gemt. */
export type Answered = { state: 'stale' } | { state: 'next' | 'done'; knew: number; total: number };

const empty = (): State => ({ v: 1, streak: 0, best: 0, lastDay: null, round: null });
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
function parse(raw: unknown): State | null {
    const s = raw as State | null;
    if (!s || !isCount(s.streak) || !isCount(s.best) || !(s.lastDay === null || isCount(s.lastDay))) return null;
    const r = s.round;
    const ok = r === null || (r && isCount(r.day) && Array.isArray(r.ids) && r.ids.length > 0 && Array.isArray(r.answers) && r.answers.length <= r.ids.length);
    return ok ? s : null;
}
const knewIn = (round: Round | null): number => round?.answers.filter(Boolean).length ?? 0;

export function createDaily(storage: Saver | null, now: () => Date = () => new Date()) {
    const saved = record(storage, DAILY_KEY, parse, empty);
    const today = (): number => dayNumber(now());
    /**
     * Rejser man mod vest, kan i dag være dagen før en runde, der er taget, og den gælder så for i dag. Er dagen længere fremme,
     * har uret været forkert, og runden må ikke låse de næste.
     */
    const isCurrent = (day: number): boolean => day - today() === 0 || day - today() === 1;

    /** Tæller en færdig runde med i streaken, men kun én gang pr. dag. */
    function finish(state: State, day: number): void {
        const last = state.lastDay;
        if (last !== null && last >= day && last - day <= 1) return;
        state.streak = last === day - 1 ? state.streak + 1 : 1;
        state.best = Math.max(state.best, state.streak);
        state.lastDay = day;
    }
    return {
        status(): Status {
            const { round: any, lastDay, streak, best } = saved.load();
            const round = any && isCurrent(any.day) ? any : null;
            const answered = round?.answers.length ?? 0;
            const total = round?.ids.length ?? ROUND_SIZE;
            // Streaken lever, hvis den sidste runde var i dag eller i går.
            const alive = lastDay !== null && (isCurrent(lastDay) || lastDay === today() - 1);
            return { state: !round ? 'new' : answered < total ? 'started' : 'done', total, answered, knew: knewIn(round), streak: alive ? streak : 0, best };
        },
        /** Dagens runde. `pick` vælger ordene til en ny. En gemt runde med et ord, der ikke findes mere, bliver skiftet ud. */
        start(pick: (size: number) => string[], isKnown: (id: string) => boolean = () => true): Round {
            const state = saved.load();
            if (state.round && isCurrent(state.round.day) && state.round.ids.every(isKnown)) return state.round;
            const round = { day: today(), ids: pick(ROUND_SIZE), answers: [] };
            saved.save({ ...state, round });
            return round;
        },
        /** Gemmer svaret på det næste kort. En runde, der bliver færdig efter midnat, tæller for den dag, den blev begyndt. */
        answer(id: string, knew: boolean): Answered {
            const state = saved.load();
            const { round } = state;
            if (!round || round.answers.length >= round.ids.length || round.ids[round.answers.length] !== id) return { state: 'stale' };
            round.answers.push(knew ? 1 : 0);
            const done = round.answers.length === round.ids.length;
            if (done) finish(state, round.day);
            saved.save(state);
            return { state: done ? 'done' : 'next', knew: knewIn(round), total: round.ids.length };
        },
        reset: (): void => saved.save(empty()),
    };
}

/** Ordene til en runde: forfaldne først, så nye fra let til svær og til sidst alt andet, så runden altid er fuld. */
export function pickRound(terms: readonly { id: string; level: number }[], store: Store, size: number): string[] {
    const level = new Map(terms.map((t) => [t.id, t.level]));
    const ids = terms.map((t) => t.id);
    const { due, fresh } = store.queue(ids);
    // Sorteringen er stabil, så ord på samme niveau bliver ved med at være blandet.
    const chosen = [...due, ...fresh.sort((a, b) => (level.get(a) ?? 0) - (level.get(b) ?? 0))];
    const rest = shuffle(ids.filter((id) => !chosen.includes(id)));
    return shuffle([...chosen, ...rest].slice(0, size));
}
