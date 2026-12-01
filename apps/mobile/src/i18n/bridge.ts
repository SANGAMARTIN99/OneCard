/** Bridges between app settings and i18n / sound / haptics side effects. */

import i18n from './index';
import type { Language } from './index';
import { setVolumes } from '../audio/SoundManager';

export function setStoredLanguage(language: Language | null): void {
  void i18n.changeLanguage(language ?? (i18n.language === 'sw' ? 'sw' : 'en'));
}

export function setVolumesHook(opts: { cards?: boolean; ui?: boolean; music?: boolean }): void {
  setVolumes(opts);
}
