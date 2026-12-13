import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, styles } from './theme';

export function Card({ title, children, grow }: { title?: string; children: ReactNode; grow?: boolean }) {
  return (
    <View style={[styles.card, grow && styles.column]}>
      {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function Button(props: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.button, props.secondary && styles.buttonSecondary, props.disabled && styles.buttonDisabled]}
    >
      <Text style={[styles.buttonText, props.secondary && styles.buttonTextSecondary]}>{props.label}</Text>
    </Pressable>
  );
}

export function Chips<T extends string>(props: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.row}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => props.onChange(o.value)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Notice({ kind, messages }: { kind: 'error' | 'warn'; messages: string[] }) {
  if (messages.length === 0) return null;
  const error = kind === 'error';
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: error ? colors.errorBg : colors.warnBg }]}>
      {messages.map((m, i) => (
        <Text key={i} style={{ color: error ? colors.error : colors.warn }}>{m}</Text>
      ))}
    </View>
  );
}

export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/** Dependency-free dropdown that expands in place. */
export function Select<T extends string>(props: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const [open, setOpen] = useState(false);
  const current = props.options.find((o) => o.value === props.value)?.label ?? '';
  return (
    <View style={styles.select}>
      <Text style={styles.label}>{props.label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${props.label}: ${current}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.selectBox}
      >
        <Text style={styles.text}>{current}</Text>
        <Text style={styles.muted}>{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open && (
        <View style={styles.menu}>
          {props.options.map((o) => (
            <Pressable
              key={o.value}
              accessibilityRole="button"
              accessibilityState={{ selected: o.value === props.value }}
              onPress={() => { setOpen(false); props.onChange(o.value); }}
              style={[styles.option, o.value === props.value && styles.optionOn]}
            >
              <Text style={styles.text}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.badge}><Text style={styles.badgeText}>{n}</Text></View>
        <Text style={styles.stepTitle}>{title}</Text>
      </View>
      {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      {children}
    </View>
  );
}
