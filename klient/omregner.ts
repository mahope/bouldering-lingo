/** Omregning af grader ud fra tabellerne på siden. */
export interface GradeTable { scales: readonly string[]; rows: readonly (readonly string[])[] }
export interface Converted {
    /** Rækkerne i tabellen, hvor graden står. */
    rows: number[];
    /** Graden på hver af de andre skalaer, fra let til svær: "6A–6A+". En skala uden en grad til rækken er ikke med. */
    equivalents: { scale: string; grade: string }[];
}

/** Graden `value` i kolonnen `column` på de andre skalaer. En grad kan stå i flere rækker. */
export function convertGrade(table: GradeTable, column: number, value: string): Converted {
    const rows = table.rows.flatMap((r, i) => (r[column] === value ? [i] : []));
    const equivalents = table.scales.flatMap((scale, j) => {
        if (j === column) return [];
        const grades = [...new Set(rows.map((i) => table.rows[i]?.[j] ?? '').filter(Boolean))];
        const [first, last] = [grades[0], grades[grades.length - 1]];
        return first === undefined ? [] : [{ scale, grade: first === last ? first : `${first}–${last}` }];
    });
    return { rows, equivalents };
}
