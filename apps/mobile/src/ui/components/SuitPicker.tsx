/** SuitPicker (spec §9.9): bottom sheet with four staggered circular suit tiles + 8s auto-select timeout. */

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { Suit } from '@onecard/engine';
import { SUITS } from '@onecard/engine';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import SuitIcon from './SuitIcon';
import { haptics } from '../../haptics/haptics';
import { useMotionConfig } from '../motion/useMotion';

const TIMEOUT_SECONDS = 8;

export interface SuitPickerProps {
  visible: boolean;
  /** Suit counts in the player's hand — powers the "★ most cards" hint. */
  handCounts?: Partial<Record<Suit, number>>;
  onSelect: (suit: Suit) => void;
  onCancel?: () => void;
}

export default function SuitPicker({ visible, handCounts = {}, onSelect, onCancel }: SuitPickerProps): React.JSX.Element {
  const { t } = useTranslation();
  const { reduced } = useMotionConfig();
  const [secondsLeft, setSecondsLeft] = useState(TIMEOUT_SECONDS);
  const best = SUITS.reduce((a, b) => ((handCounts[b] ?? 0) > (handCounts[a] ?? 0) ? b : a), 'S' as Suit);
  const hasCounts = Object.values(handCounts).some((count) => (count ?? 0) > 0);

  const bestRef = useRef<Suit>(best);
  const onSelectRef = useRef(onSelect);
  bestRef.current = best;
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!visible) {
      setSecondsLeft(TIMEOUT_SECONDS);
      return;
    }
    setSecondsLeft(TIMEOUT_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          haptics.selection();
          onSelectRef.current(bestRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>{t('table.chooseSuit')}</Text>
            <Text style={styles.timer} allowFontScaling={false}>
              {secondsLeft}s
            </Text>
          </View>
          <View style={styles.row}>
            {SUITS.map((suit, index) => {
              const isBest = hasCounts && suit === best && (handCounts[suit] ?? 0) > 0;
              return (
                <Animated.View
                  key={suit}
                  entering={
                    reduced
                      ? FadeIn.duration(140)
                      : ZoomIn.delay(index * 45).springify().damping(14)
                  }
                >
                  <Pressable
                    style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
                    onPress={() => {
                      haptics.selection();
                      onSelect(suit);
                    }}
                    accessibilityLabel={`${t('table.chooseSuit')} ${suit}${isBest ? `, ${t('table.mostCards')}` : ''}`}
                  >
                    <View style={[styles.tileInner, isBest && styles.tileBest]}>
                      <SuitIcon suit={suit} size={34} fourColor />
                    </View>
                    {isBest ? <Text style={styles.star}>★</Text> : null}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          {hasCounts && <Text style={styles.hint}>★ {t('table.mostCards')}</Text>}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5, 9, 18, 0.72)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: 'rgba(24, 37, 63, 0.96)',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.xxl,
    paddingBottom: spacing.xxxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', marginBottom: spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.xl },
  title: { ...typeScale.heading, color: colors.textPrimary, textAlign: 'center', fontFamily: fontFamilies.bodySemiBold },
  timer: {
    ...typeScale.caption,
    color: colors.gold,
    backgroundColor: 'rgba(232,184,74,0.14)',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    fontVariant: ['tabular-nums'],
  },
  row: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
  tile: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  tilePressed: { transform: [{ scale: 1.12 }] },
  tileInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17, 27, 48, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  tileBest: {
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  star: { position: 'absolute', top: -4, right: 2, color: colors.gold, fontSize: 16, fontWeight: '700' },
  hint: { ...typeScale.caption, color: colors.goldSoft, textAlign: 'center', marginTop: spacing.md },
});
