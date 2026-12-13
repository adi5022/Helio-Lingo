import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import ProposalScreen from './src/screens/ProposalScreen';
import TranslateScreen from './src/screens/TranslateScreen';
import { Chips } from './src/ui/components';
import { styles } from './src/ui/theme';

type Tab = 'translate' | 'proposal';

export default function App() {
  const [tab, setTab] = useState<Tab>('translate');
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>Helio Lingo</Text>
          <Text style={styles.tagline}>Offline translation and proposal localization</Text>
        </View>
        <Chips<Tab>
          value={tab}
          onChange={setTab}
          options={[{ value: 'translate', label: 'Translate' }, { value: 'proposal', label: 'Proposal' }]}
        />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {/* Both screens stay mounted so switching tabs does not discard work. */}
        <View style={tab === 'translate' ? styles.stack : styles.hidden}><TranslateScreen /></View>
        <View style={tab === 'proposal' ? styles.stack : styles.hidden}><ProposalScreen /></View>
      </ScrollView>
    </SafeAreaView>
  );
}
