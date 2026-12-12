import '../src/architecture.css';
import { architectureMarkup, bindArchitectureControls } from '../src/architecture.js';
import {
  TASKS,
  TASK_BY_ID,
  compareTasks,
  directDependents,
  phaseIndex,
  validateModel,
} from '../src/delivery-model.js';

(function () {
  'use strict';

  const DATA = window.ZALS_DATA;
  const STORE_KEY = 'zals-atlaslog-progress-v1';
  const LEVELS = {
    S: { label: 'Socle', cls: 'socle' },
    C: { label: 'Challenge', cls: 'challenge' },
    B: { label: 'Bonus', cls: 'bonus' },
  };
  const STATUS_LABEL = {
    available: 'Disponible',
    blocked: 'Bloquée',
    doing: 'En cours',
    review: 'Revue',
    done: 'Terminée',
  };
  const KANBAN_COLUMNS = [
    { id: 'blocked', label: 'Bloquées', description: 'Prérequis non terminés', dropStatus: '' },
    { id: 'available', label: 'À faire', description: 'Prêtes à démarrer', dropStatus: 'todo' },
    { id: 'doing', label: 'En cours', description: 'Travail en réalisation', dropStatus: 'doing' },
    { id: 'review', label: 'Revue', description: 'Preuve et relecture', dropStatus: 'review' },
    { id: 'done', label: 'Terminées', description: 'Critère validé', dropStatus: 'done' },
  ];

  let state = loadState();
  let activePhase = null;
  let priorityMember = 'Tous';
  let taskView = 'kanban';
  let activeTaskId = null;
  let showAllHandoffs = false;
  let draggedTaskId = null;
  let searchFrame = null;
  let toastTimer = null;
  let saveTimer = null;
  let activityFilter = 'all';
  let activityLimit = 12;
  let navigationFrame = null;
  const expandedMapCells = new Set();

  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => Array.from(context.querySelectorAll(selector));

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[character]));
  }

  function normalize(value) {
    return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function byId(id) {
    return TASK_BY_ID.get(id);
  }

  function taskLabel(id) {
    const task = byId(id);
    return task ? `${task.id} — ${task.title}` : id;
  }

  function memberColor(name) {
    return DATA.members.find((member) => member.name === name)?.color || '#687773';
  }

  function memberInitial(name) {
    return (name || '?').slice(0, 1).toUpperCase();
  }

  // ---------- État, statuts et historique ----------
  function loadState() {
    const empty = { tasks: {}, history: [] };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.tasks || typeof parsed.tasks !== 'object') return empty;
      const history = Array.isArray(parsed.history)
        ? parsed.history.filter((entry) => entry && TASK_BY_ID.has(entry.taskId) && entry.at).slice(0, 250)
        : [];
      return { tasks: { ...parsed.tasks }, history };
    } catch {
      return empty;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      flashSave('Enregistré localement');
    } catch {
      flashSave('Enregistrement impossible');
    }
  }

  function flashSave(message) {
    const element = $('#save-indicator');
    if (!element) return;
    element.textContent = message;
    element.classList.add('pulse');
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => element.classList.remove('pulse'), 700);
  }

  function getManualStatus(id) {
    const status = state.tasks[id];
    return ['doing', 'review', 'done'].includes(status) ? status : 'todo';
  }

  function isDone(id) {
    return getManualStatus(id) === 'done';
  }

  function missingDeps(task) {
    return task.depends.filter((id) => !isDone(id));
  }

  function derivedStatus(task) {
    const manual = getManualStatus(task.id);
    if (manual !== 'todo') return manual;
    return missingDeps(task).length ? 'blocked' : 'available';
  }

  function statusLabel(task) {
    return STATUS_LABEL[derivedStatus(task)];
  }

  function setManualStatus(id, status) {
    const task = byId(id);
    if (!task || !['todo', 'doing', 'review', 'done'].includes(status)) return;
    const previousManual = getManualStatus(id);
    if (previousManual === status) return;

    const statusesBefore = new Map(TASKS.map((entry) => [entry.id, derivedStatus(entry)]));
    const previousStatus = statusesBefore.get(id);
    if (status === 'todo') delete state.tasks[id];
    else state.tasks[id] = status;

    const at = new Date().toISOString();
    const changes = [{
      type: 'status',
      taskId: id,
      from: previousStatus,
      to: derivedStatus(task),
      at,
      automatic: false,
    }];

    // Une validation peut débloquer plusieurs personnes : tracer aussi ces transitions.
    for (const entry of TASKS) {
      if (entry.id === id) continue;
      const nextStatus = derivedStatus(entry);
      if (statusesBefore.get(entry.id) === nextStatus) continue;
      changes.push({
        type: 'status',
        taskId: entry.id,
        from: statusesBefore.get(entry.id),
        to: nextStatus,
        at,
        automatic: true,
      });
    }

    state.history.unshift(...changes);
    state.history = state.history.slice(0, 250);
    saveState();
    renderAll();
    const unlocked = changes.filter((entry) => entry.automatic && entry.to === 'available').length;
    showToast(`${id} : ${STATUS_LABEL[derivedStatus(task)]}${unlocked ? ` · ${unlocked} tâche${unlocked > 1 ? 's' : ''} débloquée${unlocked > 1 ? 's' : ''}` : ''}`);
  }

  function addTaskComment(id, message) {
    const task = byId(id);
    const text = String(message || '').trim();
    if (!task || !text) return;
    state.history.unshift({
      type: 'comment',
      taskId: id,
      message: text.slice(0, 2000),
      at: new Date().toISOString(),
    });
    state.history = state.history.slice(0, 250);
    saveState();
    renderAll();
    showToast(`Note d’avancement ajoutée à ${id}`);
  }

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2400);
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Date inconnue';
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    }).format(date);
  }

  function dependencyText(task, limit = 3) {
    const missing = missingDeps(task);
    if (missing.length) {
      const visible = missing.slice(0, limit).map((id) => {
        const dependency = byId(id);
        return `${id} (${dependency?.who || 'responsable inconnu'})`;
      });
      const remainder = missing.length > visible.length ? ` et ${missing.length - visible.length} autre(s)` : '';
      return `Attend ${visible.join(', ')}${remainder}`;
    }
    if (!task.depends.length) return 'Aucun prérequis';
    const completed = task.depends.slice(0, limit).join(', ');
    const remainder = task.depends.length > limit ? ` et ${task.depends.length - limit} autre(s)` : '';
    return `Prérequis terminés : ${completed}${remainder}`;
  }

  // ---------- Indicateurs et priorités ----------
  function renderStats() {
    const done = TASKS.filter((task) => derivedStatus(task) === 'done').length;
    const doing = TASKS.filter((task) => derivedStatus(task) === 'doing').length;
    const review = TASKS.filter((task) => derivedStatus(task) === 'review').length;
    const ready = TASKS.filter((task) => derivedStatus(task) === 'available').length;
    const blocked = TASKS.filter((task) => derivedStatus(task) === 'blocked').length;
    const percent = TASKS.length ? Math.round((done / TASKS.length) * 100) : 0;
    const hours = TASKS.reduce((sum, task) => sum + (task.hours || 0), 0);

    $('#global-percent').textContent = `${percent}%`;
    $('#global-progress').style.width = `${percent}%`;
    $('#global-caption').textContent = `${done} tâche${done > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''} sur ${TASKS.length} · ${review} en revue`;
    $('#stat-ready').textContent = ready;
    $('#stat-doing').textContent = doing + review;
    $('#stat-blocked').textContent = blocked;
    $('#stat-hours').textContent = `${hours} h`;
  }

  function renderPriorities() {
    const container = $('#priority-list');
    const pool = TASKS
      .filter((task) => derivedStatus(task) === 'available')
      .filter((task) => priorityMember === 'Tous' || task.who === priorityMember)
      .sort(compareTasks);
    const visible = pool.slice(0, 6);

    if (!visible.length) {
      container.innerHTML = `<div class="empty-inline"><strong>${priorityMember === 'Tous' ? 'Aucune tâche disponible pour le moment.' : `Aucune tâche disponible pour ${esc(priorityMember)}.`}</strong><p>Consultez les attentes dans la démarche ou les tâches déjà en cours dans le kanban.</p></div>`;
      return;
    }

    container.innerHTML = visible.map((task) => `
      <button type="button" class="priority-card" data-open-task="${esc(task.id)}" aria-label="Ouvrir ${esc(task.id)}">
        <span class="pc-top"><span class="pc-id">${esc(task.id)}</span><span class="pc-phase">${esc(task.phase)}</span></span>
        <span class="priority-title">${esc(task.title)}</span>
        <span class="pc-meta"><span class="who-dot" style="--c:${memberColor(task.who)}"></span>${esc(task.who)} · ${esc(LEVELS[task.level].label)} · ${task.hours} h</span>
        <span class="pc-why"><span class="ready-pill">Disponible maintenant</span></span>
        <span class="pc-dep">${esc(dependencyText(task))}</span>
      </button>`).join('');
  }

  // ---------- Grand plan par membre et par jalon ----------
  function executionMapTask(task) {
    const status = derivedStatus(task);
    const missing = missingDeps(task);
    const critical = (DATA.criticalPath || []).includes(task.id);
    const waiting = missing.length > 0 && status !== 'done';
    return `
      <button type="button" class="execution-task status-${status}${critical ? ' critical' : ''}" data-open-task="${esc(task.id)}" title="${esc(taskLabel(task.id))}">
        <span class="execution-task-top"><strong>${esc(task.id)}</strong><span class="status-pill ${status}">${esc(STATUS_LABEL[status])}</span></span>
        <span class="execution-task-title">${esc(task.title)}</span>
        <span class="execution-task-wait ${waiting ? 'is-waiting' : ''}">${waiting ? esc(dependencyText(task, 1)) : (task.depends.length ? 'Prérequis terminés' : 'Peut démarrer sans attente')}</span>
      </button>`;
  }

  function renderExecutionMap() {
    const container = $('#execution-map');
    if (!container) return;
    const members = DATA.members.map((member) => member.name);
    const critical = new Set(DATA.criticalPath || []);
    container.style.setProperty('--phase-count', DATA.phases.length);
    container.innerHTML = `
      <div class="execution-corner"><span>Responsable</span><small>les lignes avancent en parallèle</small></div>
      ${DATA.phases.map((phase) => {
        const tasks = TASKS.filter((task) => task.phase === phase.id);
        const done = tasks.filter((task) => derivedStatus(task) === 'done').length;
        return `<button type="button" class="execution-phase" data-timeline-target="${esc(phase.id)}" title="Atteindre le détail du jalon ${esc(phase.id)}"><span><strong>${esc(phase.id)}</strong><small>${done}/${tasks.length}</small></span><b>${esc(phase.name.replace(/^J\d+\s—\s/, ''))}</b><i>${tasks.filter((task) => critical.has(task.id)).length} sur le chemin directeur</i></button>`;
      }).join('')}
      ${members.map((name) => {
        const member = DATA.members.find((entry) => entry.name === name);
        return `<div class="execution-member"><span class="avatar" style="--c:${member.color}">${memberInitial(name)}</span><div><strong>${esc(name)}</strong><small>${esc(member.role)}</small></div></div>
          ${DATA.phases.map((phase) => {
            const cellId = `${name}|${phase.id}`;
            const tasks = TASKS.filter((task) => task.who === name && task.phase === phase.id).sort(compareTasks);
            const expanded = expandedMapCells.has(cellId);
            const visible = expanded ? tasks : tasks.slice(0, 4);
            return `<div class="execution-cell${tasks.length ? '' : ' empty'}">
              ${visible.map(executionMapTask).join('')}
              ${tasks.length > 4 ? `<button type="button" class="execution-more" data-map-cell="${esc(cellId)}" aria-expanded="${expanded}">${expanded ? 'Réduire la cellule' : `Afficher tout · ${tasks.length - 4} autre${tasks.length - 4 > 1 ? 's' : ''} tâche${tasks.length - 4 > 1 ? 's' : ''}`}</button>` : ''}
              ${!tasks.length ? '<span>Aucune tâche assignée</span>' : ''}
            </div>`;
          }).join('')}`;
      }).join('')}`;
  }

  // ---------- Jalons et chemin directeur ----------
  function renderRoadmap() {
    $('#roadmap').innerHTML = DATA.phases.map((phase) => {
      const tasks = TASKS.filter((task) => task.phase === phase.id);
      const done = tasks.filter((task) => derivedStatus(task) === 'done').length;
      const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
      const active = activePhase === phase.id;
      return `
        <button type="button" class="phase-card ${active ? 'active' : ''}" data-phase="${esc(phase.id)}" aria-pressed="${active}" aria-label="Filtrer les tâches du jalon ${esc(phase.id)}">
          <span class="phase-top"><span class="phase-id">${esc(phase.id)}</span><span class="phase-count">${done}/${tasks.length}</span></span>
          <span class="phase-title">${esc(phase.name.replace(/^J\d+\s—\s/, ''))}</span>
          <span class="phase-goal">${esc(phase.goal)}</span>
          <span class="phase-bar"><span style="width:${percent}%"></span></span>
          <span class="phase-level ${LEVELS[phase.level].cls}">${esc(LEVELS[phase.level].label)}</span>
        </button>`;
    }).join('');

    $('#challenge-order-list').innerHTML = DATA.challengeOrder.map((challenge) => `
      <li class="${challenge.id === 'C12' ? 'last' : ''}">
        <span class="c-id">${esc(challenge.id)}</span>
        <span class="c-label">${esc(challenge.label)}</span>
        <span class="c-who">${esc(challenge.who)}</span>
      </li>`).join('');
  }

  function renderCriticalPath() {
    const tasks = (DATA.criticalPath || []).map(byId).filter(Boolean);
    $('#critical-track').innerHTML = tasks.map((task, index) => `
      ${index ? '<span class="cp-connector" aria-hidden="true"></span>' : ''}
      <button type="button" class="cp-node status-${derivedStatus(task)}" data-open-task="${esc(task.id)}" title="${esc(taskLabel(task.id))}">
        <span>${esc(task.id)}</span><small>${esc(task.who)}</small>
      </button>`).join('');
  }

  // ---------- Grand schéma de réalisation ----------
  function timelineTask(task, index, sequential) {
    const status = derivedStatus(task);
    const critical = (DATA.criticalPath || []).includes(task.id);
    return `
      <button type="button" class="tl-task status-${status} ${critical ? 'critical' : ''}" data-open-task="${esc(task.id)}" title="${esc(task.title)}">
        <span class="tl-task-top">
          <span class="tl-id">${sequential ? `${index + 1}. ` : ''}${esc(task.id)}</span>
          <span class="status-pill ${status}">${esc(STATUS_LABEL[status])}</span>
        </span>
        <span class="tl-title">${esc(task.title)}</span>
        <span class="tl-who" style="--c:${memberColor(task.who)}">${esc(task.who)} · ${task.hours} h</span>
        <span class="tl-dep ${status === 'blocked' ? 'waiting' : ''}">${esc(dependencyText(task, 2))}</span>
      </button>`;
  }

  function renderTimeline() {
    const container = $('#timeline');
    const criticalOnly = $('#chrono-critical-only').checked;
    const critical = new Set(DATA.criticalPath || []);

    container.innerHTML = (DATA.timeline || []).map((block) => {
      const renderedSteps = block.steps.map((step) => {
        const tasks = step.tasks.map(byId).filter(Boolean).filter((task) => !criticalOnly || critical.has(task.id));
        if (!tasks.length) return null;
        const sequential = !step.parallel && tasks.length > 1;
        return {
          html: `
            <div class="tl-step ${step.parallel ? 'parallel' : 'serial'}">
              <div class="tl-step-label">
                <span class="tl-step-kind">${step.parallel ? 'Travaux simultanés' : (sequential ? 'Séquence imposée' : 'Point de passage')}</span>
                <strong>${esc(step.label)}</strong>
                <small>${step.parallel ? 'Ces cartes peuvent avancer en même temps.' : (sequential ? 'Réaliser les cartes dans l’ordre numéroté.' : 'Cette étape doit être franchie pour ouvrir la suite.')}</small>
              </div>
              <div class="tl-tasks">${tasks.map((task, index) => timelineTask(task, index, sequential)).join('')}</div>
            </div>`,
        };
      }).filter(Boolean);

      if (!renderedSteps.length) return '';
      const phaseTasks = TASKS.filter((task) => task.phase === block.phase);
      const done = phaseTasks.filter((task) => derivedStatus(task) === 'done').length;
      const percent = phaseTasks.length ? Math.round((done / phaseTasks.length) * 100) : 0;

      return `
        <article class="tl-block" id="tl-${esc(block.phase)}">
          <div class="tl-block-head">
            <div class="tl-phase-badge">${esc(block.phase)}</div>
            <div class="tl-block-info"><h3>${esc(block.name)}</h3><p>${esc(block.note)}</p></div>
            <div class="tl-block-progress"><span class="tl-pct">${percent}%</span><div class="progress-track"><span style="width:${percent}%"></span></div><span class="tl-count">${done}/${phaseTasks.length} tâches du jalon</span></div>
          </div>
          <div class="tl-steps">${renderedSteps.map((step, index) => `${index ? '<div class="tl-arrow" aria-hidden="true"><span>Synchronisation suivante</span></div>' : ''}${step.html}`).join('')}</div>
        </article>`;
    }).join('') || '<div class="empty-inline"><strong>Aucune étape sur le chemin directeur avec ce filtre.</strong></div>';
  }

  function renderHandoffs() {
    const relations = TASKS.filter((blocker) => !isDone(blocker.id)).map((blocker) => {
      const waiting = TASKS.filter((task) => !isDone(task.id) && task.depends.includes(blocker.id)).sort(compareTasks);
      return {
        blocker,
        waiting,
        crossCount: waiting.filter((task) => task.who !== blocker.who).length,
      };
    }).filter((relation) => relation.waiting.length).sort((a, b) => (
      b.crossCount - a.crossCount
      || b.waiting.length - a.waiting.length
      || phaseIndex(a.blocker.phase) - phaseIndex(b.blocker.phase)
      || a.blocker.id.localeCompare(b.blocker.id, 'fr', { numeric: true })
    ));

    const totalWaiting = relations.reduce((sum, relation) => sum + relation.waiting.length, 0);
    const totalCross = relations.reduce((sum, relation) => sum + relation.crossCount, 0);
    $('#handoff-summary').innerHTML = `<strong>${totalWaiting}</strong> relation${totalWaiting > 1 ? 's' : ''} d’attente directe, dont <strong>${totalCross}</strong> entre membres différents.`;

    const visible = showAllHandoffs ? relations : relations.slice(0, 6);
    $('#handoff-list').innerHTML = visible.map(({ blocker, waiting, crossCount }) => `
      <article class="handoff-card">
        <div class="handoff-source">
          <span class="handoff-label">${crossCount ? `${crossCount} attente${crossCount > 1 ? 's' : ''} chez les autres membres` : 'Attente dans la même équipe'}</span>
          <button type="button" class="task-id-link" data-open-task="${esc(blocker.id)}">${esc(blocker.id)}</button>
          <strong>${esc(blocker.title)}</strong>
          <p><span class="who-dot" style="--c:${memberColor(blocker.who)}"></span>${esc(blocker.who)} · ${esc(statusLabel(blocker))}</p>
        </div>
        <div class="handoff-targets">
          <span class="handoff-target-label">Doit être terminée pour faire avancer</span>
          ${waiting.map((task) => {
            const otherMissing = missingDeps(task).filter((id) => id !== blocker.id);
            return `<button type="button" class="handoff-target" data-open-task="${esc(task.id)}">
              <span><strong>${esc(task.id)}</strong> · ${esc(task.title)}</span>
              <small>${esc(task.who)} · ${otherMissing.length ? `attend aussi ${esc(otherMissing.join(', '))}` : 'dernier prérequis direct restant'}</small>
            </button>`;
          }).join('')}
        </div>
      </article>`).join('') || '<div class="empty-inline"><strong>Aucune attente directe.</strong><p>Tous les prérequis des tâches restantes sont terminés.</p></div>';

    const toggle = $('#handoff-toggle');
    toggle.hidden = relations.length <= 6;
    toggle.setAttribute('aria-expanded', String(showAllHandoffs));
    toggle.textContent = showAllHandoffs ? 'Réduire les attentes' : `Afficher les ${relations.length} points d’attente`;
  }

  // ---------- Filtres partagés ----------
  function filteredTasks() {
    const search = normalize($('#search').value.trim());
    const member = $('#filter-member').value;
    const level = $('#filter-level').value;
    const status = $('#filter-status').value;
    const hideDone = $('#hide-done').checked;

    return TASKS.filter((task) => {
      const currentStatus = derivedStatus(task);
      if (activePhase && task.phase !== activePhase) return false;
      if (member !== 'all' && task.who !== member) return false;
      if (level !== 'all' && task.level !== level) return false;
      if (status !== 'all' && currentStatus !== status) return false;
      if (hideDone && currentStatus === 'done') return false;
      if (search) {
        const haystack = normalize([
          task.id, task.title, task.req, task.phase, task.proof, task.criterion,
          task.reviewer, task.who, task.playbook, ...task.depends,
        ].join(' '));
        if (!haystack.includes(search)) return false;
      }
      return true;
    }).sort(compareTasks);
  }

  function statusSelect(task, compact = false) {
    const manual = getManualStatus(task.id);
    return `<label class="card-status ${compact ? 'compact' : ''}"><span>${compact ? 'Statut' : 'Changer le statut'}</span><select data-card-status="${esc(task.id)}" aria-label="Changer le statut de ${esc(task.id)}">
      <option value="todo" ${manual === 'todo' ? 'selected' : ''}>À faire</option>
      <option value="doing" ${manual === 'doing' ? 'selected' : ''}>En cours</option>
      <option value="review" ${manual === 'review' ? 'selected' : ''}>Revue</option>
      <option value="done" ${manual === 'done' ? 'selected' : ''}>Terminée</option>
    </select></label>`;
  }

  // ---------- Kanban ----------
  function kanbanCard(task) {
    const status = derivedStatus(task);
    const blocked = status === 'blocked';
    return `
      <article class="kanban-card status-${status}" draggable="true" data-task-drag="${esc(task.id)}">
        <div class="kanban-card-top">
          <button type="button" class="task-id-link" data-open-task="${esc(task.id)}">${esc(task.id)}</button>
          <span class="level-pill ${LEVELS[task.level].cls}">${esc(LEVELS[task.level].label)}</span>
          <span class="phase-pill">${esc(task.phase)}</span>
        </div>
        <button type="button" class="kanban-title" data-open-task="${esc(task.id)}">${esc(task.title)}</button>
        <p class="kanban-dep ${blocked ? 'warn' : ''}">${esc(dependencyText(task, 2))}</p>
        <div class="kanban-meta"><span><i class="avatar-mini" style="--c:${memberColor(task.who)}">${memberInitial(task.who)}</i>${esc(task.who)}</span><span>${task.hours} h</span></div>
        ${statusSelect(task, true)}
      </article>`;
  }

  function renderKanban(tasks) {
    $('#kanban-board').innerHTML = KANBAN_COLUMNS.map((column) => {
      const columnTasks = tasks.filter((task) => derivedStatus(task) === column.id);
      return `
        <section class="kanban-column status-${column.id}" ${column.dropStatus ? `data-drop-status="${column.dropStatus}"` : ''} aria-labelledby="kanban-${column.id}">
          <header class="kanban-column-head"><div><h3 id="kanban-${column.id}">${esc(column.label)}</h3><p>${esc(column.description)}</p></div><span>${columnTasks.length}</span></header>
          <div class="kanban-column-body">${columnTasks.length ? columnTasks.map(kanbanCard).join('') : '<div class="kanban-empty">Aucune carte</div>'}</div>
          ${column.dropStatus ? '<p class="kanban-drop-hint">Déposer une carte ici</p>' : '<p class="kanban-drop-hint">Statut calculé par les prérequis</p>'}
        </section>`;
    }).join('');
  }

  // ---------- Vue par membre ----------
  function memberTaskRow(task) {
    const status = derivedStatus(task);
    return `
      <article class="task-row status-${status}" data-task-id="${esc(task.id)}">
        <label class="task-check" title="Marquer comme terminée">
          <input type="checkbox" data-done="${esc(task.id)}" ${status === 'done' ? 'checked' : ''} aria-label="Marquer ${esc(task.id)} comme terminée">
          <span class="check-ui" aria-hidden="true"></span>
        </label>
        <button type="button" class="task-main" data-open-task="${esc(task.id)}">
          <span class="task-topline"><span class="task-id">${esc(task.id)}</span><span class="level-pill ${LEVELS[task.level].cls}">${esc(LEVELS[task.level].label)}</span><span class="phase-pill">${esc(task.phase)}</span><span class="status-pill ${status}">${esc(STATUS_LABEL[status])}</span></span>
          <span class="task-title">${esc(task.title)}</span>
          <span class="task-sub"><span class="dep-hint ${status === 'blocked' ? 'warn' : 'ok'}">${esc(dependencyText(task, 2))}</span><span class="reviewer">Relecteur : ${esc(task.reviewer)}</span></span>
        </button>
        ${statusSelect(task, true)}
      </article>`;
  }

  function renderMemberBoard(tasks) {
    const members = ['Louki', 'Soufiane', 'Zakaria', 'Anouar'];
    const memberFilter = $('#filter-member').value;
    $('#task-board').innerHTML = members.map((name) => {
      if (memberFilter !== 'all' && memberFilter !== name) return '';
      const member = DATA.members.find((entry) => entry.name === name);
      const memberTasks = tasks.filter((task) => task.who === name);
      const allMemberTasks = TASKS.filter((task) => task.who === name);
      const doneCount = allMemberTasks.filter((task) => derivedStatus(task) === 'done').length;
      const percent = allMemberTasks.length ? Math.round((doneCount / allMemberTasks.length) * 100) : 0;
      return `
        <section class="member-column" aria-labelledby="col-${name}">
          <header class="member-col-head">
            <div class="member-ident"><span class="avatar" style="--c:${member.color}">${memberInitial(name)}</span><div><h3 id="col-${name}">${name}</h3><p>${esc(member.role)}</p></div></div>
            <div class="member-stats"><span class="member-pct">${percent}%</span><span class="member-count">${doneCount}/${allMemberTasks.length}</span></div>
          </header>
          <div class="member-meta-line"><span>PC ${esc(member.pc)}</span><span>${esc(member.vms.join(', '))}</span></div>
          <div class="task-list">${memberTasks.length ? memberTasks.map(memberTaskRow).join('') : '<div class="col-empty">Aucune tâche avec ces filtres.</div>'}</div>
        </section>`;
    }).join('');
  }

  function renderTaskWorkspace() {
    const tasks = filteredTasks();
    const kanban = $('#kanban-board');
    const members = $('#task-board');
    kanban.hidden = taskView !== 'kanban';
    members.hidden = taskView !== 'members';
    if (taskView === 'kanban') renderKanban(tasks);
    else renderMemberBoard(tasks);

    $('#results-count').textContent = `${tasks.length} tâche${tasks.length > 1 ? 's' : ''} affichée${tasks.length > 1 ? 's' : ''}${activePhase ? ` · jalon ${activePhase}` : ''}`;
    $('#empty-state').hidden = tasks.length !== 0;
  }

  // ---------- Activité ----------
  function activityItem(entry) {
    const task = byId(entry.taskId);
    if (!task) return '';
    if (entry.type === 'comment') {
      return `<li class="activity-entry comment-entry">
        <button type="button" class="activity-task" data-open-task="${esc(task.id)}">${esc(task.id)}</button>
        <div><p><strong>${esc(task.who)}</strong> a ajouté une note d’avancement.</p><blockquote>${esc(entry.message || '')}</blockquote><time datetime="${esc(entry.at)}">${esc(formatDate(entry.at))}</time></div>
      </li>`;
    }
    return `<li class="activity-entry">
      <button type="button" class="activity-task" data-open-task="${esc(task.id)}">${esc(task.id)}</button>
      <div><p><strong>${esc(task.who)}</strong> · ${esc(task.title)}</p><p class="activity-transition"><span>${esc(STATUS_LABEL[entry.from] || entry.from)}</span><i></i><span>${esc(STATUS_LABEL[entry.to] || entry.to)}</span></p>${entry.automatic ? '<small class="activity-automatic">Dépendances recalculées automatiquement</small>' : ''}<time datetime="${esc(entry.at)}">${esc(formatDate(entry.at))}</time></div>
    </li>`;
  }

  function renderActivity() {
    const allHistory = state.history.filter((entry) => byId(entry.taskId));
    const history = allHistory.filter((entry) => activityFilter === 'all' || (entry.type || 'status') === activityFilter);
    $('#activity-count').textContent = String(history.length);
    $('#activity-list').innerHTML = history.length
      ? history.slice(0, activityLimit).map(activityItem).join('')
      : `<li class="activity-empty">${activityFilter === 'comment' ? 'Aucune note d’avancement. Ouvrez une tâche pour ajouter la première.' : 'Aucun changement enregistré. Les prochaines évolutions apparaîtront ici.'}</li>`;
    const more = $('#activity-more');
    more.hidden = history.length <= activityLimit;
    more.textContent = `Afficher davantage · ${Math.max(0, history.length - activityLimit)} restantes`;
  }

  function renderRoutines() {
    $('#routine-list').innerHTML = DATA.routines.map((routine) => `
      <div class="routine-card"><div class="routine-id">${esc(routine.id)}</div><h4>${esc(routine.title)}</h4><p><strong>Quand :</strong> ${esc(routine.when)}</p><p><strong>Critère :</strong> ${esc(routine.criterion)}</p></div>`).join('');
  }

  // ---------- Détail d’une tâche ----------
  function renderTaskDialog() {
    const task = byId(activeTaskId);
    if (!task) return;
    const status = derivedStatus(task);
    const manual = getManualStatus(task.id);
    const missing = missingDeps(task);
    const dependencies = task.depends.length ? task.depends.map((id) => {
      const dependency = byId(id);
      const done = isDone(id);
      return `<li class="${done ? 'ok' : 'wait'}"><span class="dep-state">${done ? 'Terminée' : 'À faire'}</span><button type="button" class="dep-link" data-open-task="${esc(id)}">${esc(id)}</button><span class="dep-title">${esc(dependency?.title || '')}</span><span class="dep-who">${esc(dependency?.who || '')}</span></li>`;
    }).join('') : '<li class="ok"><span class="dep-state">Prête</span><span class="dep-title">Aucun prérequis : cette tâche peut démarrer.</span></li>';

    const dependents = directDependents(task.id);
    const unlocks = dependents.length ? dependents.map((dependent) => {
      const remaining = missingDeps(dependent).filter((id) => id !== task.id);
      return `<li><button type="button" class="dep-link" data-open-task="${esc(dependent.id)}">${esc(dependent.id)}</button><span class="dep-title">${esc(dependent.title)}</span><span class="dep-who">${esc(dependent.who)}</span>${!remaining.length && !isDone(task.id) ? '<span class="unlock-hint">dernier prérequis</span>' : ''}</li>`;
    }).join('') : '<li><span class="dep-title muted">Aucune tâche ne dépend directement de celle-ci.</span></li>';

    const history = state.history.filter((entry) => entry.taskId === task.id);
    const historyHtml = history.length ? history.map((entry) => {
      if (entry.type === 'comment') {
        return `<li class="task-history-comment"><div><strong>Note d’avancement</strong><time datetime="${esc(entry.at)}">${esc(formatDate(entry.at))}</time></div><p>${esc(entry.message || '')}</p></li>`;
      }
      return `<li class="task-history-status"><span>${esc(STATUS_LABEL[entry.from] || entry.from)}</span><i></i><strong>${esc(STATUS_LABEL[entry.to] || entry.to)}</strong>${entry.automatic ? '<small>automatique</small>' : ''}<time datetime="${esc(entry.at)}">${esc(formatDate(entry.at))}</time></li>`;
    }).join('') : '<li class="muted">Aucune évolution enregistrée pour cette tâche.</li>';

    $('#dialog-content').innerHTML = `
      <div class="dialog-head">
        <div class="dialog-badges"><span class="task-id">${esc(task.id)}</span><span class="level-pill ${LEVELS[task.level].cls}">${esc(LEVELS[task.level].label)}</span><span class="phase-pill">${esc(task.phase)}</span><span class="status-pill ${status}">${esc(STATUS_LABEL[status])}</span></div>
        <h2 id="dialog-title">${esc(task.title)}</h2>
        <p class="dialog-owner"><span class="who-dot" style="--c:${memberColor(task.who)}"></span><strong>${esc(task.who)}</strong> · Relecteur : ${esc(task.reviewer)} · ${task.hours} h estimées</p>
      </div>
      ${missing.length ? `<div class="dialog-warning"><strong>Tâche actuellement bloquée.</strong> Prérequis restants : ${esc(missing.join(', '))}.</div>` : ''}
      <div class="dialog-grid">
        <div class="dialog-block"><h3>Critère d’acceptation</h3><p>${esc(task.criterion)}</p></div>
        <div class="dialog-block"><h3>Preuve attendue</h3><p class="proof">${esc(task.proof)}</p></div>
        <div class="dialog-block"><h3>Référence playbook</h3><p>${esc(task.playbook)}${task.req && task.req !== '—' ? ` · Exigence ${esc(task.req)}` : ''}</p></div>
        <div class="dialog-block"><h3>Mode de calcul</h3><p>${manual === 'todo' ? 'Le statut est déduit des dépendances : disponible ou bloquée.' : `Statut manuel : ${esc(STATUS_LABEL[manual] || manual)}.`}</p></div>
      </div>
      ${task.note ? `<div class="dialog-note"><strong>Note :</strong> ${esc(task.note)}</div>` : ''}
      <div class="dialog-deps"><div><h3>Prérequis</h3><ul class="dep-list">${dependencies}</ul></div><div><h3>Tâches qui en dépendent</h3><ul class="dep-list">${unlocks}</ul></div></div>
      <div class="dialog-history">
        <div class="dialog-section-heading"><div><p class="mini-label">SUIVI DE L’ACTIVITÉ</p><h3>Évolution de la tâche</h3></div><span>${history.length} événement${history.length > 1 ? 's' : ''}</span></div>
        <form class="task-comment-form" id="task-comment-form" data-comment-task="${esc(task.id)}">
          <label for="task-comment">Ajouter une note d’avancement</label>
          <textarea id="task-comment" name="comment" rows="3" maxlength="2000" placeholder="Avancement, décision, difficulté, prochaine action…" required></textarea>
          <div><small>Visible dans cette tâche et dans l’activité récente · Ctrl + Entrée pour publier</small><button type="submit" class="button button-small button-primary">Ajouter la note</button></div>
        </form>
        <ol class="task-history-list">${historyHtml}</ol>
      </div>
      <div class="dialog-footer"><div class="dialog-status-controls">
        <button type="button" class="button button-small ${manual === 'doing' ? 'button-primary' : 'button-outline'}" data-set-status="${esc(task.id)}" data-status="doing" aria-pressed="${manual === 'doing'}">En cours</button>
        <button type="button" class="button button-small ${manual === 'review' ? 'button-primary' : 'button-outline'}" data-set-status="${esc(task.id)}" data-status="review" aria-pressed="${manual === 'review'}">Revue</button>
        <button type="button" class="button button-small ${manual === 'done' ? 'button-primary' : 'button-outline'}" data-set-status="${esc(task.id)}" data-status="done" aria-pressed="${manual === 'done'}">Terminée</button>
        <button type="button" class="button button-small ${manual === 'todo' ? 'button-primary' : 'button-outline'}" data-set-status="${esc(task.id)}" data-status="todo" aria-pressed="${manual === 'todo'}">Statut automatique</button>
      </div></div>`;
  }

  function openTask(id) {
    if (!byId(id)) return;
    activeTaskId = id;
    renderTaskDialog();
    const dialog = $('#task-dialog');
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    $('.dialog-shell', dialog).scrollTop = 0;
  }

  function closeDialog() {
    const dialog = $('#task-dialog');
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    activeTaskId = null;
  }

  // ---------- Événements ----------
  function clearDragState() {
    draggedTaskId = null;
    $$('.kanban-card.dragging').forEach((card) => card.classList.remove('dragging'));
    $$('.kanban-column.drag-over').forEach((column) => column.classList.remove('drag-over'));
  }

  function bindEvents() {
    $$('.member-tabs button').forEach((button) => {
      button.addEventListener('click', () => {
        $$('.member-tabs button').forEach((candidate) => {
          candidate.classList.toggle('active', candidate === button);
          candidate.setAttribute('aria-pressed', String(candidate === button));
        });
        priorityMember = button.dataset.priorityMember;
        renderPriorities();
      });
    });

    $$('.arch-tabs button').forEach((button) => {
      button.addEventListener('click', () => {
        $$('.arch-tabs button').forEach((candidate) => {
          candidate.classList.toggle('active', candidate === button);
          candidate.setAttribute('aria-pressed', String(candidate === button));
        });
        $$('.arch-panel').forEach((panel) => { panel.hidden = panel.dataset.archPanel !== button.dataset.archView; });
      });
    });

    $$('.view-switch button').forEach((button) => {
      button.addEventListener('click', () => {
        taskView = button.dataset.taskView;
        $$('.view-switch button').forEach((candidate) => {
          candidate.classList.toggle('active', candidate === button);
          candidate.setAttribute('aria-pressed', String(candidate === button));
        });
        renderTaskWorkspace();
      });
    });

    $('#search').addEventListener('input', () => {
      window.cancelAnimationFrame(searchFrame);
      searchFrame = window.requestAnimationFrame(renderTaskWorkspace);
    });
    ['filter-member', 'filter-level', 'filter-status', 'hide-done'].forEach((id) => {
      $(`#${id}`).addEventListener('change', renderTaskWorkspace);
    });

    $('#clear-filters').addEventListener('click', () => {
      $('#search').value = '';
      $('#filter-member').value = 'all';
      $('#filter-level').value = 'all';
      $('#filter-status').value = 'all';
      $('#hide-done').checked = false;
      activePhase = null;
      renderRoadmap();
      renderTaskWorkspace();
    });

    $('#chrono-critical-only').addEventListener('change', renderTimeline);
    $('#handoff-toggle').addEventListener('click', () => {
      showAllHandoffs = !showAllHandoffs;
      renderHandoffs();
    });
    $('#activity-more').addEventListener('click', () => {
      activityLimit += 12;
      renderActivity();
    });

    document.addEventListener('click', (event) => {
      const mapCellButton = event.target.closest('[data-map-cell]');
      if (mapCellButton) {
        const cellId = mapCellButton.dataset.mapCell;
        if (expandedMapCells.has(cellId)) expandedMapCells.delete(cellId);
        else expandedMapCells.add(cellId);
        renderExecutionMap();
        return;
      }

      const timelineTarget = event.target.closest('[data-timeline-target]');
      if (timelineTarget) {
        const target = $(`#tl-${timelineTarget.dataset.timelineTarget}`);
        target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        return;
      }

      const activityButton = event.target.closest('[data-activity-filter]');
      if (activityButton) {
        activityFilter = activityButton.dataset.activityFilter;
        activityLimit = 12;
        $$('[data-activity-filter]').forEach((candidate) => {
          candidate.classList.toggle('active', candidate === activityButton);
          candidate.setAttribute('aria-pressed', String(candidate === activityButton));
        });
        renderActivity();
        return;
      }

      const phaseButton = event.target.closest('[data-phase]');
      if (phaseButton) {
        const id = phaseButton.dataset.phase;
        activePhase = activePhase === id ? null : id;
        renderRoadmap();
        renderTaskWorkspace();
        $('#taches').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      const open = event.target.closest('[data-open-task]');
      if (open) {
        event.preventDefault();
        openTask(open.dataset.openTask);
        return;
      }

      const setStatus = event.target.closest('[data-set-status]');
      if (setStatus) {
        setManualStatus(setStatus.dataset.setStatus, setStatus.dataset.status);
        return;
      }

      if (event.target.closest('#dialog-close') || event.target === $('#task-dialog')) closeDialog();
    });

    document.addEventListener('change', (event) => {
      const statusControl = event.target.closest('[data-card-status]');
      if (statusControl) {
        setManualStatus(statusControl.dataset.cardStatus, statusControl.value);
        return;
      }
      const checkbox = event.target.closest('[data-done]');
      if (checkbox) setManualStatus(checkbox.dataset.done, checkbox.checked ? 'done' : 'todo');
    });

    document.addEventListener('submit', (event) => {
      const form = event.target.closest('[data-comment-task]');
      if (!form) return;
      event.preventDefault();
      const textarea = $('textarea', form);
      addTaskComment(form.dataset.commentTask, textarea?.value || '');
    });

    document.addEventListener('keydown', (event) => {
      if (event.target.id === 'task-comment' && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        event.target.closest('form')?.requestSubmit();
      }
    });

    document.addEventListener('dragstart', (event) => {
      const card = event.target.closest('[data-task-drag]');
      if (!card || !event.dataTransfer) return;
      draggedTaskId = card.dataset.taskDrag;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', draggedTaskId);
      window.requestAnimationFrame(() => card.classList.add('dragging'));
    });
    document.addEventListener('dragend', clearDragState);
    document.addEventListener('dragover', (event) => {
      const column = event.target.closest('[data-drop-status]');
      if (!column || !draggedTaskId) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      $$('.kanban-column.drag-over').forEach((candidate) => candidate.classList.toggle('drag-over', candidate === column));
      column.classList.add('drag-over');
    });
    document.addEventListener('drop', (event) => {
      const column = event.target.closest('[data-drop-status]');
      if (!column || !draggedTaskId) return;
      event.preventDefault();
      const id = draggedTaskId;
      const status = column.dataset.dropStatus;
      clearDragState();
      setManualStatus(id, status);
    });

    $('#task-dialog').addEventListener('close', () => { activeTaskId = null; });
    $('#reset-progress').addEventListener('click', () => {
      if (!window.confirm('Réinitialiser les statuts et tout l’historique enregistré sur cet appareil ?')) return;
      state = { tasks: {}, history: [] };
      saveState();
      renderAll();
      showToast('Suivi réinitialisé');
    });
  }

  function renderAll() {
    renderStats();
    renderPriorities();
    renderExecutionMap();
    renderRoadmap();
    renderCriticalPath();
    renderTimeline();
    renderHandoffs();
    renderTaskWorkspace();
    renderActivity();
    if (activeTaskId && $('#task-dialog').open) renderTaskDialog();
  }

  function mountArchitectures() {
    $$('[data-architecture-mount]').forEach((mount) => {
      mount.innerHTML = architectureMarkup(mount.dataset.architectureMount);
    });
    bindArchitectureControls(document);
  }

  function updateActiveNavigation() {
    const links = $$('.nav-links a[href^="#"]');
    if (!links.length) return;
    let activeId = '';
    for (const link of links) {
      const section = $(link.getAttribute('href'));
      if (section && section.getBoundingClientRect().top <= 180) activeId = section.id;
    }
    links.forEach((link) => {
      const active = link.getAttribute('href') === `#${activeId}`;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function init() {
    const modelErrors = validateModel();
    if (modelErrors.length) console.warn('Modèle de pilotage :', modelErrors);
    mountArchitectures();
    renderAll();
    renderRoutines();
    bindEvents();
    updateActiveNavigation();
    window.addEventListener('scroll', () => {
      if (navigationFrame) return;
      navigationFrame = window.requestAnimationFrame(() => {
        navigationFrame = null;
        updateActiveNavigation();
      });
    }, { passive: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
