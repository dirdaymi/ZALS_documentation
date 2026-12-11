import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { stripEmojis } from '../src/text.js';

globalThis.window = {};
await import('../pilotage/data.js');
const {
  TASKS,
  TASK_BY_ID,
  availableTasks,
  directDependents,
  downstreamTasks,
  taskStatus,
  validateModel,
} = await import('../src/delivery-model.js');

test('le nettoyage retire les emojis sans effacer les informations', () => {
  const source = '📸 CAPTURE P1-01\n💾 COMMIT\n⚠ À VÉRIFIER\n| ✅ | ❌ | ☐ |';
  const cleaned = stripEmojis(source);
  assert.equal(cleaned, 'CAPTURE P1-01\nCOMMIT\nÀ VÉRIFIER\n| Oui | Non | À faire |');
  assert.doesNotMatch(cleaned, /\p{Extended_Pictographic}/u);
});

test('le modèle de pilotage est complet et sans cycle', () => {
  assert.ok(TASKS.length >= 70);
  assert.deepEqual(validateModel(), []);
  assert.equal(TASK_BY_ID.get('ZA-11').depends.includes('AN-13'), true);
  assert.equal(TASK_BY_ID.get('LO-11').depends.includes('ZA-11'), true);
});

test('les tâches initialement disponibles n’ont aucun prérequis', () => {
  const progress = { tasks: {}, history: [] };
  const available = availableTasks(progress);
  assert.ok(available.some((task) => task.id === 'LO-00'));
  assert.ok(available.some((task) => task.id === 'AN-00'));
  for (const task of available) assert.equal(task.depends.length, 0);
  assert.equal(taskStatus(TASK_BY_ID.get('LO-02'), progress), 'blocked');
});

test('les dépendances directes et indirectes identifient les attentes', () => {
  assert.ok(directDependents('AN-05').some((task) => task.id === 'ZA-06'));
  assert.ok(downstreamTasks('LO-02').some((task) => task.id === 'AN-22'));
  const progress = { tasks: { 'AN-03': 'done', 'AN-05': 'done', 'ZA-05': 'done' }, history: [] };
  assert.equal(taskStatus(TASK_BY_ID.get('ZA-06'), progress), 'available');
});
