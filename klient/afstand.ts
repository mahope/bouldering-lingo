/** Afstande på jordens overflade, regnet i browseren. */
export interface Point { lat: number; lng: number }
/** Vest, syd, øst og nord. */
export type Box = readonly [number, number, number, number];

const RAD = Math.PI / 180;

export function distanceKm(a: Point, b: Point): number {
    const x = Math.sin(((b.lat - a.lat) * RAD) / 2);
    const y = Math.sin(((b.lng - a.lng) * RAD) / 2);
    return 2 * 6371 * Math.asin(Math.sqrt(x * x + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * y * y));
}

/** Den korteste afstand til en firkant på kortet. Den afgør, hvilke landes haller der skal hentes. */
export function boxDistance(p: Point, [west, south, east, north]: Box): number {
    const clamp = (lat: number): number => Math.min(north, Math.max(south, lat));
    if (p.lng >= west && p.lng <= east) return distanceKm(p, { lat: clamp(p.lat), lng: p.lng });
    // Udenfor ligger det nærmeste punkt på den vestlige eller østlige kant. På en meridian er det lidt længere fra ækvator
    // end punktet selv: tan(bredde) = tan(p.lat) / cos(forskel i længde).
    return Math.min(...[west, east].map((lng) => {
        const cos = Math.cos((lng - p.lng) * RAD);
        const lat = cos > 0 ? Math.atan(Math.tan(p.lat * RAD) / cos) / RAD : p.lat < 0 ? -90 : 90;
        return distanceKm(p, { lat: clamp(lat), lng });
    }));
}
