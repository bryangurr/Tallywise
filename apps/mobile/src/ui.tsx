import { useMemo, useState, type ReactNode } from 'react';
import { SymbolView } from 'expo-symbols';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  PanResponder,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { themes, type ThemeMode } from '@tallywise/theme';
import { setThemeMode } from './theme';

const colorAliases = {
  ink: 'text',
  muted: 'secondaryText',
  paper: 'screen',
  white: 'card',
  line: 'border',
  soft: 'softFill',
  accent: 'accent',
  accentSoft: 'successFill',
  red: 'dangerFill',
  warningFill: 'warningFill',
  primary: 'primary',
  primaryText: 'primaryText',
  danger: 'danger',
  warning: 'warning',
  success: 'success',
  overlay: 'overlay',
} as const;

let nativeAppearance: ThemeMode = 'light';
export const colors = new Proxy({} as Record<keyof typeof colorAliases, string>, {
  get: (_target, property: keyof typeof colorAliases) =>
    themes[nativeAppearance][colorAliases[property]],
});

function createStyles(mode: 'light' | 'dark') {
  const palette = themes[mode];
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: palette.screen },
    content: { padding: 22, gap: 18, paddingBottom: 40 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
    between: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    title: { fontSize: 36, fontWeight: '700', letterSpacing: -1.5, color: palette.text },
    heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.5, color: palette.text },
    body: { fontSize: 16, color: palette.text, lineHeight: 23 },
    muted: { fontSize: 14, color: palette.secondaryText, lineHeight: 21 },
    label: {
      fontSize: 12,
      letterSpacing: 1.4,
      fontWeight: '700',
      color: palette.secondaryText,
      textTransform: 'uppercase',
    },
    card: {
      backgroundColor: palette.card,
      borderRadius: 20,
      padding: 20,
      gap: 12,
      borderWidth: 1,
      borderColor: palette.border,
    },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 12,
      padding: 14,
      fontSize: 16,
      color: palette.text,
      backgroundColor: palette.card,
      minHeight: 50,
    },
    pendingScorePill: {
      borderRadius: 100,
      backgroundColor: palette.sunshine,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    pendingScorePillText: { color: palette.sunshineText },
    error: { color: palette.danger, fontSize: 14, lineHeight: 21 },
    divider: { height: 1, backgroundColor: palette.border },
  });
}

const styleSets = { light: createStyles('light'), dark: createStyles('dark') };
export const styles = new Proxy(styleSets.light, {
  get: (_target, property: keyof typeof styleSets.light) => styleSets[nativeAppearance][property],
});

export function useSystemAppearance() {
  const mode: ThemeMode = useColorScheme() === 'dark' ? 'dark' : 'light';
  nativeAppearance = mode;
  setThemeMode(mode);
  return { mode };
}
export function KeyboardAvoidingSurface({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, style]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}
export function SheetHandle({ onDismiss }: { onDismiss: () => void }) {
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 5 && gesture.dy > Math.abs(gesture.dx) * 1.2,
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 70) onDismiss();
        },
      }),
    [onDismiss],
  );
  return (
    <View
      {...responder.panHandlers}
      accessibilityLabel="Drag down to close"
      style={{ height: 24, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: colors.line }} />
    </View>
  );
}
export function SheetHeader({
  title,
  onClose,
  onDone,
  right,
}: {
  title: string;
  onClose: () => void;
  onDone: () => void;
  right?: ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 22,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        hitSlop={10}
        style={{ width: 36, alignItems: 'flex-start' }}
      >
        <SymbolView name={{ ios: 'xmark', android: 'close' }} size={22} tintColor={colors.ink} />
      </Pressable>
      <Text style={styles.heading}>{title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {right}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done"
          onPress={onDone}
          hitSlop={10}
        >
          <SymbolView
            name={{ ios: 'checkmark', android: 'check' }}
            size={22}
            tintColor={colors.ink}
          />
        </Pressable>
      </View>
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  danger = false,
  outline = false,
  small = false,
}: {
  title: string;
  onPress: () => void | Promise<unknown>;
  secondary?: boolean;
  disabled?: boolean;
  danger?: boolean;
  outline?: boolean;
  small?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const foreground = outline
    ? colors.primary
    : secondary
      ? colors.ink
      : danger
        ? colors.danger
        : colors.primaryText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
      style={({ pressed }) => ({
        minHeight: small ? 40 : 52,
        paddingHorizontal: small ? 14 : 20,
        paddingVertical: 12,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: outline
          ? 'transparent'
          : secondary
            ? colors.soft
            : danger
              ? colors.red
              : colors.primary,
        borderWidth: outline ? 1 : 0,
        borderColor: outline ? colors.primary : 'transparent',
        opacity: disabled || busy ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Text
          style={{
            color: foreground,
            fontSize: small ? 13 : 16,
            fontWeight: '600',
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}
export function Choices<T extends string>({
  label,
  labelTint,
  options,
  value,
  onChange,
}: {
  label: string;
  labelTint?: string;
  options: { value: T; label: string; tint?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text
        style={[
          styles.label,
          labelTint ? { backgroundColor: labelTint, borderRadius: 6, paddingHorizontal: 6 } : null,
        ]}
      >
        {label}
      </Text>
      <View style={styles.row}>
        {options.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === option.value }}
            onPress={() => onChange(option.value)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: option.tint && value === option.value ? 2 : 1,
              borderColor: value === option.value ? colors.primary : (option.tint ?? colors.line),
              backgroundColor:
                option.tint ?? (value === option.value ? colors.primary : colors.white),
            }}
          >
            <Text
              style={{
                color: option.tint
                  ? colors.ink
                  : value === option.value
                    ? colors.primaryText
                    : colors.ink,
                fontWeight: '500',
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export function Toggle({
  label,
  labelTint,
  value,
  onChange,
}: {
  label: string;
  labelTint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.between}
    >
      <Text
        style={[
          styles.body,
          { flex: 1 },
          labelTint ? { backgroundColor: labelTint, borderRadius: 6, paddingHorizontal: 6 } : null,
        ]}
      >
        {label}
      </Text>
      <View
        style={{
          width: 44,
          borderRadius: 20,
          padding: 4,
          backgroundColor: value ? colors.primary : colors.line,
        }}
      >
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 10,
            backgroundColor: colors.white,
            alignSelf: value ? 'flex-end' : 'flex-start',
          }}
        />
      </View>
    </Pressable>
  );
}
export function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {error}
    </Text>
  ) : null;
}
export const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';
export function integerInput(value: string): number {
  if (!/^-?\d+$/.test(value.trim()))
    throw new Error('Enter a whole number. Negative numbers are welcome.');
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('That number is too large.');
  return number;
}
