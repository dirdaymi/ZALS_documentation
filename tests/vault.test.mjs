import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getVault, resolveNoteId } from '../api/_lib/vault.js';
import { searchVault } from '../api/search.js';

const vault = await getVault();

test('le coffre contient les 18 notes attendues', () => {
  assert.equal(vault.count, 18);
  assert.ok(vault.notes.some((note) => note.id === '00-INDEX'));
  assert.ok(vault.notes.some((note) => note.id === '02-Playbook/P1-Reseau-socle'));
});

test('les métadonnées et le contenu sont extraits', () => {
  const note = vault.notes.find((entry) => entry.id === '01-Architecture/Dossier-architecture');
  assert.equal(note.frontmatter.titre, "Dossier d'architecture sécurisée — AtlasLog");
  assert.ok(note.content.startsWith("# Dossier d'architecture"));
  assert.ok(note.headings.length > 10);
  assert.ok(note.links.includes('Valeurs-de-reference'));
  assert.ok(note.words > 1000);
});

test('la recherche est accent-insensible', () => {
  const result = searchVault(vault, 'reseau');
  assert.ok(result.total > 0);
  assert.ok(result.results.some((note) => note.title.toLowerCase().includes('réseau')));
});

test('la recherche WireGuard classe les notes liées', () => {
  const result = searchVault(vault, 'WireGuard');
  assert.ok(result.total > 0);
  assert.ok(result.results.some((note) => note.id.includes('P1-Reseau')));
});

test('la recherche par tag fonctionne', () => {
  const result = searchVault(vault, 'tag:zals');
  assert.ok(result.total > 0);
});

test('la résolution refuse les traversées de chemin', () => {
  assert.equal(resolveNoteId(vault, '../../package.json'), null);
  assert.equal(resolveNoteId(vault, '01-Architecture/../../secret'), null);
  assert.equal(resolveNoteId(vault, 'note-qui-nexiste-pas'), null);
});

test('les liens wiki pointent vers des notes existantes ou un titre de note', () => {
  const unresolved = [];
  for (const note of vault.notes) {
    for (const link of note.links) {
      if (!resolveNoteId(vault, link)) unresolved.push(`${note.id} -> ${link}`);
    }
  }
  assert.deepEqual(unresolved, []);
});
