/** Quizzen: ti spørgsmål med fire svar. Svarene tæller med i de samme kasser som kortene. Reglerne er i `quizregler.ts`. */
import { get, pageWords, press, reveal, say, steps } from './dom.ts';
import { createStore } from './gentagelse.ts';
import { browserStorage } from './lager.ts';
import { known, type Term } from './oevelse.ts';
import { askAbout, pickQuiz, scoreBand, type Question, type ScoreBand } from './quizregler.ts';
import { track } from './statistik.ts';
import { fill } from './tekst.ts';

const terms = window.terms ?? [];
const words = pageWords<'question' | 'whatMeans' | 'correct' | 'wrong' | 'next' | 'seeResult' | 'score' | 'missed' | 'wordsFailed' | ScoreBand>();
const lang = document.documentElement.lang;
const store = createStore(browserStorage());
const buttons = [...get('quizSetup').querySelectorAll<HTMLElement>('[data-category]')];
const question = get('quizQuestion');
const options = get('quizOptions');
const feedback = get('quizFeedback');
const next = get('quizNext');

let category = 'all';
let questions: Question<Term>[] = [];
/** Spørgsmålet på skærmen. */
let at = 0;
let missed: Term[] = [];

function show(part: 'quizSetup' | 'quizPlay' | 'quizResult'): void {
    for (const id of ['quizSetup', 'quizPlay', 'quizResult']) get(id).hidden = id !== part;
}
function choose(wanted: string | null): void {
    category = known(wanted, buttons.map((b) => b.dataset['category'] ?? ''));
    press(buttons, (b) => b.dataset['category'] === category);
}

function ask(): void {
    const q = questions[at];
    if (!q) return finish();
    get('quizProgress').textContent = fill(words.question, { n: String(at + 1), total: String(questions.length) });
    steps(get('quizTrack'), at, questions.length);
    say(get('quizSaid'), q.term.example, q.term.mark);
    question.textContent = fill(words.whatMeans, { term: q.term.term });
    feedback.textContent = '';
    next.hidden = true;
    options.replaceChildren(...q.options.map((o) => {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = o.definition;
        button.dataset['id'] = o.id;
        button.addEventListener('click', () => reply(q.term, o, button));
        li.append(button);
        return li;
    }));
    question.focus({ preventScroll: true });
    // Sætningen står over spørgsmålet og skal også kunne ses.
    reveal(get('quizPlay'));
}

function reply(term: Term, picked: Term, button: HTMLButtonElement): void {
    const right = picked === term;
    if (!right) missed.push(term);
    store.answer(term.id, right);
    for (const b of options.querySelectorAll('button')) {
        b.disabled = true;
        if (b.dataset['id'] !== term.id) continue;
        b.classList.add('right');
        // Farve og flueben kan ikke høres.
        const mark = document.createElement('span');
        mark.className = 'unseen';
        mark.textContent = ` (${words.correct})`;
        b.append(mark);
    }
    if (!right) button.classList.add('not-right');
    feedback.textContent = right ? words.correct : words.wrong;
    next.textContent = at + 1 < questions.length ? words.next : words.seeResult;
    next.hidden = false;
    next.focus();
}

function finish(): void {
    const total = questions.length;
    const score = total - missed.length;
    const band = scoreBand(score, total);
    get('quizScore').textContent = fill(words.score, { score: String(score), total: String(total) });
    get('quizMessage').textContent = words[band];
    get('quizMissed').textContent = missed.length ? words.missed : '';
    get('quizMissedList').replaceChildren(...missed.map((t) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = t.url;
        a.textContent = t.term;
        li.append(a);
        return li;
    }));
    show('quizResult');
    track('Quiz', { action: 'complete', category, lang, score_band: band });
    get('quizScore').focus({ preventScroll: true });
    reveal(get('quizResult'));
}

for (const b of buttons) b.addEventListener('click', () => choose(b.dataset['category'] ?? null));
get('quizStart').addEventListener('click', () => {
    questions = pickQuiz(terms, store, category).map((t) => askAbout(t, terms));
    at = 0;
    missed = [];
    show('quizPlay');
    track('Quiz', { action: 'start', category, lang });
    ask();
});
next.addEventListener('click', () => {
    at++;
    ask();
});
get('quizAgain').addEventListener('click', () => {
    show('quizSetup');
    get('quizStart').focus();
});
if (terms.length) choose(new URLSearchParams(location.search).get('category'));
// Ordfilen kom ikke, fx fordi nettet røg.
else get('quizSetup').textContent = words.wordsFailed;
