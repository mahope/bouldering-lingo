/** Fremgangen på kategorierne. */
import { PROGRESS_KEY, read } from './lager.ts';

/** Fra kasse 4 har man kunnet ordet på flere forskellige dage, og så er det lært. */
const LEARNED_BOX = 4;

export interface Progress { seen: number; learned: number; total: number }

/** Læser den gemte fremgang for ordene i `ids`. Er det gemte ikke til at læse, er der ingen fremgang. */
export function progress(saved: string | null, ids: readonly string[]): Progress {
    let cards: Record<string, { box?: number } | undefined> = {};
    try { cards = (JSON.parse(saved ?? 'null') as { cards?: typeof cards } | null)?.cards ?? {}; } catch { /* ingen fremgang */ }
    const seen = ids.map((id) => cards[id]).filter((c) => c !== undefined);
    return { seen: seen.length, learned: seen.filter((c) => (c.box ?? 0) >= LEARNED_BOX).length, total: ids.length };
}

export function initCategories(): void {
    const saved = read(PROGRESS_KEY);
    if (!saved) return;
    for (const li of document.querySelectorAll<HTMLElement>('.shelves > li[data-ids]')) {
        const box = li.querySelector<HTMLElement>('.learned');
        const bar = box?.querySelector('progress');
        const text = box?.querySelector('p');
        const p = progress(saved, (li.dataset['ids'] ?? '').split(' '));
        if (!box || !bar || !text || p.seen === 0) continue;
        bar.max = p.total;
        bar.value = p.learned;
        text.textContent = (text.dataset['text'] ?? '').replace('{learned}', String(p.learned)).replace('{total}', String(p.total));
        box.hidden = false;
    }
}
