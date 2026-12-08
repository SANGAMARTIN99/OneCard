/** Rules / How to Play (§9.10.10): searchable illustrated reference for Switch & Crazy Eights. */

import type React from 'react';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '../../src/theme/colors';
import { radii, spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import PlayingCard, { powerHintFor } from '../../src/ui/components/PlayingCard';

const SWITCH_CARDS = [
  { suit: 'H', rank: '2', ruleKey: 'two' },
  { suit: 'S', rank: '3', ruleKey: 'three' },
  { suit: 'C', rank: 'A', ruleKey: 'ace' },
  { suit: 'D', rank: 'J', ruleKey: 'jack' },
  { suit: 'H', rank: 'K', ruleKey: 'king' },
  { suit: 'S', rank: 'Q', ruleKey: 'question' },
  { suit: 'H', rank: '8', ruleKey: 'question' },
] as const;

export default function RulesScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();

  const filteredSwitch = SWITCH_CARDS.filter((entry) => {
    if (!needle) return true;
    const text = `${entry.rank} ${t(`rules.${entry.ruleKey}` as never)}`.toLowerCase();
    return text.includes(needle);
  });

  const showCrazy8 =
    !needle ||
    t('rules.crazy8Title').toLowerCase().includes(needle) ||
    t('rules.crazy8Wild').toLowerCase().includes(needle) ||
    t('rules.crazy8Draw').toLowerCase().includes(needle) ||
    needle.includes('8');

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t('rules.title')}</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('rules.searchPlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.search}
            accessibilityLabel={t('rules.searchPlaceholder')}
          />

          <Panel style={styles.panel} gradient>
            <Text style={styles.sectionTitle}>{t('rules.switchTitle')}</Text>
            <Text style={styles.body}>{t('rules.match')}</Text>
          </Panel>

          <View style={styles.grid}>
            {filteredSwitch.map((entry) => (
              <Panel key={`${entry.suit}-${entry.rank}`} style={styles.cardPanel} gradient>
                <PlayingCard
                  card={{ id: `rules-${entry.suit}-${entry.rank}`, suit: entry.suit, rank: entry.rank }}
                  width={64}
                  powerHint={powerHintFor({ id: '', suit: entry.suit, rank: entry.rank }, 'switch')}
                />
                <Text style={styles.cardRule}>{t(`rules.${entry.ruleKey}` as never)}</Text>
              </Panel>
            ))}
          </View>

          <Panel style={styles.panel}>
            <Text style={styles.body}>• {t('rules.stacking')}</Text>
            <Text style={styles.body}>• {t('rules.oneCardRule')}</Text>
            <Text style={styles.body}>• {t('rules.finishPlain')}</Text>
          </Panel>

          {showCrazy8 && (
            <Panel style={styles.panel} gradient>
              <Text style={styles.sectionTitle}>{t('rules.crazy8Title')}</Text>
              <View style={styles.c8Row}>
                <PlayingCard
                  card={{ id: 'rules-c8-8S', suit: 'S', rank: '8' }}
                  width={64}
                  powerHint={powerHintFor({ id: '', suit: 'S', rank: '8' }, 'crazy8')}
                />
                <View style={styles.c8Copy}>
                  <Text style={styles.body}>• {t('rules.crazy8Wild')}</Text>
                  <Text style={styles.body}>• {t('rules.crazy8Draw')}</Text>
                </View>
              </View>
            </Panel>
          )}
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg, paddingBottom: spacing.xxxl },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  search: {
    minHeight: 48,
    backgroundColor: 'rgba(17, 27, 48, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    ...typeScale.body,
  },
  panel: { padding: spacing.lg },
  sectionTitle: { ...typeScale.heading, color: colors.gold, marginBottom: spacing.sm },
  body: { ...typeScale.body, color: colors.textSecondary, marginBottom: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: 'center' },
  cardPanel: { padding: spacing.md, alignItems: 'center', gap: spacing.sm, width: 150 },
  cardRule: { ...typeScale.caption, color: colors.textSecondary, textAlign: 'center' },
  c8Row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs },
  c8Copy: { flex: 1 },
});
