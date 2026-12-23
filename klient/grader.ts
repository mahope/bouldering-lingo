/** Omregneren på siden om grader: vælg en grad, og læs, hvad den svarer til. Tabellerne på siden er data. */
import { convertGrade, type GradeTable } from './omregner.ts';
import { track } from './statistik.ts';
import { fill } from './tekst.ts';

const KINDS = ['boulder', 'route'] as const;
const template = document.getElementById('converter')?.dataset['result'];
const select = document.querySelector<HTMLSelectElement>('#gradePick');
const result = document.getElementById('gradeResult');

/** Tabellen, som den står på siden. En skala uden en grad har en streg. */
function read(table: HTMLTableElement): GradeTable {
    const texts = (row: HTMLTableRowElement): string[] => [...row.cells].map((c) => (c.textContent === '–' ? '' : c.textContent));
    return { scales: [...(table.tHead?.rows ?? [])].flatMap(texts), rows: [...(table.tBodies[0]?.rows ?? [])].map(texts) };
}

function show(): void {
    for (const row of document.querySelectorAll('.converter .match')) row.classList.remove('match');
    if (!select || !result) return;
    result.textContent = '';
    const [name, column, grade] = select.value.split(':');
    const kind = KINDS.find((k) => k === name);
    const table = document.querySelector<HTMLTableElement>(`#grades-${kind}`);
    if (!kind || !table || !grade) return;
    const data = read(table);
    const converted = convertGrade(data, Number(column), grade);
    result.textContent = fill(template, {
        grade, scale: data.scales[Number(column)] ?? '', list: converted.equivalents.map((e) => `${e.grade} (${e.scale})`).join(', '),
    });
    for (const i of converted.rows) table.tBodies[0]?.rows[i]?.classList.add('match');
    track('Grade', { category: kind, lang: document.documentElement.lang });
}
select?.addEventListener('change', show);
