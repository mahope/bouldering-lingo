/**
 * Kortene på forsiden: dagens runde, fri øvelse, dagens ord og den besøgendes fremgang. Reglerne er i `gentagelse.ts`,
 * `runde.ts` og `oevelse.ts`; her er det, der ses og trykkes på.
 */
import { get, pageWords, press, reveal, say, steps } from './dom.ts';
import { createStore, PROGRESS_KEY, shuffle } from './gentagelse.ts';
import { browserStorage } from './lager.ts';
import { afterAnswer, dailyTermIndex, filterTerms, known, maskTerm, swipeDirection, type Term } from './oevelse.ts';
import { createDaily, DAILY_KEY, pickRound } from './runde.ts';
import { track, type Events } from './statistik.ts';
import { fill } from './tekst.ts';

type Words = 'title' | 'intro' | 'underway' | 'start' | 'continue' | 'progress' | 'done' | 'score' | 'tomorrow' | 'keepGoing' | 'streakOne' | 'streakMany'
    | 'streakBest' | 'resetDone' | 'showTerm' | 'whichTerm' | 'showMeaning' | 'whatMeans' | 'termLabel' | 'meaningLabel' | 'readMore' | 'due' | 'learned' | 'confirmReset' | 'wordsFailed';
type Level = Events['Flashcard']['level'];

/** Så mange nye ord er der højst i en omgang fri øvelse. */
const MAX_NEW = 20;

const terms = window.terms ?? [];
const byId = new Map(terms.map((t) => [t.id, t]));
const words = pageWords<Words>();
const lang = document.documentElement.lang;
const store = createStore(browserStorage());
const daily = createDaily(browserStorage());

const panel = get('roundPanel');
const roundTitle = get('roundTitle');
const roundText = get('roundText');
const roundBtn = get('roundBtn');
const trainer = get('trainer');
const card = get('flashcard');
const actions = get('trainerActions');
const flipBtn = get('flipBtn');
const answerButtons = get('answerButtons');
const againBtn = get('againBtn');
const knewBtn = get('knewBtn');
const more = get<HTMLAnchorElement>('cardMore');
const done = get('trainerDone');
const stepList = get('roundTrack');
const categorySelect = get<HTMLSelectElement>('category');
const levelSelect = get<HTMLSelectElement>('level');
const meaningButton = get('meaningFirst');
const progressPanel = get('progressPanel');
const modeButtons = trainer.querySelectorAll<HTMLElement>('[data-mode]');
/** Teksten til den, der kommer første gang, står på siden. */
const welcome = [roundTitle.textContent, roundText.textContent] as const;

/** De kort, der er tilbage. Det første er på skærmen. */
let session: string[] = [];
/** Hvor langt dagens runde er. `null` i fri øvelse. */
let round: { answered: number; total: number } | null = null;
let returned = new Map<string, number>();
let meaningFirst = false;
let flipped = false;
/** "Øv alligevel": også ord, der ikke er forfaldne. */
let anyway = false;

const chosen = (): Term[] => filterTerms(terms, categorySelect.value, levelSelect.value);
const current = (): Term | undefined => byId.get(session[0] ?? '');
const focus = (node: HTMLElement): void => node.focus({ preventScroll: true });

// ---------- dagens runde ----------

