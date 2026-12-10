/** The table route: renders lobby when awaiting start, or live TableScreen (§9.7). */

import type React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '../../src/theme/colors';
import { typeScale } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { useGameStore } from '../../src/game/gameStore';
import TableScreen from '../../src/features/table/TableScreen';
import LobbyScreen from './lobby/[code]';
import Button from '../../src/ui/components/Button';

export default function TableRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const hasSession = useGameStore((s) => s.transport !== null);
  const error = useGameStore((s) => s.error);
  const room = useGameStore((s) => s.room);
  const view = useGameStore((s) => s.view);

  if (error) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{error.message}</Text>
          <Button label={t('result.home')} onPress={() => router.replace('/(tabs)/home')} />
        </View>
      </SafeAreaView>
    );
  }

  if (!hasSession) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{t('common.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (room && room.status === 'lobby' && !view) {
    return <LobbyScreen />;
  }

  return (
    <TableScreen
      onLeave={() => {
        useGameStore.getState().leave();
        router.replace('/(tabs)/home');
      }}
      onLobby={
        room
          ? () => {
              router.replace(`/play/lobby/${room.code}`);
            }
          : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgDeep },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.lg },
  emptyText: { ...typeScale.body, color: colors.textSecondary, textAlign: 'center' },
});
