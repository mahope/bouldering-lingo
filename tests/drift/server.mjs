// Real servers for the tests in this directory: an image, or a directory with a built site behind the nginx the image uses.
// Every container has its own name and a port on localhost, and is removed by stop(). Needs Docker.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const NGINX = readFileSync(path.join(import.meta.dirname, '../../Dockerfile'), 'utf8').match(/^FROM (nginx:\S+)/m)[1];
let made = 0;

/** What the command line says: `--name value` as an object. */
export const options = () => Object.fromEntries(process.argv.slice(2).join('\n').split(/^--/m).slice(1).map((o) => o.trim().split('\n')).map(([k, v]) => [k, v ?? '']));

/** Starts `image`, or `site` as it lies in the image: without nginx.conf and CNAME among the files. `port` 0 is a free one. */
export async function start({ image, site, port = 0 }) {
    const name = `bouldering-lingo-${process.pid}-${Date.now()}-${made++}`;
    const stop = () => { try { docker('rm', '-f', '-v', name); } catch { /* it was never made */ } };
    try {
        docker('create', '--name', name, '-p', `127.0.0.1:${port || ''}:80`, image ?? NGINX);
        if (site) {
            const files = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-nginx-'));
            try {
                cpSync(site, files, { recursive: true });
                for (const f of ['nginx.conf', 'CNAME']) rmSync(path.join(files, f), { force: true });
                docker('cp', `${files}/.`, `${name}:/usr/share/nginx/html/`);
                docker('cp', path.join(site, 'nginx.conf'), `${name}:/etc/nginx/conf.d/default.conf`);
            } finally { rmSync(files, { recursive: true, force: true }); }
        }
        docker('start', name);
        const address = `http://127.0.0.1:${docker('port', name, '80/tcp').split('\n')[0].split(':').pop()}`;
        for (let i = 0; ; i++) {
            try { await client(address).get('/'); break; } catch (e) {
                if (i > 40) throw new Error(`nginx never answered: ${e.message}\n${docker('logs', name)}`);
                await new Promise((r) => { setTimeout(r, 250); });
            }
        }
        return { address, stop };
    } catch (e) { stop(); throw e; }
}

/** `get(url, headers)` asks for one address without following a redirect, as a browser that came by boulderlingo.com. */
export function client(address) {
    const { hostname, port } = new URL(address);
    const agent = new http.Agent({ keepAlive: true, maxSockets: 16 });
    return {
        close: () => agent.destroy(),
        get: (url, headers = {}) => new Promise((done, fail) => {
            http.get({ host: hostname, port: port || 80, path: url, agent, headers: { Host: 'boulderlingo.com', ...headers } }, (res) => {
                const parts = [];
                res.on('data', (d) => parts.push(d)).on('end', () => done({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })).on('error', fail);
            }).on('error', fail);
        }),
    };
}

export async function each(items, job) {
    const queue = [...items];
    await Promise.all(Array.from({ length: 16 }, async () => { while (queue.length) await job(queue.shift()); }));
}
