/** Profile & Stats (§9.10.12): avatar frame, stats, streaks, and achievements gallery. */

import type React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '../../src/theme/colors';
import { radii, spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import { levelForXpLocal, loadProfile, useSettings } from '../../src/services/storage';
import { ACHIEVEMENTS } from '../../src/services/achievements';
import Avatar from '../../src/ui/components/Avatar';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import { haptics } from '../../src/haptics/haptics';

export default function ProfileScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = loadProfile();
  const settings = useSettings();
  const level = levelForXpLocal(profile?.xp ?? 0);
  const games = profile?.gamesPlayed ?? 0;
  const wins = profile?.gamesWon ?? 0;
  const winRate = games > 0 ? Math.round((wins / games) * 100) : 0;
  const unlocked = new Set(profile?.unlockedAchievements ?? []);

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.topActions}>
            <View style={{ width: 40 }} />
            <Text style={styles.screenTitle}>{t('profile.title')}</Text>
            <Pressable
              onPress={() => {
                haptics.buttonTap();
                router.push('/(tabs)/settings');
              }}
              style={styles.gearBtn}
              accessibilityRole="button"
              accessibilityLabel={t('settings.title')}
            >
              <Text style={styles.gearIcon} allowFontScaling={false}>
                ⚙
              </Text>
            </Pressable>
          </View>

          <View style={styles.header}>
            <Avatar
              name={profile?.name ?? 'You'}
              avatarId={profile?.avatarId}
              size={72}
              frame={settings.equippedAvatarFrame}
            />
            <Text style={styles.name}>{profile?.name ?? 'You'}</Text>
            <Text style={styles.level}>{t('home.level', { level })}</Text>
          </View>

          <Panel style={styles.stats} gradient accent="gold">
            <View style={styles.statRow}>
              <Stat label={t('profile.games')} value={games} />
              <Stat label={t('profile.wins')} value={wins} />
              <Stat label={t('profile.winRate')} value={`${winRate}%`} />
            </View>
            <View style={styles.statRow}>
              <Stat label={t('profile.streak')} value={profile?.streak ?? 0} />
              <Stat label={t('profile.bestStreak')} value={profile?.bestStreak ?? profile?.streak ?? 0} />
              <Stat label={t('profile.fastestWin')} value={profile?.fastestWinTurns ? `${profile.fastestWinTurns}` : '—'} />
            </View>
            <View style={styles.statRow}>
              <Stat label={t('profile.cardsPlayed')} value={profile?.cardsPlayed ?? 0} />
              <Stat label="XP" value={profile?.xp ?? 0} />
              <Stat label={t('profile.coins')} value={profile?.coins ?? 0} />
            </View>
          </Panel>

          <Text style={styles.sectionTitle}>
            {t('profile.achievements')} ({unlocked.size}/{ACHIEVEMENTS.length})
          </Text>
          <View style={styles.badgeGrid}>
            {ACHIEVEMENTS.map((item) => {
              const isUnlocked = unlocked.has(item.id);
              return (
                <Panel key={item.id} style={[styles.badgeCard, !isUnlocked && styles.badgeLocked]} accent={isUnlocked ? 'gold' : 'none'}>
                  <Text style={styles.badgeIcon} allowFontScaling={false}>
                    {item.icon}
                  </Text>
                  <Text style={styles.badgeName}>{t(item.titleKey as never)}</Text>
                  <Text style={styles.badgeDesc}>{t(item.descKey as never)}</Text>
                </Panel>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

function Stat({ label, value }: { label: string; value: string | number }): React.JSX.Element {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} allowFontScaling={false}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg, paddingBottom: spacing.xxxl },
  topActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md },
  screenTitle: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display },
  gearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  gearIcon: { color: colors.textSecondary, fontSize: 18 },
  header: { alignItems: 'center', gap: spacing.sm },
  name: { ...typeScale.heading, color: colors.textPrimary, fontFamily: fontFamilies.display },
  level: { ...typeScale.label, color: colors.gold },
  stats: { padding: spacing.lg, gap: spacing.lg },
  statRow: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', minWidth: 84 },
  statValue: { ...typeScale.heading, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  statLabel: { ...typeScale.caption, color: colors.textMuted, textAlign: 'center' },
  sectionTitle: { ...typeScale.label, color: colors.gold, marginTop: spacing.sm },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  badgeCard: { width: '47%', padding: spacing.md, alignItems: 'center', gap: spacing.xs, borderRadius: radii.md },
  badgeLocked: { opacity: 0.42 },
  badgeIcon: { fontSize: 26 },
  badgeName: { ...typeScale.caption, color: colors.textPrimary, fontFamily: fontFamilies.bodySemiBold, textAlign: 'center' },
  badgeDesc: { ...typeScale.caption, color: colors.textMuted, textAlign: 'center' },
});