/** Panelet før, midt i og efter en runde. `finished` er resultatet af den runde, der lige er spillet. */
function showPanel(finished?: { knew: number; total: number }): void {
    const now = daily.status();
    const isDone = finished !== undefined || now.state === 'done';
    // En runde, der er åbnet uden et svar, er ikke begyndt.
    const underway = now.state === 'started' && now.answered > 0;
    const { knew, total } = finished ?? now;
    if (isDone) {
        roundTitle.textContent = words.done;
        // En runde, der blev færdig efter midnat, lader dagens stå åben.
        roundText.textContent = fill(words.score, { knew: String(knew), total: String(total) }) + (now.state === 'new' ? '' : ` ${words.tomorrow}`);
    } else if (underway || now.best > 0) {
        roundTitle.textContent = words.title;
        roundText.textContent = fill(underway ? words.underway : words.intro, { answered: String(now.answered), total: String(now.total) });
    } else [roundTitle.textContent, roundText.textContent] = welcome;
    const streak = get('roundStreak');
    streak.textContent = now.streak === 1 ? words.streakOne : fill(words.streakMany, { n: String(now.streak) });
    streak.hidden = now.streak === 0;
    const best = get('roundBest');
    best.textContent = fill(words.streakBest, { n: String(now.best) });
    best.hidden = now.best < 2 || now.best <= now.streak;
    roundBtn.textContent = now.state === 'done' ? words.keepGoing : underway ? words.continue : words.start;
    // "Øv videre" er allerede fri øvelse.
    get('practiceBtn').hidden = now.state === 'done';
    session = [];
    round = null;
    trainer.hidden = true;
    panel.hidden = false;
}

function playRound(): void {
    const { ids, answers } = daily.start((size) => pickRound(terms, store, size), (id) => byId.has(id));
    session = ids.slice(answers.length);
    // Færdig, måske i en anden fane.
    if (!session.length) {
        showPanel();
        focus(roundTitle);
        return;
    }
    round = { answered: answers.length, total: ids.length };
    openTrainer('daily');
    showCard();
    focus(flipBtn);
}

// ---------- kortet ----------

function openTrainer(mode: 'daily' | 'practice'): void {
    press(modeButtons, (b) => b.dataset['mode'] === mode);
    get('practiceFilters').hidden = mode === 'daily';
    panel.hidden = true;
    trainer.hidden = false;
    reveal(trainer);
}

function practice(all = false): void {
    round = null;
    anyway = all;
    returned = new Map();
    const ids = chosen().map((t) => t.id);
    session = all ? shuffle(ids) : store.queue(ids, MAX_NEW).items;
    openTrainer('practice');
    showCard();
}

function setFlipped(open: boolean): void {
    flipped = open;
    card.classList.toggle('open', open);
    flipBtn.hidden = open;
    answerButtons.hidden = !open;
}

function showCard(): void {
    const status = get('trainerStatus');
    if (round) {
        status.textContent = fill(words.progress, { n: String(round.answered + 1), total: String(round.total) });
        steps(stepList, round.answered, round.total);
    } else {
        const { due, fresh } = store.queue(chosen().map((t) => t.id));
        status.textContent = fill(words.due, { due: String(due.length), new: String(fresh.length) });
    }
    stepList.hidden = !round;
    const t = current();
    card.hidden = actions.hidden = !t;
    done.hidden = Boolean(t);
    if (!t) return;
    setFlipped(false);
    get('cardCategory').textContent = categorySelect.querySelector(`[value="${t.category}"]`)?.textContent ?? '';
    // Sætningen ville røbe ordet, når man skal gætte det ud fra forklaringen.
    say(get('cardSaid'), meaningFirst ? maskTerm(t.definition, t.term) : t.example, meaningFirst ? '' : t.mark);
    get('cardAsk').textContent = meaningFirst ? words.whichTerm : fill(words.whatMeans, { term: t.term });
    card.classList.toggle('meaning-first', meaningFirst);
    flipBtn.textContent = meaningFirst ? words.showTerm : words.showMeaning;
    get('cardTerm').textContent = t.term;
    get('cardDefinition').textContent = t.definition;
    say(get('cardExample'), t.example, t.mark);
    more.textContent = fill(words.readMore, { term: t.term });
    more.href = t.url;
}

function flip(): void {
    const t = current();
    if (flipped || !t) return;
    setFlipped(true);
    get('announce').textContent = meaningFirst ? `${words.termLabel}: ${t.term}` : `${words.meaningLabel}: ${t.definition}`;
    focus(knewBtn);
}

