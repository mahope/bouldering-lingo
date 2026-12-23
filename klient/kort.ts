/** Kortet: Leaflet og markercluster fra `vendor/`, hentet efter siden og kontrolleret med deres kontrolsum. */

interface MapFile { url: string; sri: string }
export interface MapFiles { css: MapFile; js: MapFile; clusterCss: MapFile; clusterJs: MapFile }

/** Noget på kortet: en hal fra en liste (`li`) eller et land med et antal haller (`count` og `url`). */
export interface Place { name: string; kind: string; lat: number; lng: number; li?: HTMLElement; count?: number; url?: string }
export interface GymMap { show(places: readonly Place[], fit: boolean): void }

// Kun den del af Leaflet, der bliver brugt her.
type LatLng = [number, number];
interface Layer { bindPopup(content: () => HTMLElement): Layer; options: { gyms?: number } }
interface Cluster { getAllChildMarkers(): Layer[] }
interface Group extends Layer { addLayers(layers: Layer[]): void; clearLayers(): void }
interface LeafletMap {
    setView(at: LatLng, zoom: number): LeafletMap;
    fitBounds(at: LatLng[], options: object): LeafletMap;
    addLayer(layer: Layer): LeafletMap;
    removeLayer(layer: Layer): LeafletMap;
    dragging: { enable(): void; disable(): void };
}
interface ClusterClass { prototype: { _recalculateBounds(): void; _latlng: unknown; _cLatLng: unknown }; include(methods: object): void }
export interface Leaflet {
    map(holder: HTMLElement, options: object): LeafletMap;
    tileLayer(url: string, options: object): { addTo(map: LeafletMap): void };
    divIcon(options: object): object;
    marker(at: LatLng, options: object): Layer;
    markerClusterGroup(options: object): Group;
    MarkerCluster: ClusterClass;
}
declare global { interface Window { L?: Leaflet } }

function script(file: MapFile): Promise<void> {
    return new Promise((done, failed) => {
        const js = document.createElement('script');
        js.src = file.url;
        js.integrity = file.sri;
        js.onload = () => done();
        js.onerror = () => failed(new Error(file.url));
        document.head.appendChild(js);
    });
}
export async function loadMap(files: MapFiles): Promise<Leaflet> {
    for (const file of [files.css, files.clusterCss]) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.integrity = file.sri;
        css.href = file.url;
        document.head.appendChild(css);
    }
    await script(files.js);
    await script(files.clusterJs);
    if (!window.L) throw new Error('Leaflet');
    return window.L;
}

/** Hvor tæt to mærker må stå, i pixels. Mærkerne er højst 50 brede, og en foldet gruppe fylder 35 mere til hver side. */
const SPACING = 80;

/**
 * En gruppe står normalt midt mellem sine haller og kan derfor ende oven på nabogruppen. Her står den på den hal, den er
 * samlet om. De steder ligger altid mindst `SPACING` fra hinanden, så to mærker aldrig dækker hinanden.
 */
function pinClusters(L: Leaflet): void {
    const usual = L.MarkerCluster.prototype._recalculateBounds;
    L.MarkerCluster.include({
        _recalculateBounds(this: ClusterClass['prototype']): void {
            usual.call(this);
            if (this._cLatLng) this._latlng = this._cLatLng;
        },
    });
}

/** Boblen på et mærke, med det samme som listen. Den bygges først, når man åbner den. */
function popup(place: Place, countText: string): HTMLElement {
    const box = document.createElement('div');
    const name = document.createElement('strong');
    box.appendChild(name);
    if (place.li) {
        const [heading, ...rest] = place.li.children;
        for (const n of heading?.childNodes ?? []) name.appendChild(n.cloneNode(true));
        for (const n of rest) box.appendChild(n.cloneNode(true));
    } else {
        const a = document.createElement('a');
        a.href = place.url ?? '';
        a.textContent = place.name;
        name.appendChild(a);
        const p = document.createElement('p');
        p.textContent = countText;
        box.appendChild(p);
    }
    return box;
}

/** Laver kortet. `all` er de haller, det skal åbne med at vise; uden dem viser det hele verden. `groupName` er "{n} haller, zoom ind". */
export function createMap(L: Leaflet, holder: HTMLElement, all: readonly Place[] | null, countText: (n: number) => string, groupName: string): GymMap {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pinClusters(L);
    holder.textContent = '';
    const map = L.map(holder, {
        attributionControl: false, scrollWheelZoom: false, worldCopyJump: true, dragging: false,
        zoomAnimation: !still, fadeAnimation: !still, markerZoomAnimation: !still, inertia: !still,
    });
    // Én finger ruller siden, og to flytter kortet. Med en mus trækker man i det som ellers.
    for (const type of ['pointerover', 'pointerdown']) {
        holder.addEventListener(type, (e) => { map.dragging[(e as PointerEvent).pointerType === 'touch' ? 'disable' : 'enable'](); }, true);
    }
    // Krediteringen står fast i siden lige under kortet og ikke oven på det, hvor den kunne dække et mærke.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, detectRetina: true,
    }).addTo(map);

    // En gruppe er en knap, så den har et navn. Kun tallet kan ses, resten er til skærmlæsere. Et land har sit eget navn.
    const bubble = (n: number, name = ''): object => {
        // Under 1.000 skrives tallet ens på alle sprog, og browserens talformat er dyrt at hente på en telefon.
        const digits = n < 1000 ? String(n) : n.toLocaleString(document.documentElement.lang);
        const size = n < 10 ? 36 : n < 100 ? 42 : 50;
        const text = document.createElement('div');
        const [before = '', after = ''] = name.split('{n}');
        for (const part of [before, digits, after]) {
            if (!part) continue;
            const span = document.createElement('span');
            if (part !== digits) span.className = 'unseen';
            span.textContent = part;
            text.appendChild(span);
        }
        return L.divIcon({ className: 'gym-group', html: text, iconSize: [size, size] });
    };
    // Mærkerne kan ikke nås med Tab: listen på siden har de samme links og er hurtigere at gå igennem.
    const marker = (p: Place): Layer => L.marker([p.lat, p.lng], {
        icon: p.count ? bubble(p.count) : L.divIcon({ className: `gym-mark kind-${p.kind}`, iconSize: [28, 28] }),
        title: p.name, alt: p.name, keyboard: false, gyms: p.count ?? 1,
    }).bindPopup(() => popup(p, countText(p.count ?? 1)));

    const group = L.markerClusterGroup({
        showCoverageOnHover: false, animate: !still, maxClusterRadius: SPACING, spiderfyDistanceMultiplier: 2.2,
        iconCreateFunction: (c: Cluster) => bubble(c.getAllChildMarkers().reduce((n, m) => n + (m.options.gyms ?? 1), 0), groupName),
    });
    const fit = (places: readonly Place[], maxZoom: number): void => {
        // Plads til mærkerne, og til venstre også til knapperne til at zoome.
        if (places.length) map.fitBounds(places.map((p) => [p.lat, p.lng]), { paddingTopLeft: [90, 30], paddingBottomRight: [30, 40], maxZoom });
    };
    if (all?.length) fit(all, 14); else map.setView([30, 10], 2);
    map.addLayer(group);
    return {
        show(places, zoom) {
            group.clearLayers();
            group.addLayers(places.map(marker));
            // Kun efter hallerne, aldrig efter den besøgendes position: billederne til kortet hentes fra en anden server.
            if (zoom) fit(places, 13);
        },
    };
}
