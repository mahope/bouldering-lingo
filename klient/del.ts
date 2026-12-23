/** Knapperne på et ords side og på ordlisten til print: del sætningen, og print. */
import { initShare } from './deling.ts';
import { track } from './statistik.ts';

/** Knappen under sætningen fra hallen. Linket er sidens faste adresse, uden det, man selv er kommet med. */
function initSentence(): void {
    const button = document.getElementById('share');
    const status = document.getElementById('shareStatus');
    const link = document.getElementById('shareLink') as HTMLInputElement | null;
    const url = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
    if (!button || !status || !link || !url) return;
    const { copy = '', copied = '', failed = '', text = '' } = button.dataset;
    initShare({ button, status, link }, { share: button.textContent, copyLink: copy, copied, copyFailed: failed },
        () => ({ title: document.title, text, url }),
        // Aldrig hvilket ord det var.
        (way) => track('Share', { action: way, lang: document.documentElement.lang }));
}

initSentence();
document.getElementById('print')?.addEventListener('click', () => window.print());
