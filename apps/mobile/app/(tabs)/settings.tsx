/** Settings (§9.10.13): sound, haptics, card deck style, suits, language, emotes, about. */

import type React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { APP_NAME } from '@onecard/engine';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import { useSettings, type Settings } from '../../src/services/storage';
import { setHapticsEnabled } from '../../src/haptics/haptics';
import { setStoredLanguage } from '../../src/i18n/index';
import Button from '../../src/ui/components/Button';
import { SegmentedControl, Toggle } from '../../src/ui/components/Controls';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';

export default function SettingsScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const settings = useSettings();
  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void => {
    useSettings.getState().set(key, value);
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('settings.title')}</Text>
          <Panel style={styles.panel} gradient>
            <Toggle label={t('settings.sound')} value={settings.sound} onValueChange={(v) => set('sound', v)} />
            <Toggle label={t('settings.music')} value={settings.music} onValueChange={(v) => set('music', v)} />
            <Toggle
              label={t('settings.haptics')}
              value={settings.haptics}
              onValueChange={(v) => {
                set('haptics', v);
                setHapticsEnabled(v);
              }}
            />
          </Panel>
          <Panel style={styles.panel} gradient>
            <SegmentedControl
              label={t('settings.cardStyle')}
              value={settings.cardStyle}
              options={[
                { value: 'artisan' as const, label: t('settings.artisanDeck') },
                { value: 'lounge' as const, label: t('settings.loungeDeck') },
              ]}
              onChange={(v) => set('cardStyle', v)}
            />
            <SegmentedControl
              label={t('settings.playStyle')}
              value={settings.playStyle}
              options={[
                { value: 'tap' as const, label: t('settings.tap') },
                { value: 'drag' as const, label: t('settings.drag') },
                { value: 'both' as const, label: t('settings.both') },
              ]}
              onChange={(v) => set('playStyle', v)}
            />
            <SegmentedControl
              label={t('settings.language')}
              value={settings.language ?? 'en'}
              options={[
                { value: 'en' as const, label: t('settings.english') },
                { value: 'sw' as const, label: t('settings.swahili') },
              ]}
              onChange={(v) => {
                set('language', v);
                setStoredLanguage(v);
              }}
            />
          </Panel>
          <Panel style={styles.panel} gradient>
            <Toggle
              label={t('settings.fourColor')}
              hint={t('settings.fourColorHint')}
              value={settings.fourColorSuits}
              onValueChange={(v) => set('fourColorSuits', v)}
            />
            <Toggle label={t('settings.largeCards')} value={settings.largeCards} onValueChange={(v) => set('largeCards', v)} />
            <Toggle label={t('settings.powerHints')} value={settings.powerHints} onValueChange={(v) => set('powerHints', v)} />
            <Toggle label={t('settings.tapToConfirm')} value={settings.tapToConfirm} onValueChange={(v) => set('tapToConfirm', v)} />
            <Toggle label={t('settings.muteEmotes')} value={settings.muteEmotes} onValueChange={(v) => set('muteEmotes', v)} />
            <Toggle label={t('settings.reduceMotion')} value={settings.reduceMotion} onValueChange={(v) => set('reduceMotion', v)} />
            <Toggle label={t('settings.dataSaver')} value={settings.dataSaver} onValueChange={(v) => set('dataSaver', v)} />
          </Panel>
          <Panel style={styles.about}>
            <Text style={styles.aboutTitle}>
              {APP_NAME} · v0.1.0
            </Text>
            <Text style={styles.aboutBody}>{t('settings.aboutBody')}</Text>
            <Button
              label={t('settings.replayOnboarding')}
              variant="ghost"
              compact
              onPress={() => router.push('/onboarding')}
            />
          </Panel>
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg, paddingBottom: spacing.xxxl },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  panel: { padding: spacing.md },
  about: { padding: spacing.lg, alignItems: 'center', gap: spacing.sm },
  aboutTitle: { ...typeScale.label, color: colors.gold },
  aboutBody: { ...typeScale.caption, color: colors.textMuted, textAlign: 'center' },
});
