/** Kortenes regler uden DOM: filtre, "forklaring først", swipe, kort, der kommer igen, og dagens ord. */

/** Et ord i `/terms-data/<sprog>.js`, som `generator/kerne/oevelser.blood` skriver. */
export interface Term {
    id: string; category: string; level: number;
    url: string; term: string; definition: string; example: string;
    /** Ordet, som det står i `example`. Tom, når sætningen bruger en anden form. */
    mark: string;
}
declare global { interface Window { terms?: Term[] } }

/** Et valg fra adressen. Alt ukendt, også navne som `constructor`, giver det første valg: alle kort. */
export function known(wanted: string | null, choices: readonly string[]): string {
    return choices.find((c) => c === wanted) ?? choices[0] ?? '';
}

/** `category` og `level` er `all` eller en værdi fra ordene. */
export function filterTerms<T extends { category: string; level: number }>(terms: readonly T[], category: string, level: string): T[] {
    return terms.filter((t) => (category === 'all' || t.category === category) && (level === 'all' || t.level === Number(level)));
}

/** "Forklaring først" må ikke røbe svaret: ordet bliver til […], også med en kort endelse. */
export function maskTerm(definition: string, term: string): string {
    const word = term.replace(/[!?.]+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return definition.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${word}\\p{L}{0,3}(?![\\p{L}\\p{N}])`, 'giu'), '$1[…]');
}

/** Et swipe er mest vandret og så langt, at det hverken er et tryk eller en rulning. */
export function swipeDirection(dx: number, dy: number): 'left' | 'right' | null {
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
    return dx > 0 ? 'right' : 'left';
}

/** Kortene efter et svar. Et, man ikke kunne, kommer igen tre kort senere, højst to gange. `returned` tæller gangene. */
export function afterAnswer(session: readonly string[], returned: Map<string, number>, knew: boolean): string[] {
    const [id, ...rest] = session;
    if (id === undefined || knew) return rest;
    const times = returned.get(id) ?? 0;
    if (times >= 2) return rest;
    returned.set(id, times + 1);
    rest.splice(Math.min(3, rest.length), 0, id);
    return rest;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/**
 * Dagens ord som en plads blandt `count` ord. Alle får det samme ord på den samme dato, og hvert ord kommer én gang, før et
 * kommer igen, fordi springet mellem to dage ikke har en fælles divisor med antallet. `date` er `ÅÅÅÅ-MM-DD`.
 */
export function dailyTermIndex(date: string, count: number): number {
    // Med 0 ord ville løkken aldrig stoppe: alle tal går op i 0.
    if (count < 1) return 0;
    const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
    let stride = 37;
    while (gcd(stride, count) !== 1) stride++;
    return (((day * stride) % count) + count) % count;
}
