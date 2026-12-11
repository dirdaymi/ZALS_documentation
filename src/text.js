const PICTOGRAPH = /\p{Extended_Pictographic}(?:\uFE0E|\uFE0F)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0E|\uFE0F)?)*[ \t]?/gu;
const STATUS_SYMBOLS = /[✅✔️❌☐⛔⚠️📸💾][ \t]?/gu;

/**
 * Nettoie uniquement le texte présenté dans l’interface.
 * Les fichiers Markdown du coffre restent inchangés.
 */
export function stripEmojis(value = '') {
  return String(value)
    .replace(/\|\s*✅\s*(?=\|)/g, '| Oui ')
    .replace(/\|\s*✔️?\s*(?=\|)/g, '| Validé ')
    .replace(/\|\s*❌\s*(?=\|)/g, '| Non ')
    .replace(/\|\s*☐\s*(?=\|)/g, '| À faire ')
    .replace(STATUS_SYMBOLS, '')
    .replace(PICTOGRAPH, '')
    .replace(/[\u200D\uFE0E\uFE0F]/g, '');
}
