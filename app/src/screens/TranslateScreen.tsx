import { useRef, useState } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';
import { isModelReady, prepare, translate } from '../engine/translate';
import { DOMAINS, LANGUAGES, type Domain, type Language, type TranslateResult } from '../engine/types';
import { pickTextFile } from '../platform/files';
import { Button, Card, Link, Notice, Select } from '../ui/components';
import { colors, styles } from '../ui/theme';

export default function TranslateScreen() {
  const [source, setSource] = useState<Language>('en');
  const [target, setTarget] = useState<Language>('ml');
  const [domain, setDomain] = useState<Domain>('general');
  const [useContext, setUseContext] = useState(true);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const run = useRef(0); // Results from superseded requests are ignored.

  function reset() {
    run.current++;
    setResult(null);
    setError('');
    setBusy(false);
  }

  // Exactly one side is always English.
  function chooseSource(next: Language) {
    reset();
    setSource(next);
    if (next !== 'en') setTarget('en');
    else if (target === 'en') setTarget(source === 'en' ? 'ml' : source);
  }
  function chooseTarget(next: Language) {
    reset();
    setTarget(next);
    if (next !== 'en') setSource('en');
    else if (source === 'en') setSource(target === 'en' ? 'ml' : target);
  }
  function swap() {
    reset();
    setSource(target);
    setTarget(source);
    if (result) setInput(result.text);
  }

  async function importFile() {
    try {
      const file = await pickTextFile('.txt,.md,.csv,text/plain');
      if (file) {
        reset();
        setInput(file.text);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onTranslate() {
    reset();
    const id = run.current;
    setBusy(true);
    try {
      setLoading(!isModelReady(source));
      await prepare(source);
      if (id !== run.current) return;
      setLoading(false);
      const r = await translate({ text: input, sourceLanguage: source, targetLanguage: target, context: { domain, useContext } });
      if (id === run.current) setResult(r);
    } catch (e) {
      if (id === run.current) setError((e as Error).message);
    } finally {
      if (id === run.current) setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <View style={styles.top}>
          <Select label="From" options={LANGUAGES} value={source} onChange={chooseSource} />
          <View style={styles.swap}><Button label="⇄ Swap" onPress={swap} secondary /></View>
          <Select label="To" options={LANGUAGES} value={target} onChange={chooseTarget} />
        </View>
        <View style={styles.top}>
          <Select label="Subject" options={DOMAINS} value={domain} onChange={(d) => { reset(); setDomain(d); }} />
        </View>
        <Link label={advanced ? 'Hide advanced' : 'Advanced'} onPress={() => setAdvanced(!advanced)} />
        {advanced && (
          <View style={styles.row}>
            <Switch
              accessibilityLabel="Use subject as context"
              value={useContext}
              onValueChange={(v) => { reset(); setUseContext(v); }}
              trackColor={{ true: colors.primary }}
            />
            <Text style={styles.muted}>Use the subject as context, to pick the right meaning of technical words.</Text>
          </View>
        )}
      </Card>
      <View style={styles.columns}>
        <Card title="Your text" grow>
          <TextInput
            accessibilityLabel="Your text"
            multiline
            numberOfLines={10}
            style={[styles.input, styles.big]}
            placeholder="Type or paste text here"
            value={input}
            onChangeText={(t) => { reset(); setInput(t); }}
          />
          <Button label={busy ? (loading ? 'Loading model (about 7 s)...' : 'Translating...') : 'Translate'} onPress={onTranslate} disabled={busy || !input.trim()} />
          <Link label="Open a text file" onPress={importFile} />
        </Card>
        <Card title="Translation" grow>
          <Text selectable style={[styles.input, styles.big]}>{result?.text ?? ''}</Text>
          <Notice kind="error" messages={error ? [error] : []} />
          {result && <Text style={styles.muted}>Took {result.metrics.latencyMs.toFixed(0)} ms</Text>}
          {result && <Notice kind="warn" messages={result.warnings} />}
          {result?.alternative && (
            <View style={{ gap: 4 }}>
              <Text style={styles.label}>Context comparison: {result.alternative.label}</Text>
              <Text selectable style={styles.input}>{result.alternative.text}</Text>
              <Text style={styles.muted}>
                {result.alternative.differs ? 'The subject context changed the translation.' : 'Same translation with and without context.'}
              </Text>
            </View>
          )}
          {!!result?.specLock?.checks.length && (
            <View style={{ gap: 4 }}>
              <Text style={styles.label}>Numbers, units and safety words</Text>
              {result.specLock.checks.map((c, i) => (
                <Text key={i} style={[styles.muted, !c.ok && { color: colors.error }]}>
                  {c.ok ? '✓ Preserved' : '⚠ Verify'}: {c.span} ({c.type})
                </Text>
              ))}
            </View>
          )}
        </Card>
      </View>
    </>
  );
}
