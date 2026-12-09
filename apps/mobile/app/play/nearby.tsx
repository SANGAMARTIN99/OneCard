/** Play Nearby (§8, §9.10.5): Android-only in v1 with 3-ring radar pulse; iOS shows disabled state. */

import type React from 'react';
import { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import Button from '../../src/ui/components/Button';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import { useMotionConfig } from '../../src/ui/motion/useMotion';
import { haptics } from '../../src/haptics/haptics';

function RadarRing({ delayMs }: { delayMs: number }): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      progress.value = 0.5;
      return;
    }
    progress.value = withDelay(
      delayMs,
      withRepeat(withTiming(1, { duration: 2100, easing: Easing.out(Easing.quad) }), -1, false),
    );
  }, [delayMs, reduced, progress]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.35 + progress.value * 0.85 }],
    opacity: reduced ? 0.35 : (1 - progress.value) * 0.65,
  }));

  return <Animated.View style={[styles.ring, animStyle]} />;
}

export default function PlayNearbyScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const iosDisabled = Platform.OS === 'ios';

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('nearby.title')}</Text>
          <Text style={styles.subtitle}>{t('nearby.subtitle')}</Text>
          {iosDisabled ? (
            <Panel style={styles.panel} gradient>
              <Text style={styles.iosText}>{t('nearby.iosDisabled')}</Text>
            </Panel>
          ) : (
            <>
              {/* Permission primer (§9.6.14) before the Android prompt. */}
              <Panel style={styles.panel} gradient accent="gold">
                <Text style={styles.permissionTitle}>{t('nearby.permissionTitle')}</Text>
                <Text style={styles.permissionBody}>{t('nearby.permissionBody')}</Text>
              </Panel>
              <Panel style={styles.panel} gradient>
                <Text style={styles.scanning}>{t('nearby.scanning')}</Text>
                <View style={styles.radarBox}>
                  <RadarRing delayMs={0} />
                  <RadarRing delayMs={700} />
                  <RadarRing delayMs={1400} />
                  <View style={styles.radarCore} />
                </View>
                <Button label={t('nearby.hostTable')} variant="secondary" onPress={() => haptics.buttonTap()} full />
              </Panel>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  subtitle: { ...typeScale.body, color: colors.textSecondary, textAlign: 'center' },
  panel: { padding: spacing.xl, gap: spacing.md, alignItems: 'center' },
  permissionTitle: { ...typeScale.heading, color: colors.gold, textAlign: 'center' },
  permissionBody: { ...typeScale.body, color: colors.textSecondary, textAlign: 'center' },
  scanning: { ...typeScale.label, color: colors.textSecondary },
  radarBox: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.xs },
  ring: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
    borderColor: colors.emerald,
  },
  radarCore: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.emerald,
    shadowColor: colors.emerald,
    shadowOpacity: 0.8,
    shadowRadius: 8,
  },
  iosText: { ...typeScale.body, color: colors.textSecondary, textAlign: 'center' },
});
