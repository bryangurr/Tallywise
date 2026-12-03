import { useEffect, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import { useAppState } from './AppState';
import type { AppearancePreference } from './appearance-preference';
import { Button, Card, ErrorText, colors, message, styles } from './ui';
import { hasLocalVoiceModel, removeLocalVoiceModel } from './voice-model';

const appearanceOptions = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Follow system' },
] as const;

export function AppearanceSettings() {
  const { appearance, setAppearance } = useAppState();
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const selected = appearanceOptions.find((option) => option.value === appearance)!;

  async function select(preference: AppearancePreference) {
    setExpanded(false);
    if (preference === appearance) return;
    setSaving(true);
    setError('');
    try {
      await setAppearance(preference);
    } catch {
      setError('Could not save appearance. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Text style={styles.heading}>Appearance</Text>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel="Appearance"
        accessibilityValue={{ text: selected.label }}
        accessibilityState={{ expanded, disabled: saving }}
        disabled={saving}
        onPress={() => setExpanded(!expanded)}
        style={[styles.input, styles.between]}
      >
        <Text style={styles.body}>{selected.label}</Text>
        <SymbolView
          name={
            expanded
              ? { ios: 'chevron.up', android: 'expand_less' }
              : { ios: 'chevron.down', android: 'expand_more' }
          }
          size={18}
          tintColor={colors.ink}
        />
      </Pressable>
      {expanded && (
        <View accessibilityRole="radiogroup" style={styles.input}>
          {appearanceOptions.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: option.value === appearance }}
              onPress={() => void select(option.value)}
              style={[styles.between, { minHeight: 44 }]}
            >
              <Text style={styles.body}>{option.label}</Text>
              {option.value === appearance && (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check' }}
                  size={18}
                  tintColor={colors.ink}
                />
              )}
            </Pressable>
          ))}
        </View>
      )}
      <ErrorText error={error} />
    </Card>
  );
}

export function LanguageModelSettings() {
  const [status, setStatus] = useState<'checking' | 'downloaded' | 'missing' | 'unknown'>(
    'checking',
  );
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void hasLocalVoiceModel().then(
      (downloaded) => {
        if (active) setStatus(downloaded ? 'downloaded' : 'missing');
      },
      () => {
        if (active) setStatus('unknown');
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function remove() {
    setError('');
    try {
      await removeLocalVoiceModel();
      setStatus('missing');
    } catch (caught) {
      setError(`Could not remove the language model. ${message(caught)}`);
    }
  }

  return (
    <Card>
      <Text style={styles.heading}>On-device language model</Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>
        {
          {
            checking: 'Checking download status…',
            downloaded: 'Downloaded',
            missing: 'Not downloaded',
            unknown: 'Could not check download status.',
          }[status]
        }
      </Text>
      {status === 'downloaded' && <Button title="Remove model" danger onPress={remove} />}
      <ErrorText error={error} />
    </Card>
  );
}
