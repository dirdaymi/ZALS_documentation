import '../pilotage/data.js';

const DATA = window.ZALS_DATA;

// Anciens raccourcis présents dans pilotage/data.js. Les données sources restent intactes.
const DEPENDENCY_ALIASES = {
  C9: ['AN-13'],
  C10: ['AN-14', 'ZA-11'],
  C11: ['AN-15'],
};

export const TASKS = DATA.tasks.map((task) => ({
  ...task,
  depends: [...new Set(task.depends.flatMap((dependency) => DEPENDENCY_ALIASES[dependency] || [dependency]))],
}));
export const TASK_BY_ID = new Map(TASKS.map((task) => [task.id, task]));
export const MEMBERS = DATA.members;
export const PHASES = DATA.phases;
export const TIMELINE = DATA.timeline;
export const CRITICAL_PATH = new Set(DATA.criticalPath);
export const STATUS_LABELS = {
  blocked: 'Bloquée',
  available: 'À faire',
  doing: 'En cours',
  review: 'Revue',
  done: 'Terminée',
};
export const LEVEL_LABELS = { S: 'Socle', C: 'Challenge', B: 'Bonus' };
export const MEMBER_COLORS = {
  Louki: '#58b8a3',
  Soufiane: '#e3a06f',
  Zakaria: '#82aee8',
  Anouar: '#c09be0',
};

const dependents = new Map(TASKS.map((task) => [task.id, []]));
for (const task of TASKS) {
  for (const dependency of task.depends) dependents.get(dependency)?.push(task.id);
}

export function manualStatus(progress, id) {
  const status = progress?.tasks?.[id];
  return ['doing', 'review', 'done'].includes(status) ? status : 'todo';
}

export function isDone(progress, id) {
  return manualStatus(progress, id) === 'done';
}

export function missingDependencies(task, progress) {
  return task.depends.filter((id) => !isDone(progress, id));
}

export function taskStatus(task, progress) {
  const manual = manualStatus(progress, task.id);
  if (manual !== 'todo') return manual;
  return missingDependencies(task, progress).length ? 'blocked' : 'available';
}

export function directDependents(id) {
  return (dependents.get(id) || []).map((taskId) => TASK_BY_ID.get(taskId)).filter(Boolean);
}

export function downstreamTasks(id) {
  const found = new Set();
  const queue = [...(dependents.get(id) || [])];
  while (queue.length) {
    const current = queue.shift();
    if (found.has(current)) continue;
    found.add(current);
    queue.push(...(dependents.get(current) || []));
  }
  return [...found].map((taskId) => TASK_BY_ID.get(taskId)).filter(Boolean);
}

export function phaseIndex(phase) {
  const index = PHASES.findIndex((entry) => entry.id === phase);
  return index < 0 ? PHASES.length : index;
}

export function levelRank(level) {
  return ({ S: 0, C: 1, B: 2 })[level] ?? 9;
}

export function compareTasks(a, b) {
  return phaseIndex(a.phase) - phaseIndex(b.phase)
    || levelRank(a.level) - levelRank(b.level)
    || a.id.localeCompare(b.id, 'fr', { numeric: true });
}

export function availableTasks(progress) {
  return TASKS.filter((task) => taskStatus(task, progress) === 'available').sort(compareTasks);
}

export function taskPlaybook(task) {
  const value = task.playbook || '';
  if (value.includes('P0/P1')) return 'P0-Preparation';
  const known = [
    'P0-Preparation', 'P1-Reseau-socle', 'P2-Systemes-socle', 'P3-Donnees-socle',
    'P4-Virtualisation-socle', 'P5-Identite-socle', 'P6-Cloud-socle',
    'C-Challenges', 'B-Bonus', 'Modele-rapport-audit',
  ];
  return known.find((target) => value.includes(target)) || 'Taches-par-membre';
}

export function validateModel() {
  const errors = [];
  const seen = new Set();
  for (const task of TASKS) {
    if (seen.has(task.id)) errors.push(`${task.id} est défini plusieurs fois`);
    seen.add(task.id);
    for (const dependency of task.depends) {
      if (!TASK_BY_ID.has(dependency)) errors.push(`${task.id} dépend de ${dependency}, identifiant inconnu`);
    }
  }
  for (const phase of TIMELINE) {
    for (const step of phase.steps) {
      for (const id of step.tasks) {
        if (!TASK_BY_ID.has(id)) errors.push(`${phase.phase} référence ${id}, identifiant inconnu`);
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();
  function visit(id, path = []) {
    if (visiting.has(id)) {
      errors.push(`Dépendance circulaire : ${[...path, id].join(' → ')}`);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of TASK_BY_ID.get(id)?.depends || []) visit(dependency, [...path, id]);
    visiting.delete(id);
    visited.add(id);
  }
  for (const task of TASKS) visit(task.id);
  return [...new Set(errors)];
}
