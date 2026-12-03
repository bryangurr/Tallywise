import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { Preset } from '@tallywise/client';
import { createLatestRefresh } from './latest-refresh';
import type { Runtime } from './runtime';
import { Button, Card, colors, ErrorText, message, styles } from './ui';

export function PresetLibrary({
  runtime,
  online,
  onNew,
  onStart,
  onEdit,
}: {
  runtime: Runtime;
  online: boolean;
  onNew: () => void;
  onStart: (preset: Preset) => void;
  onEdit: (preset: Preset) => void;
}) {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [layout, setLayout] = useState<'cards' | 'list'>('cards');
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const refresh = createLatestRefresh();
    const refreshPresets = () =>
      void refresh(
        () => runtime.sessions.presets(),
        (presets) => {
          setPresets(presets);
          setLoaded(true);
          setError(null);
        },
      ).catch((error) => setError(message(error)));
    refreshPresets();
    void runtime.sessions
      .preference<'cards' | 'list'>('preset-layout', 'cards')
      .then(setLayout)
      .catch((error) => setError(message(error)));
    return runtime.sessions.subscribe(refreshPresets);
  }, [runtime]);

  function togglePreset(id: string) {
    setSelection((previous) => {
      if (!previous) return null;
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectedPresets = presets.filter((preset) => selection?.has(preset.id));
  const count = selectedPresets.length;
  function confirmDelete() {
    const label = `${count} rule preset${count === 1 ? '' : 's'}`;
    Alert.alert(
      `Delete ${label}?`,
      'Selected presets and any cloud copies will be permanently deleted. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            void runtime
              .deletePresets(selectedPresets, { online })
              .then(() => setSelection(null))
              .catch((error) => Alert.alert('Could not delete rule presets', message(error)))
              .finally(() => setDeleting(false));
          },
        },
      ],
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.between}>
        <Text style={styles.heading}>Rule presets</Text>
        <Button
          title={selection ? 'Cancel' : 'Edit'}
          secondary
          small
          disabled={deleting || (!selection && !presets.length)}
          onPress={() => setSelection(selection ? null : new Set())}
        />
      </View>
      <ErrorText error={error} />
      {selection ? (
        <View style={styles.between}>
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {count} selected
          </Text>
          <Button
            title={deleting ? 'Deleting…' : 'Delete selected'}
            danger
            small
            disabled={!count || deleting}
            onPress={confirmDelete}
          />
        </View>
      ) : (
        <>
          <Text style={styles.muted}>Start a game with saved rules or edit a preset.</Text>
          <View
            style={[
              styles.row,
              {
                alignSelf: 'flex-start',
                backgroundColor: colors.soft,
                borderRadius: 100,
                padding: 4,
              },
            ]}
          >
            {(['cards', 'list'] as const).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityLabel={option === 'cards' ? 'Card view' : 'List view'}
                accessibilityState={{ selected: layout === option }}
                onPress={() => {
                  setLayout(option);
                  void runtime.sessions
                    .setPreference('preset-layout', option)
                    .catch((error) => setError(message(error)));
                }}
                style={{
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: layout === option ? colors.primary : 'transparent',
                }}
              >
                <SymbolView
                  name={{
                    ios: option === 'cards' ? 'square.grid.2x2' : 'list.bullet',
                    android: option === 'cards' ? 'grid_view' : 'format_list_bulleted',
                  }}
                  size={21}
                  tintColor={layout === option ? colors.primaryText : colors.ink}
                />
              </Pressable>
            ))}
          </View>
          <Button title="Start a game" onPress={onNew} />
        </>
      )}
      {loaded && !presets.length && (
        <Text style={styles.muted}>Save rules as a preset to reuse them in a future game.</Text>
      )}
      {presets.map((preset) => {
        const selected = selection?.has(preset.id) ?? false;
        const settings = preset.setup.settings;
        const rounds = settings?.rounds;
        const summary = (
          <Text style={styles.muted}>
            {settings?.scoringFormat === 'life' ? 'Life' : 'Score'} ·{' '}
            {rounds === 'fixed'
              ? `${settings?.plannedRounds ?? 5} rounds`
              : rounds === 'open_ended'
                ? 'Open-ended rounds'
                : 'No rounds'}
          </Text>
        );
        const edit = (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${preset.name}`}
            onPress={() => onEdit(preset)}
            hitSlop={10}
          >
            <SymbolView
              name={{ ios: 'pencil', android: 'edit' }}
              size={21}
              tintColor={colors.ink}
            />
          </Pressable>
        );
        return (
          <Card
            key={preset.id}
            style={layout === 'list' ? { paddingVertical: 12, paddingHorizontal: 14 } : undefined}
          >
            {selection ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={preset.name}
                accessibilityState={{ checked: selected }}
                disabled={deleting}
                onPress={() => togglePreset(preset.id)}
                style={styles.between}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heading}>{preset.name}</Text>
                  {summary}
                </View>
                <SymbolView
                  name={{
                    ios: selected ? 'checkmark.square.fill' : 'square',
                    android: selected ? 'check_box' : 'check_box_outline_blank',
                  }}
                  size={24}
                  tintColor={selected ? colors.primary : colors.ink}
                />
              </Pressable>
            ) : layout === 'list' ? (
              <View style={[styles.row, { flexWrap: 'nowrap' }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heading}>{preset.name}</Text>
                  {summary}
                </View>
                <Button title="Start" small onPress={() => onStart(preset)} />
                {edit}
              </View>
            ) : (
              <>
                <View style={[styles.between, { alignItems: 'flex-start' }]}>
                  <Text style={[styles.heading, { flex: 1 }]}>{preset.name}</Text>
                  {edit}
                </View>
                {summary}
                <Button title="Start" small onPress={() => onStart(preset)} />
              </>
            )}
          </Card>
        );
      })}
    </ScrollView>
  );
}
