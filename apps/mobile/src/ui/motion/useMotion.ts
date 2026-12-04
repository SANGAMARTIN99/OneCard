/** Motion preference hook combining OS Reduce Motion + in-app settings (§9.5, §9.14). */

import { useReducedMotion } from 'react-native-reanimated';
import { motion } from '../../theme/motion';
import { useSettings } from '../../services/storage';

export interface MotionConfig {
  reduced: boolean;
  lite: boolean;
  cardSpring: typeof motion.spring.card;
  bounceSpring: typeof motion.spring.bounce;
  gentleSpring: typeof motion.spring.gentle;
  duration: typeof motion.duration;
}

export function useMotionConfig(): MotionConfig {
  const osReduced = useReducedMotion();
  const appReduced = useSettings((s) => s.reduceMotion);
  const dataSaver = useSettings((s) => s.dataSaver);
  const reduced = Boolean(osReduced || appReduced);
  const lite = Boolean(reduced || dataSaver);

  return {
    reduced,
    lite,
    cardSpring: motion.spring.card,
    bounceSpring: motion.spring.bounce,
    gentleSpring: motion.spring.gentle,
    duration: motion.duration,
  };
}
