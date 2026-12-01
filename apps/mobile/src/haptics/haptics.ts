/** Haptics map (spec §9.12), gated by the Settings toggle. */

import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

let enabled = true;

export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

export const haptics = {
  /** Card pick. */
  selection(): void {
    if (!enabled || Platform.OS === 'web') return;
    Haptics.selectionAsync().catch(() => undefined);
  },
  /** Card play (own), button taps. */
  buttonTap(): void {
    if (!enabled || Platform.OS === 'web') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  /** Your turn starts. */
  turnStart(): void {
    if (!enabled || Platform.OS === 'web') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  },
  /** Penalty received / invalid move. */
  warning(): void {
    if (!enabled || Platform.OS === 'web') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  },
  error(): void {
    if (!enabled || Platform.OS === 'web') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
  },
  /** Win: success + a quick light/medium/heavy sequence. */
  win(): void {
    if (!enabled || Platform.OS === 'web') return;
    const fire = (style: Haptics.ImpactFeedbackStyle): void => {
      void Haptics.impactAsync(style).catch(() => undefined);
    };
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setTimeout(() => fire(Haptics.ImpactFeedbackStyle.Medium), 120);
    setTimeout(() => fire(Haptics.ImpactFeedbackStyle.Heavy), 260);
  },
};
