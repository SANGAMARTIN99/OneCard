/** Root layout: gesture handler root, fonts, i18n, settings bridges (§9.3, §9.12, §9.11). */

import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useEffect } from 'react';

import { colors } from '../src/theme/colors';
import { setHapticsEnabled } from '../src/haptics/haptics';
import { setStoredLanguage, setVolumesHook } from '../src/i18n/bridge';
import { useSettings } from '../src/services/storage';

export default function RootLayout() {
  const [, error] = useFonts({
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const language = useSettings((s) => s.language);
  const hapticsOn = useSettings((s) => s.haptics);
  const soundOn = useSettings((s) => s.sound);
  const musicOn = useSettings((s) => s.music);

  useEffect(() => {
    setStoredLanguage(language);
  }, [language]);
  useEffect(() => {
    setHapticsEnabled(hapticsOn);
  }, [hapticsOn]);
  useEffect(() => {
    setVolumesHook({ cards: soundOn, ui: soundOn, music: musicOn });
  }, [soundOn, musicOn]);

  if (error) {
    // Font load failures are rare; the app still renders with system fallbacks.
    console.warn('font loading failed', error);
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bgDeep },
            animation: 'fade',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="play/bots" />
          <Stack.Screen name="play/table" />
          <Stack.Screen name="play/online" />
          <Stack.Screen name="play/create" />
          <Stack.Screen name="play/nearby" />
          <Stack.Screen name="play/lobby/[code]" />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
