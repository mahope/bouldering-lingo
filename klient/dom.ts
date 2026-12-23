/** Små hjælpere til de sider, der tegner noget selv. */

/** Elementet med dette id. Siden og koden bliver bygget sammen, så mangler det, er bygget forkert. */
export function get<T extends HTMLElement = HTMLElement>(id: string): T {
    const node = document.getElementById(id);
    if (!node) throw new Error(`#${id} mangler`);
    return node as T;
}

/** De tekster, siden har lagt til koden. */
export const pageWords = <K extends string>(): Record<K, string> => JSON.parse(get('page-data').textContent) as Record<K, string>;

/** Skriver sætningen med ordet i `<mark>`. Tomt `mark` giver sætningen, som den er. */
export function say(into: HTMLElement, sentence: string, mark: string): void {
    const at = mark ? sentence.indexOf(mark) : -1;
    into.textContent = at < 0 ? sentence : sentence.slice(0, at);
    if (at < 0) return;
    const word = document.createElement('mark');
    word.textContent = mark;
    into.append(word, sentence.slice(at + mark.length));
}

/** Trinnene over et kort: de klarede, det, man er i gang med, og resten. */
export function steps(list: HTMLElement, done: number, total: number): void {
    // "Kort 4 af 10" står ved siden af som tekst.
    list.setAttribute('aria-hidden', 'true');
    list.replaceChildren(...Array.from({ length: total }, (_, i) => {
        const li = document.createElement('li');
        if (i <= done) li.className = i < done ? 'past' : 'now';
        return li;
    }));
}

/** Markerer den valgte af en gruppe knapper. */
export function press(buttons: Iterable<HTMLElement>, isChosen: (b: HTMLElement) => boolean): void {
    for (const b of buttons) b.setAttribute('aria-pressed', String(isChosen(b)));
}

/** Ruller op til det, der lige er skiftet ud, hvis det begynder over skærmens kant. Ellers bliver siden stående. */
export function reveal(node: HTMLElement): void {
    if (node.getBoundingClientRect().top < 0) node.scrollIntoView();
}