function answer(knew: boolean): void {
    const t = current();
    if (!t || !flipped) return;
    const result = round && daily.answer(t.id, knew);
    // Runden er spillet videre eller nulstillet i en anden fane.
    if (result?.state === 'stale') {
        showPanel();
        focus(roundTitle);
        return;
    }
    const box = String(store.answer(t.id, knew)) as Events['Flashcard']['box'];
    session = round ? session.slice(1) : afterAnswer(session, returned, knew);
    // En runde er aldrig filtreret, men valgene til fri øvelse bliver stående.
    const about = {
        category: round ? 'all' : categorySelect.value, level: round ? 'all' : levelSelect.value as Level, lang,
        direction: meaningFirst ? 'meaning' : 'term', mode: round ? 'daily' : anyway ? 'practice' : 'review',
    } as const;
    track('Flashcard', { action: knew ? 'knew' : 'again', box, ...about });
    if (!session.length) track('Flashcards Done', about);
    showProgress();
    if (result?.state === 'done') {
        showPanel(result);
        focus(roundTitle);
        reveal(panel);
        return;
    }
    if (round) round.answered++;
    showCard();
    focus(session.length ? flipBtn : get('doneTitle'));
}

// ---------- fremgang og dagens ord ----------

function showProgress(): void {
    const all = store.progress(terms.map((t) => t.id));
    const text = (p: { learned: number; total: number }): string => fill(words.learned, { learned: String(p.learned), total: String(p.total) });
    get('resetStatus').textContent = '';
    get('progressSummary').textContent = text(all);
    for (const li of get('progressList').children) {
        const p = store.progress(terms.filter((t) => t.category === (li as HTMLElement).dataset['category']).map((t) => t.id));
        const [, bar, short, long] = li.children;
        (bar as HTMLProgressElement).value = p.pct;
        if (short) short.textContent = `${p.learned}/${p.total}`;
        if (long) long.textContent = text(p);
    }
    // Den, der ikke har øvet endnu, har ikke noget at se. Er panelet vist, bliver det stående efter en nulstilling.
    if (all.seen > 0 || daily.status().best > 0) progressPanel.hidden = false;
}

function showDailyTerm(): void {
    const now = new Date();
    const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    // Efter id, så alle sprog har det samme ord.
    const t = [...terms].sort((a, b) => (a.id < b.id ? -1 : 1))[dailyTermIndex(date, terms.length)];
    if (!t) return;
    get('dailyName').textContent = t.term;
    get('dailyDefinition').textContent = t.definition;
    const link = get<HTMLAnchorElement>('dailyLink');
    link.href = t.url;
    link.textContent = fill(words.readMore, { term: t.term });
    get('dailyTerm').hidden = false;
}

/** Siden har ligget i baggrunden, måske til næste dag, eller der er øvet i en anden fane. */
function refresh(): void {
    if (!panel.hidden) showPanel();
    showProgress();
    showDailyTerm();
}

// ---------- knapper ----------

function startPractice(): void {
    practice();
    focus(session.length ? flipBtn : get('doneTitle'));
}
const playOrShow = (): void => {
    if (daily.status().state !== 'done') return playRound();
    showPanel();
    focus(roundTitle);
};
roundBtn.addEventListener('click', () => (daily.status().state === 'done' ? startPractice() : playRound()));
get('practiceBtn').addEventListener('click', startPractice);
for (const b of modeButtons) b.addEventListener('click', () => (b.dataset['mode'] === 'daily' ? playOrShow() : practice()));
categorySelect.addEventListener('change', () => {
    practice();
    track('Category', { category: categorySelect.value, lang, page: 'flashcards' });
});
levelSelect.addEventListener('change', () => practice());
meaningButton.addEventListener('click', () => {
    meaningFirst = !meaningFirst;
    meaningButton.setAttribute('aria-pressed', String(meaningFirst));
    if (current()) showCard();
});
flipBtn.addEventListener('click', flip);
againBtn.addEventListener('click', () => answer(false));
knewBtn.addEventListener('click', () => answer(true));
get('anywayBtn').addEventListener('click', () => {
    practice(true);
    focus(flipBtn);
});
get('resetBtn').addEventListener('click', () => {
    if (!confirm(words.confirmReset)) return;
    store.reset();
    daily.reset();
    track('Progress Reset', { lang });
    showProgress();
    // Kortene på skærmen er valgt ud fra det, der lige er slettet.
    if (panel.hidden && !round) practice(); else showPanel();
    get('resetStatus').textContent = words.resetDone;
});

