// Packs the glasses app as an .ehpk for the Even app, built to play on your own server, on Steward
// Cloud, or either (the player picks in the settings):
//
//   STEWARD_SERVER=http://192.168.1.20:8090 npm run pack
//   STEWARD_CLOUD=https://steward.example.com npm run pack
//   STEWARD_SERVER=http://192.168.1.20:8090 STEWARD_CLOUD=https://steward.example.com npm run pack
//
// Each address goes into the build (the server as the app's default, which its settings can still
// change) and into the manifest's network whitelist, the only addresses a packed app may reach.
// Writes steward.ehpk beside this package. (While trying it out, `npm run qr` is quicker: no packing.)

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The address in `name`, as an origin; null if unset. Exits if it is not an address. */
function address(name) {
  const raw = (process.env[name] ?? '').trim();
  if (!raw) return null;
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`).origin;
  } catch {
    console.error(`${name} is not an address: ${raw}`);
    process.exit(1);
  }
}

const server = address('STEWARD_SERVER');
const cloud = address('STEWARD_CLOUD');
if (!server && !cloud) {
  console.error('Set STEWARD_SERVER to your server, STEWARD_CLOUD to Steward Cloud, or both, e.g. STEWARD_SERVER=http://192.168.1.20:8090 npm run pack');
  process.exit(1);
}

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run('npm', ['run', 'build'], { VITE_STEWARD_SERVER: server ?? '', VITE_STEWARD_CLOUD: cloud ?? '' });

const manifest = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const network = manifest.permissions.find((p) => p.name === 'network');
network.whitelist = [server, cloud].filter(Boolean);
mkdirSync(join(root, 'build'), { recursive: true });
const packed = join(root, 'build', 'app.json');
writeFileSync(packed, JSON.stringify(manifest, null, 2));

run('npx', ['evenhub', 'pack', packed, 'dist', '-o', 'steward.ehpk']);
console.log(`\nPacked steward.ehpk, for ${[server, cloud && `Steward Cloud at ${cloud}`].filter(Boolean).join(' and ')}.`);
