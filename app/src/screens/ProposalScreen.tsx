import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { CUSTOMERS, DICTIONARIES, TEMPLATES } from '../data';
import { checkPreserved } from '../engine/checks';
import { isModelReady, prepare, translate } from '../engine/translate';
import { LANGUAGES, type Language } from '../engine/types';
import { pickTextFile, saveTextFile } from '../platform/files';
import { loadState, saveState } from '../platform/storage';
import { LABEL_SEEDS } from '../proposal/labels';
import { render, templateEntries, type Entry } from '../proposal/render';
import { parseCustomer, parseTemplate, type Customer, type Template } from '../proposal/schema';
import {
  approvalProblems, emptyStore, getVariant, merge, openVariant, parseSaved, putVariant, readCategories,
  serializeDictionary, serializeVariant, type Origin, type Store, type Texts,
} from '../proposal/store';
import { Button, Link, Notice, Select, Step } from '../ui/components';
import { styles } from '../ui/theme';

const seeds = (locale: Language) =>
  DICTIONARIES.reduce<Texts>((all, file) => merge(all, readCategories(file, locale)), {});
const ENGLISH = seeds('en');
const SEEDS: Record<Language, Texts> = { en: ENGLISH, ml: seeds('ml'), hi: seeds('hi') };
const BUILT_IN_TEMPLATES = TEMPLATES.map(parseTemplate);
const BUILT_IN_CUSTOMERS = CUSTOMERS.map(parseCustomer);

