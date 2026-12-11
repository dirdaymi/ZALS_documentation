import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('pilotage');
const destination = resolve('dist/pilotage');

if (existsSync(source)) {
  cpSync(source, destination, { recursive: true });
  console.log('Tableau de pilotage copié dans dist/pilotage.');
}
