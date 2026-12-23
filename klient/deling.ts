/** Deling: telefonens egen menu, ellers en kopi af linket, og ellers selve linket i et felt. */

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
