/** Component gallery (§9.6): dev-build showcase of the design system. */

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { buildDeck } from '@onecard/engine';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import Avatar from '../../src/ui/components/Avatar';
import Button from '../../src/ui/components/Button';
import CardBack from '../../src/ui/components/CardBack';
import CodeInput from '../../src/ui/components/CodeInput';
import Panel from '../../src/ui/components/Panel';
import PlayingCard, { powerHintFor } from '../../src/ui/components/PlayingCard';
import SuitIcon from '../../src/ui/components/SuitIcon';
import SuitPicker from '../../src/ui/components/SuitPicker';
import { SegmentedControl, Stepper, Toggle } from '../../src/ui/components/Controls';

export default function Gallery(): React.JSX.Element {
  const [code, setCode] = React.useState('KD4X');
  const [toggle, setToggle] = React.useState(true);
  const [stepper, setStepper] = React.useState(4);
  const [segment, setSegment] = React.useState<'tap' | 'drag' | 'both'>('both');
  const [suitVisible, setSuitVisible] = React.useState(false);
  const deck = buildDeck(1);
  const sample = [deck[0]!, deck[11]!, deck[12]!, deck[25]!, deck[39]!, deck[14]!];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Design Gallery</Text>

        <Section label="Artisan Deck (files/onecard-cards)">
          <View style={styles.row}>
            {sample.map((card) => (
              <PlayingCard
                key={`artisan-${card.id}`}
                card={card}
                width={72}
                cardStyle="artisan"
                powerHint={powerHintFor(card, 'switch')}
              />
            ))}
          </View>
          <View style={styles.row}>
            <PlayingCard card={deck[41]!} width={72} cardStyle="artisan" playable />
            <PlayingCard card={deck[7]!} width={72} cardStyle="artisan" dimmed />
            <PlayingCard card={deck[26]!} width={72} cardStyle="artisan" fourColor />
          </View>
        </Section>

        <Section label="Lounge Classic Deck">
          <View style={styles.row}>
            {sample.map((card) => (
              <PlayingCard
                key={`lounge-${card.id}`}
                card={card}
                width={72}
                cardStyle="lounge"
                powerHint={powerHintFor(card, 'switch')}
              />
            ))}
          </View>
        </Section>

        <Section label="Card Backs (Artisan & Lounge)">
          <View style={styles.row}>
            <CardBack width={64} design="kente" />
            <CardBack width={64} design="lattice" />
            <CardBack width={64} design="ruby" />
            <CardBack width={64} design="classic" />
            <CardBack width={64} design="royal" />
            <CardBack width={64} design="safari" />
          </View>
        </Section>

        <Section label="Buttons">
          <Button label="Primary" onPress={() => undefined} full />
          <Button label="Secondary" variant="secondary" onPress={() => undefined} full />
          <Button label="Ghost" variant="ghost" onPress={() => undefined} full />
          <Button label="Danger" variant="danger" onPress={() => undefined} full />
          <Button label="Loading" loading full />
        </Section>

        <Section label="Suits & avatars">
          <View style={styles.row}>
            {(['S', 'H', 'D', 'C'] as const).map((suit) => (
              <SuitIcon key={suit} suit={suit} size={28} fourColor />
            ))}
          </View>
          <View style={styles.row}>
            <Avatar name="Amina" isTurn frame="gold" />
            <Avatar name="Brian" status="disconnected" frame="emerald" />
            <Avatar name="Chidi" status="bot" avatarId="av5" frame="royal" />
          </View>
        </Section>

        <Section label="Controls">
          <Toggle label="Toggle" value={toggle} onValueChange={setToggle} hint="haptic on change" />
          <Stepper label="Stepper" value={stepper} min={2} max={6} onChange={setStepper} />
          <SegmentedControl
            label="Segmented"
            value={segment}
            options={[
              { value: 'tap' as const, label: 'Tap' },
              { value: 'drag' as const, label: 'Drag' },
              { value: 'both' as const, label: 'Both' },
            ]}
            onChange={setSegment}
          />
        </Section>

        <Section label="CodeInput">
          <CodeInput value={code} onChange={setCode} />
        </Section>

        <Section label="SuitPicker">
          <Button label="Open suit picker" variant="secondary" onPress={() => setSuitVisible(true)} />
          <SuitPicker visible={suitVisible} handCounts={{ H: 3, S: 1 }} onSelect={() => setSuitVisible(false)} onCancel={() => setSuitVisible(false)} />
        </Section>

        <Section label="Full deck (52 Artisan faces)">
          <View style={styles.deck}>
            {deck.map((card) => (
              <PlayingCard key={card.id} card={card} width={40} cardStyle="artisan" />
            ))}
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <Panel style={styles.section}>
      <Text style={styles.sectionLabel}>{label}</Text>
      <View style={{ gap: spacing.md }}>{children}</View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgDeep },
  content: { padding: spacing.lg, gap: spacing.md },
  title: { ...typeScale.title, color: colors.gold, fontFamily: fontFamilies.display, textAlign: 'center', marginVertical: spacing.lg },
  section: { padding: spacing.lg },
  sectionLabel: { ...typeScale.label, color: colors.textSecondary, marginBottom: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'flex-end' },
  deck: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
