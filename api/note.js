import {
  getQuery,
  getVault,
  methodNotAllowed,
  publicNote,
  resolveNoteId,
  sendJson,
} from './_lib/vault.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res);

  const requested = getQuery(req, 'path').slice(0, 300);
  if (!requested) {
    return sendJson(res, 400, { error: 'Paramètre « path » requis.' });
  }

  try {
    const vault = await getVault();
    const id = resolveNoteId(vault, requested);
    if (!id) return sendJson(res, 404, { error: 'Note introuvable.' });

    const note = vault.notes.find((entry) => entry.id === id);
    sendJson(
      res,
      200,
      { ...publicNote(note), content: note.content, raw: note.raw },
      'public, s-maxage=3600, stale-while-revalidate=86400',
    );
  } catch (error) {
    console.error('api/note:', error);
    sendJson(res, 500, { error: 'Impossible d’ouvrir cette note pour le moment.' });
  }
}
