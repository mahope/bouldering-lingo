/**
 * Regnestykket bag ape index. Ingen DOM og intet net. Længder er i centimeter og bliver aldrig rundet her, så man kan skifte
 * enhed frem og tilbage, uden at tallet flytter sig.
 */
export type Unit = 'cm' | 'in';
export type Fault = 'empty' | 'number' | 'range' | 'apart';
export type Length = { cm: number; error?: never } | { cm?: never; error: Fault };
export interface ApeIndex {
    /** Med én decimal i den valgte enhed. */
    difference: number;
    /** Med to decimaler. */
    ratio: number;
    /** Følger den forskel, man ser, så "0 cm" aldrig bliver kaldt længere eller kortere. */
    sign: 1 | 0 | -1;
}

const CM_PER_INCH = 2.54;
const INCHES_PER_FOOT = 12;
/** Hvad en klatrer kan tænkes at skrive, i centimeter. */
export const MIN_CM = 80;
export const MAX_CM = 250;
/** Så langt må de to mål højst være fra hinanden. Uden for det er et af dem en slåfejl. */
const MIN_RATIO = 0.8;
const MAX_RATIO = 1.25;

/** Halve rundes væk fra nul på det decimaltal, man ville læse: 1,005 er 1,01 og ikke 1. */
export function round(value: number, decimals: number): number {
    const scaled = Number(`${Math.abs(value).toFixed(9)}e${decimals}`);
    return Math.sign(value) * Number(`${Math.round(scaled)}e-${decimals}`) || 0;
}

/** "180", "180.5" og "180,5" er tal. Alt andet, også "1.800,5" og "180cm", er `NaN`, og et tomt felt er `null`. */
export function parseNumber(text: string): number | null {
    const s = text.trim();
    if (!s) return null;
    return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
}

export const cmToInches = (cm: number): number => cm / CM_PER_INCH;
export const inchesToCm = (inches: number): number => inches * CM_PER_INCH;

/** Hele fod og tommer med én decimal: 182,8 cm er 6 fod 0 og aldrig 5 fod 12. */
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
    const total = round(cmToInches(cm), 1);
    const feet = Math.floor(total / INCHES_PER_FOOT);
    return { feet, inches: round(total - feet * INCHES_PER_FOOT, 1) };
}

function check(cm: number | null): Length {
    if (cm === null) return { error: 'empty' };
    if (Number.isNaN(cm)) return { error: 'number' };
    // Lidt luft, så selve grænserne også går igennem, når de er regnet om fra tommer.
    return cm < MIN_CM - 1e-9 || cm > MAX_CM + 1e-9 ? { error: 'range' } : { cm };
}
export const readCm = (text: string): Length => check(parseNumber(text));

/** Man kan udelade tommer (6 fod), og man kan skrive det hele i tommer (72). */
export function readFeetInches(feetText: string, inchesText: string): Length {
    const feet = parseNumber(feetText);
    const inches = parseNumber(inchesText);
    if (feet === null && inches === null) return { error: 'empty' };
    if (feet !== null && !Number.isInteger(feet)) return { error: 'number' };
    if (inches !== null && Number.isNaN(inches)) return { error: 'number' };
    if (feet && inches !== null && inches >= INCHES_PER_FOOT) return { error: 'range' };
    return check(inchesToCm((feet ?? 0) * INCHES_PER_FOOT + (inches ?? 0)));
}

/** `null`, når de to mål er så langt fra hinanden, at et af dem må være en slåfejl. */
export function calculate(height: number, span: number, unit: Unit): ApeIndex | null {
    const ratio = span / height;
    if (!(ratio >= MIN_RATIO && ratio <= MAX_RATIO)) return null;
    const difference = round(unit === 'in' ? cmToInches(span - height) : span - height, 1);
    return { difference, ratio: round(ratio, 2), sign: difference > 0 ? 1 : difference < 0 ? -1 : 0 };
}

/** Et delt resultat står efter `#` i adressen, som en browser aldrig sender til en server: `#h=180&s=185&u=cm`. */
export function toFragment(height: number, span: number, unit: Unit): string {
    return `#h=${round(height, 4)}&s=${round(span, 4)}&u=${unit}`;
}
export function fromFragment(hash: string): { height: number; span: number; unit: Unit } | null {
    const m = /^#h=(\d+(?:\.\d+)?)&s=(\d+(?:\.\d+)?)&u=(cm|in)$/.exec(hash);
    if (!m) return null;
    const height = check(Number(m[1])).cm;
    const span = check(Number(m[2])).cm;
    const unit: Unit = m[3] === 'in' ? 'in' : 'cm';
    return height === undefined || span === undefined || !calculate(height, span, unit) ? null : { height, span, unit };
}
