/** Quizzens regler uden DOM. */
import { shuffle, type Store } from './gentagelse.ts';
import { filterTerms } from './oevelse.ts';

export const QUESTIONS = 10;
interface Basic { id: string; category: string; level: number }
export interface Question<T> { term: T; options: T[] }

/** Ordene til en quiz: forfaldne og nye først og så resten i tilfældig rækkefølge. */
export function pickQuiz<T extends Basic>(terms: readonly T[], store: Store, category: string): T[] {
    const pool = filterTerms(terms, category, 'all');
    const { due, fresh } = store.queue(pool.map((t) => t.id));
    const first = [...due, ...fresh];
    const rest = shuffle(pool.map((t) => t.id).filter((id) => !first.includes(id)));
    const chosen = [...shuffle(first.slice(0, QUESTIONS)), ...rest].slice(0, QUESTIONS);
    return chosen.flatMap((id) => pool.find((t) => t.id === id) ?? []);
}

/** Tre forkerte svar, helst fra samme kategori, så de er til at tage fejl af. */
export function askAbout<T extends Basic>(term: T, terms: readonly T[]): Question<T> {
    const others = shuffle(terms.filter((t) => t.id !== term.id));
    const near = others.filter((t) => t.category === term.category);
    const far = others.filter((t) => t.category !== term.category);
    return { term, options: shuffle([term, ...[...near, ...far].slice(0, 3)]) };
}

export type ScoreBand = '0-49' | '50-79' | '80-99' | '100';
/** Resultatet i fire trin. Statistikken får aldrig det præcise tal. */
export function scoreBand(score: number, total: number): ScoreBand {
    const pct = Math.round((score / total) * 100);
    return pct === 100 ? '100' : pct >= 80 ? '80-99' : pct >= 50 ? '50-79' : '0-49';
}
