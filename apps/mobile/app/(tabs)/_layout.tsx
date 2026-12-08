/** Bottom tabs: Home, Rules, Collection, Profile (§9.10.3) with gold active pill indicator. */

import type React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '../../src/theme/colors';
import { radii } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';

const TABS = [
  { name: 'home', key: 'home' },
  { name: 'rules', key: 'rules' },
  { name: 'collection', key: 'collection' },
  { name: 'profile', key: 'profile' },
] as const;

export default function TabsLayout(): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.bar,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: styles.label,
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(`${tab.key}.title` as never),
            tabBarIcon: ({ color, focused }) => (
              <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
                <Text style={[styles.icon, { color }]} allowFontScaling={false}>
                  {ICON[tab.name]}
                </Text>
              </View>
            ),
          }}
        />
      ))}
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  );
}

const ICON: Record<(typeof TABS)[number]['name'], string> = {
  home: '♦',
  rules: '?',
  collection: '✦',
  profile: '☺',
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: 'rgba(13, 21, 38, 0.96)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(232, 184, 74, 0.16)',
    height: 68,
    paddingTop: 6,
    paddingBottom: 6,
  },
  label: {
    ...typeScale.caption,
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 11,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  iconWrapActive: {
    backgroundColor: 'rgba(232, 184, 74, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(232, 184, 74, 0.35)',
  },
  icon: { ...typeScale.label, fontSize: 19, fontFamily: fontFamilies.display },
});
