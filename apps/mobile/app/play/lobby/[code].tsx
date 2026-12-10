/** Lobby (§9.10.7): huge room code, share deep link, animated seats, ready checks, host start. */

import type React from 'react';
import { useEffect } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '../../../src/theme/colors';
import { radii, spacing } from '../../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../../src/theme/typography';
import { useGameStore } from '../../../src/game/gameStore';
import Avatar from '../../../src/ui/components/Avatar';
import Button from '../../../src/ui/components/Button';
import LoungeBackdrop from '../../../src/ui/components/LoungeBackdrop';
import Panel from '../../../src/ui/components/Panel';
import { useMotionConfig } from '../../../src/ui/motion/useMotion';

export default function LobbyScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const { reduced } = useMotionConfig();
  const room = useGameStore((s) => s.room);
  const playerId = useGameStore((s) => s.playerId);
  const view = useGameStore((s) => s.view);
  const store = useGameStore;

  useEffect(() => {
    if (room?.status === 'playing' && view) {
      router.replace('/play/table');
    }
  }, [room?.status, view, router]);

  if (!room) {
    return (
      <LoungeBackdrop>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <Text style={styles.waiting}>{t('common.loading')}</Text>
        </SafeAreaView>
      </LoungeBackdrop>
    );
  }

  const isHost = room.hostPlayerId === playerId;
  const mySeat = room.seats.find((s) => s.playerId === playerId);
  const allReady = room.seats.every((s) => s.ready || s.isBot);

  const shareCode = async (): Promise<void> => {
    try {
      await Share.share({
        message: t('lobby.shareMessage', { code: room.code, link: `onecard://join/${room.code}` }),
      });
    } catch {
      // User dismissed share sheet.
    }
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('lobby.roomCode')}</Text>
          <View style={styles.codeWrap}>
            <Text style={styles.code} allowFontScaling={false} accessibilityLabel={`room code ${room.code}`}>
              {room.code}
            </Text>
          </View>
          <Text style={styles.joinPrompt}>{t('lobby.joinPrompt')}</Text>
          <Button label={t('lobby.share')} variant="secondary" compact onPress={() => void shareCode()} />

          <View style={styles.seats}>
            {room.seats.map((seat, index) => (
              <Animated.View
                key={seat.playerId}
                entering={reduced ? undefined : ZoomIn.delay(index * 45).springify()}
              >
                <Panel style={styles.seat} gradient>
                  <Avatar name={seat.name} avatarId={seat.avatarId} size={44} status={seat.connected ? 'connected' : 'disconnected'} />
                  <View style={styles.seatInfo}>
                    <Text style={styles.seatName} numberOfLines={1}>
                      {seat.isBot ? '🤖 ' : ''}
                      {seat.name}
                    </Text>
                    <Text style={[styles.seatReady, seat.ready && styles.seatReadyOn]}>
                      {seat.ready ? '✓ ready' : '…'}
                    </Text>
                  </View>
                  {!seat.isBot && seat.playerId !== room.hostPlayerId && isHost && room.status === 'lobby' && (
                    <Button
                      label="×"
                      variant="ghost"
                      compact
                      onPress={() => store.getState().send({ t: 'removePlayer', playerId: seat.playerId })}
                    />
                  )}
                </Panel>
              </Animated.View>
            ))}
          </View>

          {isHost && room.status !== 'playing' ? (
            <>
              {room.seats.length < room.maxPlayers && (
                <Button
                  label={t('lobby.addBot')}
                  variant="secondary"
                  onPress={() => store.getState().addBot('normal')}
                  full
                />
              )}
              <Button
                label={room.status === 'finished' ? t('result.rematch') : t('lobby.start')}
                onPress={() => store.getState().startGame()}
                disabled={room.seats.length < 2 || (room.status === 'lobby' && !allReady)}
                full
                testID="start-game"
              />
              {room.seats.length < 2 && <Text style={styles.hint}>{t('lobby.needMore')}</Text>}
            </>
          ) : (
            <Button
              label={mySeat?.ready ? t('lobby.notReady') : t('lobby.ready')}
              variant={mySeat?.ready ? 'secondary' : 'primary'}
              onPress={() => store.getState().ready(!mySeat?.ready)}
              full
            />
          )}
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg },
  waiting: { ...typeScale.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xxxl },
  title: { ...typeScale.label, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xl },
  codeWrap: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    backgroundColor: 'rgba(232,184,74,0.09)',
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radii.lg,
    shadowColor: colors.gold,
    shadowOpacity: 0.25,
    shadowRadius: 14,
  },
  code: { ...typeScale.display, color: colors.gold, fontFamily: fontFamilies.display, letterSpacing: 10 },
  joinPrompt: { ...typeScale.caption, color: colors.textMuted, textAlign: 'center' },
  seats: { gap: spacing.md },
  seat: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  seatInfo: { flex: 1 },
  seatName: { ...typeScale.body, color: colors.textPrimary },
  seatReady: { ...typeScale.caption, color: colors.textMuted },
  seatReadyOn: { color: colors.emerald },
  hint: { ...typeScale.caption, color: colors.amber, textAlign: 'center' },
});
