/**
 * LabTouch — Language helper
 * Supports English (lang/en.js) and Tamil (lang/ta.js) with local preference.
 */

import { en } from '../lang/en.js';
import { ta } from '../lang/ta.js';

const STORAGE_LANG = 'labtouch_ui_lang';

const LANGS = {
  en,
  ta,
};

export function getCurrentLangCode() {
  try {
    const saved = localStorage.getItem(STORAGE_LANG);
    return saved === 'ta' ? 'ta' : 'en';
  } catch {
    return 'en';
  }
}

export function setCurrentLangCode(code) {
  const safe = code === 'ta' ? 'ta' : 'en';
  try {
    localStorage.setItem(STORAGE_LANG, safe);
  } catch {
    // Ignore storage restrictions
  }
  return safe;
}

export function getLang(code) {
  const active = code || getCurrentLangCode();
  document.documentElement.lang = active;
  return LANGS[active] || en;
}
