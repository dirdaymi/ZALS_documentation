import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// npm exécute vite à la racine du package, même lorsque Vercel appelle la
// commande depuis pilotage/. Le builder attend néanmoins dist dans ce dernier.
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(projectRoot, 'dist');
const target = resolve(process.cwd(), 'dist');

if (!existsSync(resolve(source, 'index.html'))) {
  throw new Error(`Le build Vite est absent : ${resolve(source, 'index.html')} est introuvable.`);
}

if (source !== target) {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
}

console.log(`Sortie Vercel synchronisée dans ${target}.`);
