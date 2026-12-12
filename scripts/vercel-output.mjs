import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const dist = resolve(root, 'dist');
const output = resolve(root, '.vercel/output');
const staticOutput = resolve(output, 'static');

if (!existsSync(resolve(dist, 'index.html'))) {
  throw new Error('Le build Vite est absent : dist/index.html est introuvable.');
}

// Ne pas supprimer .vercel/output/functions : les builders des API peuvent y écrire.
rmSync(staticOutput, { recursive: true, force: true });
mkdirSync(staticOutput, { recursive: true });
cpSync(dist, staticOutput, { recursive: true });
writeFileSync(resolve(output, 'config.json'), `${JSON.stringify({ version: 3 }, null, 2)}\n`);

console.log('Sortie Vercel préparée dans .vercel/output/static.');