export default function ProposalScreen() {
  const [templates, setTemplates] = useState<Template[]>(BUILT_IN_TEMPLATES);
  const [customers, setCustomers] = useState<Customer[]>(BUILT_IN_CUSTOMERS);
  const [templateIndex, setTemplateIndex] = useState(0);
  const [customerIndex, setCustomerIndex] = useState(0);
  const [locale, setLocale] = useState<Language>('ml');
  const [store, setStore] = useState<Store>(emptyStore);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [manual, setManual] = useState(false);
  const [showNames, setShowNames] = useState(false);
  const generation = useRef(0); // Bumped to cancel a running generation.

  useEffect(() => {
    loadState()
      .then((saved) => {
        if (saved) setStore(JSON.parse(saved));
        setLoaded(true);
      })
      // Leave `loaded` false so unreadable saved work is never overwritten.
      .catch((e) => setError(`Could not read saved work; changes will not be saved. ${e.message}`));
  }, []);
  useEffect(() => {
    if (loaded) saveState(JSON.stringify(store)).catch((e) => setError(`Could not save: ${e.message}`));
  }, [store, loaded]);

  const template = templates[templateIndex];
  const customer = customers[customerIndex];
  const english = locale === 'en';
  const variant = getVariant(store, template, locale);
  const terms = english ? ENGLISH : merge(store.dictionaries[locale] ?? {}, SEEDS[locale]);
  const dictionaryEntries: Entry[] = Object.entries(ENGLISH).map(([key, v]) => ({ key, source: v.text, kind: 'dictionary' }));
  const list = [...templateEntries(template), ...dictionaryEntries];
  const current = (e: Entry) => (e.kind === 'template' ? variant.texts : terms)[e.key]?.text ?? '';
  const proposal = render(template, customer, english ? ENGLISH : variant.texts, terms, ENGLISH);

  /** Writes one entry. Machine output never replaces existing text. */
  function write(t: Template, lang: Language, e: Entry, text: string, origin: Origin) {
    setStore((s) => {
      const isTemplate = e.kind === 'template';
      const v = getVariant(s, t, lang);
      const map = isTemplate ? v.texts : (s.dictionaries[lang] ?? {});
      if (origin !== 'manual' && map[e.key]?.text.trim()) return s;
      const next = { ...map, [e.key]: { text, origin } };
      return isTemplate
        ? putVariant(s, t, { ...v, texts: next, approved: false })
        : { ...s, dictionaries: { ...s.dictionaries, [lang]: next } };
    });
  }

  function cancel() {
    generation.current++;
    setBusy(false);
    setError('');
    setStatus('');
  }

  async function attempt(action: () => Promise<void> | void) {
    setError('');
    setStatus('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function readJson(): Promise<unknown> {
    const file = await pickTextFile('.json,application/json');
    return file ? JSON.parse(file.text) : undefined;
  }

  const importTemplate = () => attempt(async () => {
    const raw = await readJson();
    if (raw === undefined) return;
    const next = parseTemplate(raw);
    cancel();
    setTemplates([...templates, next]);
    setTemplateIndex(templates.length);
  });
  const importCustomer = () => attempt(async () => {
    const raw = await readJson();
    if (raw === undefined) return;
    const next = parseCustomer(raw);
    setCustomers([...customers, next]);
    setCustomerIndex(customers.length);
  });

  const openSaved = () => attempt(async () => {
    const raw = await readJson();
    if (raw === undefined) return;
    const saved = parseSaved(raw);
    cancel();
    if (saved.type === 'variant') {
      const found = templates.findIndex((t) => t.templateId === saved.template.templateId
        && JSON.stringify(templateEntries(t)) === JSON.stringify(templateEntries(saved.template)));
      const index = found < 0 ? templates.length : found;
      if (found < 0) setTemplates([...templates, saved.template]);
      setTemplateIndex(index);
      setLocale(saved.variant.locale);
      setStore((s) => openVariant(s, saved.template, saved.variant));
      setStatus('Variant opened. Existing manual edits were kept.');
    } else {
      setLocale(saved.locale);
      setStore((s) => ({
        ...s,
        dictionaries: { ...s.dictionaries, [saved.locale]: merge(s.dictionaries[saved.locale] ?? {}, saved.terms) },
      }));
      setStatus('Dictionary opened. Existing manual edits were kept.');
    }
  });

  // Fills only empty entries. Approved proposals need no model.
  const generate = () => attempt(async () => {
    const id = ++generation.current;
    setBusy(true);
    try {
      const todo = list.filter((e) => !current(e).trim());
      setProgress(isModelReady('en') ? 'Translating...' : 'Loading model (about 7 s)...');
      await prepare('en');
      let flagged = 0;
      for (const [n, e] of todo.entries()) {
        if (id !== generation.current) return;
        setProgress(`Translating ${n + 1} of ${todo.length}...`);
        const label = /\.(column|label)\./.test(e.key) ? LABEL_SEEDS[locale]?.[e.source] : undefined;
        if (label) {
          write(template, locale, e, label, 'seed');
          continue;
        }
        const r = await translate({
          text: e.source, sourceLanguage: 'en', targetLanguage: locale,
          context: { domain: 'solar', useContext: true },
        });
        if (id !== generation.current) return;
        if (r.warnings.length) flagged++;
        write(template, locale, e, r.text, 'machine');
      }
      setStatus(`Translated ${todo.length} items${flagged ? `, ${flagged} need checking` : ''}. Check the text in step 3, then save.`);
    } finally {
      if (id === generation.current) setBusy(false);
    }
  });

  // Work is stored as you type; Save additionally marks a complete variant as approved.
  const save = () => attempt(() => {
    const problems = approvalProblems(template, variant.texts);
    if (problems.length) {
      setStatus(`Saved as a draft. ${problems.length} items still need attention before it is approved.`);
      return;
    }
    setStore((st) => putVariant(st, template, { ...getVariant(st, template, locale), approved: true }));
    setStatus('Saved and approved. You can switch customers without translating again.');
  });

  const language = LANGUAGES.find((l) => l.value === locale)!.label;
  const remaining = list.filter((e) => !current(e).trim()).length;
  const started = list.some((e) => e.kind === 'template' && current(e).trim());

  function rows(kind: Entry['kind']) {
    return list.filter((e) => e.kind === kind).map((e) => (
      <View key={e.key} style={styles.top}>
        <Text style={[styles.text, styles.column]}>{e.source}</Text>
        <View style={[styles.column, { gap: 4 }]}>
          <TextInput
            accessibilityLabel={`${language} for: ${e.source}`}
            multiline
            style={styles.input}
            placeholder={`Type the ${language} text`}
            value={current(e)}
            onChangeText={(v) => write(template, locale, e, v, 'manual')}
          />
          <Notice kind="warn" messages={current(e).trim() ? checkPreserved(e.source, current(e)) : []} />
        </View>
      </View>
    ));
  }

  const messages = (
    <>
      <Notice kind="error" messages={error ? [error] : []} />
      {status ? <Text style={styles.muted}>{status}</Text> : null}
    </>
  );

  return (
    <>
      <Step n={1} title="Choose proposal and customer">
        <View style={styles.top}>
          <Select
            label="Proposal"
            options={templates.map((t, i) => ({ value: String(i), label: t.title }))}
            value={String(templateIndex)}
            onChange={(v) => { cancel(); setTemplateIndex(Number(v)); }}
          />
          <Select
            label="Customer"
            options={customers.map((c, i) => ({ value: String(i), label: `${c.customerName} (${c.currency}${c.hasBattery ? ', battery' : ''})` }))}
            value={String(customerIndex)}
            onChange={(v) => setCustomerIndex(Number(v))}
          />
        </View>
        <Link label={showImport ? 'Hide import options' : 'Import your own JSON'} onPress={() => setShowImport(!showImport)} />
        {showImport && (
          <View style={styles.row}>
            <Button label="Proposal template file" onPress={importTemplate} secondary />
            <Button label="Customer file" onPress={importCustomer} secondary />
            <Button label="Previously saved translation" onPress={openSaved} secondary />
          </View>
        )}
      </Step>

      <Step n={2} title="Choose language and translate">
        <View style={styles.top}>
          <Select label="Proposal language" options={LANGUAGES} value={locale} onChange={(l) => { cancel(); setLocale(l); }} />
        </View>
        {english ? (
          <Text style={styles.muted}>The proposal is written in English. Choose Malayalam or Hindi to translate it.</Text>
        ) : (
          <>
            <Button
              label={busy ? progress : remaining ? `Translate to ${language}` : 'Already translated'}
              onPress={generate}
              disabled={!loaded || busy || !remaining}
            />
            {!started && !manual && <Link label="Or type the translation yourself" onPress={() => setManual(true)} />}
          </>
        )}
        {messages}
      </Step>

      {!english && loaded && (started || manual) && (
        <Step n={3} title="Review and save" hint="English is on the left. Correct anything on the right.">
          {rows('template')}
          <Link label={showNames ? 'Hide service and category names' : 'Show service and category names'} onPress={() => setShowNames(!showNames)} />
          {showNames && rows('dictionary')}
          <Button label={variant.approved ? 'Saved and approved' : 'Save'} onPress={save} disabled={variant.approved} />
          {messages}
          <View style={styles.row}>
            <Link
              label="Export translation file"
              onPress={() => attempt(() => saveTextFile(
                `${template.templateId}-${locale}-${variant.sourceVersion}.json`, serializeVariant(template, variant)))}
            />
            <Link
              label="Export dictionary file"
              onPress={() => attempt(() => saveTextFile(`dictionary-${locale}.json`, serializeDictionary(locale, terms)))}
            />
            <Link label="Open a saved file" onPress={openSaved} />
          </View>
        </Step>
      )}

      <Step n={4} title="Preview" hint="Change the customer in step 1 at any time. The saved translation is reused, with no model needed.">
        {proposal.missing.length > 0 && (
          <Notice kind="warn" messages={[`Some text (${proposal.missing.length} items) is not translated yet and is shown in English.`]} />
        )}
            <Text style={[styles.cardTitle, { fontSize: 20 }]}>{proposal.title}</Text>
            {proposal.blocks.map((b) => {
              if (b.type === 'text') return <Text key={b.id} style={styles.text}>{b.text}</Text>;
              if (b.type === 'totals') {
                return (
                  <View key={b.id}>
                    {b.rows.map((r) => (
                      <View key={r.id} style={styles.tableRow}>
                        <Text style={[styles.cell, r.id === 'total' && styles.cardTitle]}>{r.label}</Text>
                        <Text style={[styles.cell, styles.cellNum, r.id === 'total' && styles.cardTitle]}>{r.value}</Text>
                      </View>
                    ))}
                  </View>
                );
              }
              return (
                <View key={b.id}>
                  <Text style={styles.cardTitle}>{b.heading}</Text>
                  <View style={styles.tableRow}>
                    {b.columns.map((c) => <Text key={c.id} style={[styles.cell, styles.label, c.numeric && styles.cellNum]}>{c.label}</Text>)}
                  </View>
                  {b.rows.map((row, i) => (
                    <View key={i} style={styles.tableRow}>
                      {row.map((cell, j) => <Text key={b.columns[j].id} style={[styles.cell, b.columns[j].numeric && styles.cellNum]}>{cell}</Text>)}
                    </View>
                  ))}
                </View>
              );
            })}
      </Step>
    </>
  );
}
