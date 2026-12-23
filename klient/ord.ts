/** Fremgangen på kategorierne. */
import { createStore } from './gentagelse.ts';
import { browserStorage } from './lager.ts';

export function initCategories(): void {
    const store = createStore(browserStorage());
    for (const li of document.querySelectorAll<HTMLElement>('.shelves > li[data-ids]')) {
        const box = li.querySelector<HTMLElement>('.learned');
        const bar = box?.querySelector('progress');
        const text = box?.querySelector('p');
        const p = store.progress((li.dataset['ids'] ?? '').split(' '));
        if (!box || !bar || !text || p.seen === 0) continue;
        bar.max = p.total;
        bar.value = p.learned;
        text.textContent = (text.dataset['text'] ?? '').replace('{learned}', String(p.learned)).replace('{total}', String(p.total));
        box.hidden = false;
    }
}
