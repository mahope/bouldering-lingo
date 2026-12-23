/** Knapperne, der vælger en slags på en liste: kategorier på ordlisten og bouldering, reb eller begge på hallerne. */
import { press } from './dom.ts';

export interface Choice {
    /** `all` eller den valgte knaps `data-category`. */
    readonly category: string;
    /** Vælger en knap. Findes den ikke, sker der ikke noget, og svaret er `false`. */
    choose(category: string): boolean;
    /** Skriver på hver knap, hvor mange den giver. `items` er det, knapperne hver især gælder for. */
    count(items: readonly (readonly string[])[]): void;
}

/** `picked` bliver kaldt, når nogen trykker på en knap. */
export function initChoice(box: Element, picked: () => void): Choice {
    const lang = document.documentElement.lang;
    const buttons = [...box.querySelectorAll<HTMLButtonElement>('button[data-category]')];
    const untyped = box.querySelector<HTMLElement>('.untyped');
    let category = 'all';
    const choose = (next: string): boolean => {
        if (!buttons.some((b) => b.dataset['category'] === next)) return false;
        category = next;
        press(buttons, (b) => b.dataset['category'] === next);
        return true;
    };
    for (const b of buttons) b.addEventListener('click', () => { if (choose(b.dataset['category'] ?? 'all')) picked(); });
    return {
        get category() { return category; },
        choose,
        count(items) {
            const of = (c: string): number => items.filter((i) => c === 'all' || i.includes(c)).length;
            for (const b of buttons) {
                const n = b.querySelector('span');
                if (n) n.textContent = of(b.dataset['category'] ?? 'all').toLocaleString(lang);
            }
            if (!untyped) return;
            // Uden en oplyst type kan en hal ikke være med under en type. Så siger siden, at den mangler, og hvor den er.
            const missing = category === 'all' || category === 'unknown' ? 0 : of('unknown');
            untyped.hidden = missing === 0;
            untyped.textContent = missing ? ((missing === 1 ? untyped.dataset['one'] : untyped.dataset['many']) ?? '').replace('{n}', missing.toLocaleString(lang)) : '';
        },
    };
}