// ---------- taster ----------

/** Kan man se kortet? Ellers skal mellemrum rulle siden, som det plejer. */
function inView(): boolean {
    const { top, bottom } = card.getBoundingClientRect();
    return bottom > 0 && top < innerHeight;
}
document.addEventListener('keydown', (e) => {
    const target = e.target instanceof Element ? e.target : document.body;
    if (e.altKey || e.ctrlKey || e.metaKey || trainer.hidden || !current() || !inView()) return;
    const onButtons = actions.contains(target);
    const flips = e.key === ' ' || e.key === 'Enter';
    // En tast, der holdes nede, må ikke løbe gennem kortene.
    if (e.repeat) {
        if (onButtons && flips) e.preventDefault();
        return;
    }
    // Har en knap eller et link fokus, gælder tasten dem.
    const free = !target.closest('a, button, input, select, textarea, summary');
    const arrow = (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (free || onButtons || card.contains(target));
    // Tal virker kun, når fokus er i øvelsen (WCAG 2.1.4).
    const digit = (e.key === '1' || e.key === '2') && trainer.contains(target) && !target.closest('select');
    if (!flipped && flips && free) {
        e.preventDefault();
        flip();
    } else if (flipped && (arrow || digit)) {
        e.preventDefault();
        answer(e.key === 'ArrowRight' || e.key === '2');
    }
});

// ---------- finger og pen ----------

const still = matchMedia('(prefers-reduced-motion: reduce)');
let drag: { id: number; x: number; y: number } | null = null;
/** Et klik lige efter et swipe må ikke vende det næste kort eller åbne linket. */
let swiped = false;
function release(): void {
    drag = null;
    card.style.transform = '';
    for (const b of [againBtn, knewBtn]) b.classList.remove('aim');
}
card.addEventListener('click', (e) => {
    if (swiped) e.preventDefault();
    else if (!(e.target instanceof Element && e.target.closest('a'))) flip();
});
card.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    swiped = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
document.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.x;
    const way = swipeDirection(dx, e.clientY - drag.y);
    if (!still.matches) card.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
    againBtn.classList.toggle('aim', flipped && way === 'left');
    knewBtn.classList.toggle('aim', flipped && way === 'right');
});
document.addEventListener('pointerup', (e) => {
    if (e.pointerId !== drag?.id) return;
    const way = swipeDirection(e.clientX - drag.x, e.clientY - drag.y);
    release();
    if (!way) return;
    swiped = true;
    setTimeout(() => { swiped = false; }, 50);
    if (flipped) answer(way === 'right'); else flip();
});
document.addEventListener('pointercancel', release);

// ---------- start ----------

function begin(): void {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
    addEventListener('storage', (e) => { if (e.key === null || e.key === PROGRESS_KEY || e.key === DAILY_KEY) refresh(); });

    const params = new URLSearchParams(location.search);
    const values = (select: HTMLSelectElement): string[] => [...select.options].map((o) => o.value);
    // Altid ud fra adressen: Firefox husker ellers det forrige valg.
    categorySelect.value = known(params.get('category'), values(categorySelect));
    levelSelect.value = known(params.get('level'), values(levelSelect));
    showProgress();
    showDailyTerm();
    if (params.get('mode') !== 'daily' && (params.has('category') || params.has('level'))) {
        practice();
        // Kommer man tilbage til siden, sætter browseren selv stedet.
        const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
        if (!location.hash && visit?.type === 'navigate') trainer.scrollIntoView();
    } else showPanel();
}

/** Ordfilen kom ikke, fx fordi nettet røg. Resten af siden virker, og det gemte bliver ikke rørt. */
function withoutWords(): void {
    roundText.textContent = words.wordsFailed;
    roundBtn.hidden = get('practiceBtn').hidden = true;
}
if (terms.length) begin(); else withoutWords();
