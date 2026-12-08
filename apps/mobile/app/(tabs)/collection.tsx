/** Collection (§9.10.11): interactive card styles, card backs, table themes, avatar frames. */

import type React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors, TABLE_THEMES, type CosmeticRarity } from '../../src/theme/colors';
import { radii, spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import {
  levelForXpLocal,
  loadProfile,
  useSettings,
  type AvatarFrameId,
  type CardBackId,
  type CardStyle,
} from '../../src/services/storage';
import Avatar from '../../src/ui/components/Avatar';
import CardBack from '../../src/ui/components/CardBack';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import PlayingCard from '../../src/ui/components/PlayingCard';
import { haptics } from '../../src/haptics/haptics';

const DECK_STYLES: ReadonlyArray<{ id: CardStyle; labelKey: string; descKey: string; sample: { rank: 'Q' | 'A'; suit: 'H' | 'S' } }> = [
  { id: 'artisan', labelKey: 'collection.styleArtisan', descKey: 'collection.styleArtisanDesc', sample: { rank: 'Q', suit: 'H' } },
  { id: 'lounge', labelKey: 'collection.styleLounge', descKey: 'collection.styleLoungeDesc', sample: { rank: 'A', suit: 'S' } },
];

const BACKS: ReadonlyArray<{ design: CardBackId; name: string; unlock: number; rarity: CosmeticRarity }> = [
  { design: 'kente', name: 'Kente Gold', unlock: 1, rarity: 'common' },
  { design: 'classic', name: 'Lounge Navy', unlock: 1, rarity: 'common' },
  { design: 'lattice', name: 'Midnight Rosette', unlock: 5, rarity: 'rare' },
  { design: 'royal', name: 'Royal Gold', unlock: 8, rarity: 'rare' },
  { design: 'ruby', name: 'Ruby Velvet', unlock: 12, rarity: 'epic' },
  { design: 'safari', name: 'Safari Emerald', unlock: 14, rarity: 'epic' },
];

const FRAMES: ReadonlyArray<{ id: AvatarFrameId; name: string; unlock: number; rarity: CosmeticRarity }> = [
  { id: 'none', name: 'Classic', unlock: 1, rarity: 'common' },
  { id: 'gold', name: 'Gold Halo', unlock: 4, rarity: 'rare' },
  { id: 'emerald', name: 'Emerald Pulse', unlock: 9, rarity: 'epic' },
  { id: 'royal', name: 'Royal Crown', unlock: 15, rarity: 'legendary' },
];

const RARITY_COLOR: Record<CosmeticRarity, string> = {
  common: colors.textMuted,
  rare: colors.sky,
  epic: '#9C6CF0',
  legendary: colors.gold,
};

export default function CollectionScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const profile = loadProfile();
  const settings = useSettings();
  const level = levelForXpLocal(profile?.xp ?? 0);

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('collection.title')}</Text>

          {/* Card deck styles (Artisan vs Lounge Classic) */}
          <Text style={styles.section}>{t('collection.cardDecks')}</Text>
          <View style={styles.grid}>
            {DECK_STYLES.map((deck) => {
              const equipped = settings.cardStyle === deck.id;
              return (
                <Pressable
                  key={deck.id}
                  onPress={() => {
                    haptics.selection();
                    settings.set('cardStyle', deck.id);
                  }}
                  accessibilityRole="button"
                >
                  <Panel style={[styles.item, styles.deckItem, equipped && styles.equippedPanel]} gradient>
                    <PlayingCard
                      card={{ id: `preview-${deck.id}`, rank: deck.sample.rank, suit: deck.sample.suit }}
                      width={62}
                      cardStyle={deck.id}
                      fourColor={settings.fourColorSuits}
                    />
                    <Text style={styles.itemName}>{t(deck.labelKey as never)}</Text>
                    <Text style={styles.itemDesc}>{t(deck.descKey as never)}</Text>
                    {equipped && <Text style={styles.equipped}>{t('collection.equipped')}</Text>}
                  </Panel>
                </Pressable>
              );
            })}
          </View>

          {/* Card backs (Artisan + Lounge) */}
          <Text style={styles.section}>{t('collection.cardBacks')}</Text>
          <View style={styles.grid}>
            {BACKS.map((back) => {
              const locked = level < back.unlock;
              const equipped = settings.equippedCardBack === back.design;
              return (
                <Pressable
                  key={back.design}
                  disabled={locked}
                  onPress={() => {
                    haptics.selection();
                    settings.set('equippedCardBack', back.design);
                  }}
                  accessibilityRole="button"
                >
                  <Panel style={[styles.item, equipped && styles.equippedPanel]}>
                    <View style={locked && styles.locked}>
                      <CardBack width={68} design={back.design} />
                    </View>
                    <Text style={styles.itemName}>{back.name}</Text>
                    <Text style={[styles.rarity, { color: equipped ? colors.gold : RARITY_COLOR[back.rarity] }]}>
                      {locked
                        ? t('collection.unlocksAt', { level: back.unlock })
                        : equipped
                          ? t('collection.equipped')
                          : back.rarity}
                    </Text>
                  </Panel>
                </Pressable>
              );
            })}
          </View>

          {/* Table themes */}
          <Text style={styles.section}>{t('collection.tableThemes')}</Text>
          <View style={styles.grid}>
            {Object.values(TABLE_THEMES).map((theme) => {
              const locked = level < theme.unlockLevel;
              const equipped = settings.equippedTableTheme === theme.id;
              return (
                <Pressable
                  key={theme.id}
                  disabled={locked}
                  onPress={() => {
                    haptics.selection();
                    settings.set('equippedTableTheme', theme.id);
                  }}
                  accessibilityRole="button"
                >
                  <Panel style={[styles.item, styles.theme, equipped && styles.equippedPanel]}>
                    <View style={[styles.themeSwatch, { backgroundColor: theme.swatch }, locked && styles.locked]} />
                    <Text style={styles.itemName}>{theme.name}</Text>
                    <Text style={[styles.rarity, { color: equipped ? colors.gold : RARITY_COLOR[theme.rarity] }]}>
                      {locked
                        ? t('collection.unlocksAt', { level: theme.unlockLevel })
                        : equipped
                          ? t('collection.equipped')
                          : theme.rarity}
                    </Text>
                  </Panel>
                </Pressable>
              );
            })}
          </View>

          {/* Avatar frames */}
          <Text style={styles.section}>{t('collection.avatarFrames')}</Text>
          <View style={styles.grid}>
            {FRAMES.map((frame) => {
              const locked = level < frame.unlock;
              const equipped = settings.equippedAvatarFrame === frame.id;
              return (
                <Pressable
                  key={frame.id}
                  disabled={locked}
                  onPress={() => {
                    haptics.selection();
                    settings.set('equippedAvatarFrame', frame.id);
                  }}
                  accessibilityRole="button"
                >
                  <Panel style={[styles.item, equipped && styles.equippedPanel]}>
                    <View style={locked && styles.locked}>
                      <Avatar name={profile?.name ?? 'You'} avatarId={profile?.avatarId} size={48} frame={frame.id} />
                    </View>
                    <Text style={styles.itemName}>{frame.name}</Text>
                    <Text style={[styles.rarity, { color: equipped ? colors.gold : RARITY_COLOR[frame.rarity] }]}>
                      {locked
                        ? t('collection.unlocksAt', { level: frame.unlock })
                        : equipped
                          ? t('collection.equipped')
                          : frame.rarity}
                    </Text>
                  </Panel>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, paddingBottom: spacing.xxxl },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  section: { ...typeScale.label, color: colors.gold, marginTop: spacing.xl, marginBottom: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  item: { padding: spacing.md, alignItems: 'center', gap: spacing.xs, minWidth: 130 },
  deckItem: { minWidth: 145 },
  equippedPanel: { borderColor: colors.gold, backgroundColor: 'rgba(232,184,74,0.1)' },
  locked: { opacity: 0.35 },
  itemName: { ...typeScale.caption, color: colors.textPrimary, fontFamily: fontFamilies.bodySemiBold, textAlign: 'center' },
  itemDesc: { ...typeScale.caption, color: colors.textMuted, textAlign: 'center', maxWidth: 120 },
  rarity: { ...typeScale.caption, color: colors.textSecondary, textTransform: 'capitalize' },
  equipped: { ...typeScale.caption, color: colors.gold, fontWeight: '700' },
  theme: { minHeight: 118, justifyContent: 'center' },
  themeSwatch: { width: 72, height: 48, borderRadius: radii.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
});
