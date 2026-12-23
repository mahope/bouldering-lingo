/**
 * Beregneren på siden om ape index. Intet bliver gemt eller sendt: tallene bliver i felterne, og et delt link har dem efter
 * `#`, som browseren aldrig sender til en server.
 */
import { calculate, cmToFeetInches, fromFragment, readCm, readFeetInches, toFragment, type Fault, type Length, type Unit } from './armspaend.ts';
import { track } from './statistik.ts';
import { fill } from './tekst.ts';

type Words = Record<'result' | 'unitCm' | 'inchesShort' | 'longer' | 'equal' | 'shorter' | 'errorEmpty' | 'errorNumber' | 'errorRangeCm'
    | 'errorRangeIn' | 'errorApart' | 'share' | 'copyLink' | 'shareText' | 'copied' | 'copyFailed', string>;

const lang = document.documentElement.lang;
const get = <T extends HTMLElement = HTMLElement>(id: string): T => {
    const node = document.getElementById(id);
    if (!node) throw new Error(`#${id} mangler`);
    return node as T;
};
const form = get<HTMLFormElement>('apeForm');
const words = JSON.parse(get('page-data').textContent) as Words;
const value = get('apeValue');
const meaning = get('apeMeaning');
const share = get('apeShare');
const shareButton = get<HTMLButtonElement>('apeShareButton');
const shareLink = get<HTMLInputElement>('apeShareLink');
const shareStatus = get('apeShareStatus');
const unitButtons = [...form.querySelectorAll<HTMLButtonElement>('button[data-unit]')];

let unit: Unit = 'cm';
/** Teksten på det resultat, der står på siden. */
let current: string | null = null;

const number = (n: number, decimals: number): string => new Intl.NumberFormat(lang, { useGrouping: false, maximumFractionDigits: decimals }).format(n);

/** Et af de to mål med sine felter. */
class Field {
    /** Det præcise mål, så det ikke flytter sig, når man skifter enhed. */
    cm: number | null = null;
    /** Der er skrevet i felterne, siden `cm` blev regnet ud. */
    edited = true;
    fault: Fault | null = null;
    readonly cmInput: HTMLInputElement;
    readonly feetInput: HTMLInputElement;
    readonly inchesInput: HTMLInputElement;
    readonly error: HTMLElement;

    constructor(name: string) {
        this.cmInput = get(`${name}Cm`);
        this.feetInput = get(`${name}Ft`);
        this.inchesInput = get(`${name}In`);
        this.error = get(`${name}Error`);
    }
    get inputs(): HTMLInputElement[] { return [this.cmInput, this.feetInput, this.inchesInput]; }
    get first(): HTMLInputElement { return unit === 'cm' ? this.cmInput : this.feetInput; }

    read(): Length {
        if (!this.edited && this.cm !== null) return { cm: this.cm };
        return unit === 'cm' ? readCm(this.cmInput.value) : readFeetInches(this.feetInput.value, this.inchesInput.value);
    }
    write(cm: number | null): void {
        this.cm = cm;
        this.edited = cm === null;
        const parts = cm === null ? null : cmToFeetInches(cm);
        this.cmInput.value = cm === null ? '' : number(cm, 2);
        this.feetInput.value = parts ? number(parts.feet, 0) : '';
        this.inchesInput.value = parts ? number(parts.inches, 1) : '';
    }
    setFault(fault: Fault | null): void {
        this.fault = fault;
        const texts: Record<Fault, string> = {
            empty: words.errorEmpty, number: words.errorNumber, range: unit === 'cm' ? words.errorRangeCm : words.errorRangeIn, apart: words.errorApart,
        };
        this.error.textContent = fault ? texts[fault] : '';
        this.error.hidden = !fault;
        for (const input of this.inputs) {
            if (fault) input.setAttribute('aria-invalid', 'true');
            else input.removeAttribute('aria-invalid');
        }
    }
}
const height = new Field('height');
const span = new Field('span');
const fields = [height, span];

function clearResult(): void {
    current = null;
    value.textContent = '';
    meaning.textContent = '';
    shareStatus.textContent = '';
    shareLink.hidden = true;
    share.hidden = true;
}

