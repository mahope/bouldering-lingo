/** Sætter værdier ind for `{navn}` i en tekst fra siden. Et navn uden værdi bliver stående. */
export function fill(text: string | undefined, values: Record<string, string>): string {
    return (text ?? '').replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
}
