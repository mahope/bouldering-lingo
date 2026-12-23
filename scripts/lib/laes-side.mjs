// Reads one built page into the values scripts/sammenlign.mjs compares. Both generators write well-formed HTML, so a small
// reader is enough: it throws on an end tag that does not fit, instead of guessing like a browser would. Text and headings
// are what a reader gets in <main> before any script runs, so what is `hidden` or `aria-hidden` does not count.
export const ORDER = 'order';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Tags inside a sentence. Every other tag starts a new piece of text.
const INLINE = new Set(['mark', 'em', 'strong', 'b', 'i', 'code', 'sub', 'sup', 'abbr', 'wbr']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decode = (text) => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, dec, hex, name) => {
    if (dec || hex) return String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16));
    if (name in ENTITIES) return ENTITIES[name];
    throw new Error(`unknown entity ${all}`);
});
const normal = (text) => decode(text).replace(/\s+/g, ' ').trim();

/** The same object always gives the same text, whatever the order of its keys. The order of a list counts. */
function canonicalJson(value) {
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
    if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
    return JSON.stringify(value);
}

export function parsePage(html) {
    const page = { type: null, title: [], description: [], canonical: [], hreflang: [], robots: [], lang: [], share: [], ld: [], links: [], headings: [], text: [], order: [], ids: [] };
    const stack = [];
    let piece = '';
    let heading = null;
    let title = null;
    const inMain = () => stack.some((s) => s.tag === 'main');
    const flush = () => {
        const text = normal(piece);
        piece = '';
        if (!text) return;
        if (heading) heading.text.push(text);
        else page.text.push(text);
        page.order.push(text);
    };
    const token = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+|</gi;
    for (let m = token.exec(html); m; m = token.exec(html)) {
        const [all, end, start, rawAttributes, self] = m;
        if (end) {
            const tag = end.toLowerCase();
            const top = stack.pop();
            if (top?.tag !== tag) throw new Error(`</${tag}> closes <${top?.tag}> at character ${m.index}`);
            if (!INLINE.has(tag) && top.shown) flush();
            if (heading && /^h[1-6]$/.test(tag)) { page.headings.push(`${tag} ${heading.text.join(' ')}`); heading = null; }
            if (tag === 'title') { page.title.push(normal(title)); title = null; }
        } else if (start) {
            const tag = start.toLowerCase();
            const at = Object.fromEntries([...rawAttributes.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map((a) => [a[1].toLowerCase(), decode(a[2] ?? a[3] ?? a[4] ?? '')]));
            const parent = stack.at(-1);
            const shown = (tag === 'main' || (parent?.shown ?? false)) && at['aria-hidden'] !== 'true' && at.hidden === undefined;
            if (shown && !INLINE.has(tag)) flush();
            if (at.id) page.ids.push(at.id);
            if (tag === 'html') page.lang.push(at.lang ?? '');
            if (tag === 'body') page.type = at['data-page'] ?? 'andet';
            if (tag === 'title') title = '';
            if (tag === 'meta') {
                if (at.name === 'description') page.description.push(at.content);
                if (at.name === 'robots') page.robots.push(at.content);
                if (at.property?.startsWith('og:') || at.name?.startsWith('twitter:')) page.share.push(`${at.property ?? at.name}: ${at.content}`);
            }
            if (tag === 'link' && at.rel === 'canonical') page.canonical.push(at.href);
            if (tag === 'link' && at.rel === 'alternate' && at.hreflang) page.hreflang.push(`${at.hreflang} ${at.href}`);
            if (tag === 'a' && at.href !== undefined) page.links.push(at.href);
            if (shown && tag === 'img' && at.alt) page.text.push(`billede: ${at.alt}`);
            if (shown && /^h[1-6]$/.test(tag)) heading = { text: [] };
            if (tag === 'script' || tag === 'style') {
                const close = html.indexOf(`</${tag}>`, token.lastIndex);
                const body = html.slice(token.lastIndex, close);
                if (at.type === 'application/ld+json') page.ld.push(...[JSON.parse(body)].flatMap((d) => (d['@graph'] ? [`@context ${d['@context']}`, ...d['@graph'].map(canonicalJson)] : [canonicalJson(d)])));
                token.lastIndex = close + tag.length + 3;
            } else if (!VOID.has(tag) && !self) stack.push({ tag, shown });
        } else if (title !== null) title += all;
        else if (stack.at(-1)?.shown && inMain() && !all.startsWith('<!')) piece += all;
    }
    if (stack.length) throw new Error(`<${stack.at(-1).tag}> is never closed`);
    // Links are a set: how many times a page links to the same place is up to the design.
    page.links = [...new Set(page.links)];
    return page;
}