function showUnit(next: Unit): void {
    unit = next;
    for (const b of unitButtons) b.setAttribute('aria-pressed', String(b.dataset['unit'] === unit));
    for (const el of form.querySelectorAll<HTMLElement>('[data-unit-fields]')) el.hidden = el.dataset['unitFields'] !== unit;
}

/** Viser resultatet eller fejlene. Svaret er det første felt, der skal rettes. */
function show(): Field | null {
    clearResult();
    let wrong: Field | null = null;
    for (const field of fields) {
        const length = field.read();
        field.setFault(length.error ?? null);
        if (length.cm === undefined) wrong ??= field;
        else {
            field.cm = length.cm;
            field.edited = false;
        }
    }
    if (wrong || height.cm === null || span.cm === null) return wrong;
    const result = calculate(height.cm, span.cm, unit);
    if (!result) {
        span.setFault('apart');
        return span;
    }
    // Det rigtige minustegn, som en skærmlæser siger "minus" til.
    const sign = result.sign > 0 ? '+' : result.sign < 0 ? '−' : '';
    current = fill(words.result, {
        difference: `${sign}${number(Math.abs(result.difference), 1)}\u00a0${unit === 'cm' ? words.unitCm : words.inchesShort}`,
        ratio: new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(result.ratio),
    });
    value.textContent = current;
    meaning.textContent = result.sign > 0 ? words.longer : result.sign < 0 ? words.shorter : words.equal;
    share.hidden = false;
    return null;
}

for (const button of unitButtons) {
    button.addEventListener('click', () => {
        const next: Unit = button.dataset['unit'] === 'in' ? 'in' : 'cm';
        if (next === unit) return;
        const had = current !== null;
        const lengths = fields.map((f) => f.read());
        showUnit(next);
        fields.forEach((field, i) => {
            const error = lengths[i]?.error;
            field.write(lengths[i]?.cm ?? null);
            // Et tal, der ikke kan regnes om, efterlader et tomt felt, så fejlen bliver stående med den nye enhed.
            field.setFault((error === 'empty' ? field.fault : error) ?? null);
        });
        if (had) show();
    });
}
for (const field of fields) {
    for (const input of field.inputs) {
        input.addEventListener('input', () => {
            field.edited = true;
            field.setFault(null);
            if (current !== null) clearResult();
        });
    }
}
form.addEventListener('submit', (e) => {
    e.preventDefault();
    const wrong = show();
    if (wrong) wrong.first.focus();
    // Kun enheden. Aldrig tallene, resultatet, eller om det er over eller under nul.
    else track('ApeIndex', { action: 'calculate', unit, lang });
});

// Deling: telefonens egen menu, ellers en kopi af linket, og ellers selve linket i et felt.
const canShare = typeof navigator.share === 'function';
shareButton.textContent = canShare ? words.share : words.copyLink;

async function copyLink(url: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(url);
        shareStatus.textContent = words.copied;
    } catch {
        shareLink.value = url;
        shareLink.hidden = false;
        shareLink.focus();
        shareLink.select();
        shareStatus.textContent = words.copyFailed;
    }
}
shareButton.addEventListener('click', async () => {
    if (current === null || height.cm === null || span.cm === null) return;
    const url = location.origin + location.pathname + toFragment(height.cm, span.cm, unit);
    shareStatus.textContent = '';
    track('ApeIndex', { action: 'share', unit, lang });
    if (!canShare) return copyLink(url);
    try { await navigator.share({ title: document.title, text: fill(words.shareText, { result: current }), url }); } catch (error) {
        // AbortError er, at man selv lukkede menuen.
        if (!(error instanceof Error && error.name === 'AbortError')) await copyLink(url);
    }
});

/** Et delt link viser resultatet med det samme. */
function openShared(): boolean {
    const shared = fromFragment(location.hash);
    if (!shared) return false;
    showUnit(shared.unit);
    height.write(shared.height);
    span.write(shared.span);
    show();
    return true;
}
window.addEventListener('hashchange', openShared);
// Går man tilbage til siden, har browseren måske gemt tallene i felterne. De bliver læst, når man beregner.
if (!openShared()) showUnit(/^en-US$/i.test(navigator.language) ? 'in' : 'cm');
