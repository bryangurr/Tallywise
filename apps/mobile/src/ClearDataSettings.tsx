import { useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { canReachInternet } from './network';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable, Text, View } from 'react-native';
import { useAppState } from './AppState';
import {
  clearDataCategories,
  clearDataLocations,
  type ClearDataCategory,
  type ClearDataLocation,
} from './clear-data';
import type { Runtime } from './runtime';
import { Button, Card, colors, ErrorText, message, styles } from './ui';

const categories = Object.keys(clearDataCategories) as ClearDataCategory[];
const locations = Object.keys(clearDataLocations) as ClearDataLocation[];
const locationDescriptions = {
  local: 'from this device',
  server: 'from your account on the server',
  both: 'from this device and your account on the server',
};

export function ClearDataSettings({ runtime, signedIn }: { runtime: Runtime; signedIn: boolean }) {
  const { online } = useAppState();
  const [expanded, setExpanded] = useState(false);
  const [selection, setSelection] = useState<ClearDataCategory[]>([]);
  const [location, setLocation] = useState<ClearDataLocation>('local');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const unavailable =
    location !== 'local' &&
    (!signedIn
      ? 'Sign in to clear server data.'
      : !online
        ? 'Connect to the internet to clear server data.'
        : '');

  function reset() {
    setExpanded(false);
    setSelection([]);
    setLocation('local');
  }

  async function clear() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const network = location === 'local' ? null : await NetInfo.fetch();
      const failures = await runtime.clearData(selection, location, {
        online: canReachInternet(network),
      });
      if (failures.length) {
        setError(
          ['Some data could not be cleared. You can retry the same selection.', ...failures].join(
            '\n\n',
          ),
        );
        return;
      }
      setStatus('Selected data cleared.');
      reset();
    } catch (caught) {
      setError(message(caught));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function confirm() {
    const names = categories
      .filter((category) => selection.includes(category))
      .map((category) => clearDataCategories[category]);
    const impact =
      location !== 'local' && (selection.includes('ongoing') || selection.includes('past'))
        ? ' Shared games you host will be deleted for everyone.'
        : '';
    Alert.alert(
      `Confirm Clear Data · ${clearDataLocations[location]}`,
      `Permanently clear ${names.join(', ')} ${locationDescriptions[location]}? This cannot be undone.${impact}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear data', style: 'destructive', onPress: () => void clear() },
      ],
    );
  }

  return (
    <Card>
      {!expanded ? (
        <Button
          title="Clear Data"
          danger
          onPress={() => {
            setStatus('');
            setError('');
            setExpanded(true);
          }}
        />
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            Clear Data
          </Text>
          <Text style={styles.body}>Choose what to clear</Text>
          {categories.map((category) => {
            const checked = selection.includes(category);
            const deviceOnly = category === 'players' && location === 'server';
            const disabled = busy || deviceOnly;
            return (
              <Pressable
                key={category}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled }}
                disabled={disabled}
                onPress={() => {
                  setError('');
                  setSelection((current) =>
                    checked ? current.filter((item) => item !== category) : [...current, category],
                  );
                }}
                style={[styles.between, { minHeight: 44 }]}
              >
                <Text style={deviceOnly ? styles.muted : styles.body}>
                  {clearDataCategories[category]}
                  {deviceOnly ? ' (device only)' : ''}
                </Text>
                <SymbolView
                  name={{
                    ios: checked ? 'checkmark.square.fill' : 'square',
                    android: checked ? 'check_box' : 'check_box_outline_blank',
                  }}
                  size={24}
                  tintColor={checked ? colors.primary : deviceOnly ? colors.muted : colors.ink}
                />
              </Pressable>
            );
          })}
          <Text style={styles.body}>Choose where to clear it</Text>
          <View accessibilityRole="radiogroup">
            {locations.map((option) => {
              const checked = option === location;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked, disabled: busy }}
                  disabled={busy}
                  onPress={() => {
                    setError('');
                    setLocation(option);
                    if (option === 'server')
                      setSelection((current) =>
                        current.filter((category) => category !== 'players'),
                      );
                  }}
                  style={[styles.between, { minHeight: 44 }]}
                >
                  <Text style={styles.body}>{clearDataLocations[option]}</Text>
                  <SymbolView
                    name={{
                      ios: checked ? 'largecircle.fill.circle' : 'circle',
                      android: checked ? 'radio_button_checked' : 'radio_button_unchecked',
                    }}
                    size={24}
                    tintColor={checked ? colors.primary : colors.ink}
                  />
                </Pressable>
              );
            })}
          </View>
          {!!unavailable && <Text style={styles.muted}>{unavailable}</Text>}
          <View style={styles.row}>
            <Button title="Cancel" secondary disabled={busy} onPress={reset} />
            <Button
              title={busy ? 'Clearing…' : 'Continue'}
              danger
              disabled={busy || selection.length === 0 || !!unavailable}
              onPress={confirm}
            />
          </View>
          <ErrorText error={error} />
        </>
      )}
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {status}
        </Text>
      )}
    </Card>
  );
}
