/** Deling: telefonens egen menu, ellers en kopi af linket, og ellers selve linket i et felt. */
import { track } from './statistik.ts';

export interface ShareParts { button: HTMLElement; status: HTMLElement; link: HTMLInputElement }
export interface ShareWords { share: string; copyLink: string; copied: string; copyFailed: string }
export interface Shared { title: string; text: string; url: string }

/** `what` giver det, der skal deles nu, og `null`, når der ikke er noget. `counted` får at vide, hvilken vej der blev brugt. */
export function initShare({ button, status, link }: ShareParts, words: ShareWords, what: () => Shared | null, counted: (way: 'share' | 'copy') => void): void {
    const canShare = typeof navigator.share === 'function';
    button.textContent = canShare ? words.share : words.copyLink;
    const copy = async (url: string): Promise<void> => {
        try {
            await navigator.clipboard.writeText(url);
            status.textContent = words.copied;
        } catch {
            link.value = url;
            link.hidden = false;
            link.focus();
            link.select();
            status.textContent = words.copyFailed;
        }
    };
    button.addEventListener('click', async () => {
        const shared = what();
        if (!shared) return;
        status.textContent = '';
        counted(canShare ? 'share' : 'copy');
        if (!canShare) return copy(shared.url);
        try { await navigator.share(shared); } catch (error) {
            // AbortError er, at man selv lukkede menuen.
            if (!(error instanceof Error && error.name === 'AbortError')) await copy(shared.url);
        }
    });
}

/** Knappen under sætningen fra hallen. Linket er sidens faste adresse, uden det, man selv er kommet med. */
export function initSentence(): void {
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
