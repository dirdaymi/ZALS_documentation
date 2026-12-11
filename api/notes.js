import { getVault, methodNotAllowed, publicNote, sendJson } from './_lib/vault.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res);

  try {
    const vault = await getVault();
    sendJson(
      res,
      200,
      {
        name: vault.name,
        count: vault.count,
        notes: vault.notes.map(publicNote),
      },
      'public, s-maxage=3600, stale-while-revalidate=86400',
    );
  } catch (error) {
    console.error('api/notes:', error);
    sendJson(res, 500, { error: 'Impossible de lire le coffre pour le moment.' });
  }
}
