import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, colors, Field, SheetHandle, SheetHeader, styles } from './ui';
import type { VoiceDraftRow, VoiceSubject } from './voice-score-entry';

export type VoiceRowResult = 'recorded' | 'failed' | 'ready';

export function VoiceReviewSheet({
  sample,
  transcript: initialTranscript,
  initialRows,
  subjects,
  roundActive = false,
  processing = false,
  interpretationError,
  onClose,
  onRecord,
  onNicknameConfirmed,
}: {
  sample: boolean;
  transcript: string;
  initialRows: VoiceDraftRow[];
  subjects: VoiceSubject[];
  roundActive?: boolean;
  processing?: boolean;
  interpretationError?: string;
  onClose: () => void;
  onRecord?: (row: VoiceDraftRow) => Promise<void>;
  onNicknameConfirmed?: (nickname: string, subjectId: string) => void | Promise<void>;
}) {
  const [transcript, setTranscript] = useState(initialTranscript);
  const [rows, setRows] = useState(initialRows);
  const [results, setResults] = useState<Record<string, VoiceRowResult>>({});
  const [notice, setNotice] = useState('');
  const subjectById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects],
  );
  const duplicateSelected = useMemo(() => {
    if (!roundActive) return false;
    const selected = rows.filter((row) => row.selected && row.subjectId);
    return selected.some((row, index) =>
      selected.slice(index + 1).some((other) => other.subjectId === row.subjectId),
    );
  }, [roundActive, rows]);

  useEffect(() => {
    setTranscript(initialTranscript);
    setRows(initialRows);
    setResults({});
    setNotice('');
  }, [initialRows, initialTranscript]);

  function updateRow(id: string, patch: Partial<VoiceDraftRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    if (patch.value !== undefined || patch.subjectId !== undefined) {
      setResults((current) => ({ ...current, [id]: 'ready' }));
    }
  }

  async function recordSelected() {
    if (!onRecord || sample) {
      onClose();
      return;
    }
    setNotice('');
    let failed = false;
    for (const row of rows) {
      const result = results[row.id];
      if (!row.selected || result === 'recorded') continue;
      if (!row.subjectId || row.value === null || !Number.isSafeInteger(row.value)) continue;
      try {
        await onRecord(row);
        setResults((current) => ({ ...current, [row.id]: 'recorded' }));
      } catch {
        failed = true;
        setResults((current) => ({ ...current, [row.id]: 'failed' }));
      }
    }
    setNotice(
      failed
        ? 'Some score changes could not be recorded. Retry the failed rows.'
        : duplicateSelected
          ? 'Choose one score change per player or team for this round.'
          : 'Selected score changes recorded.',
    );
    if (!failed && !duplicateSelected) onClose();
  }

  async function chooseSubject(row: VoiceDraftRow, subject: VoiceSubject) {
    try {
      if (row.spokenName) await onNicknameConfirmed?.(row.spokenName, subject.id);
    } catch {
      setNotice(
        'This correction will work for the current batch, but the nickname could not be saved.',
      );
    }
    updateRow(row.id, { subjectId: subject.id, issue: null });
  }

  return (
    <SafeAreaView style={styles.page}>
      <SheetHandle onDismiss={onClose} />
      <SheetHeader
        title={sample ? 'Sample voice entry' : 'Review voice scores'}
        onClose={onClose}
        onDone={onClose}
      />
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {processing && (
          <View style={[styles.row, { justifyContent: 'center' }]}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.body}>Interpreting on this device…</Text>
          </View>
        )}
        {interpretationError && (
          <Card style={{ backgroundColor: colors.warningFill }}>
            <Text style={styles.body}>{interpretationError}</Text>
            <Text style={styles.muted}>
              The suggestions below use basic parsing. Check each row before recording.
            </Text>
          </Card>
        )}
        {sample && (
          <Card style={{ backgroundColor: colors.warningFill }}>
            <Text style={styles.label}>Sample data</Text>
            <Text style={styles.body}>
              This preview is for practice. It will not change the game.
            </Text>
          </Card>
        )}
        <Field
          label="Transcript"
          value={transcript}
          onChangeText={setTranscript}
          multiline
          style={{ minHeight: 82, textAlignVertical: 'top' }}
        />
        {rows.map((row) => {
          const result = results[row.id] ?? 'ready';
          const currentSubject = row.subjectId ? subjectById.get(row.subjectId) : null;
          const valid =
            Boolean(currentSubject) && row.value !== null && Number.isSafeInteger(row.value);
          return (
            <Card key={row.id}>
              <View style={styles.between}>
                <Text style={styles.label}>Score change</Text>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: row.selected }}
                  accessibilityLabel={`${row.selected ? 'Deselect' : 'Select'} ${row.spokenName || 'score row'}`}
                  onPress={() => updateRow(row.id, { selected: !row.selected })}
                >
                  <Text style={styles.body}>{row.selected ? '☑ Selected' : '☐ Skipped'}</Text>
                </Pressable>
              </View>
              <TextInput
                accessibilityLabel="Player or team name"
                value={currentSubject?.name ?? row.spokenName}
                onChangeText={(spokenName) =>
                  updateRow(row.id, { spokenName, subjectId: null, issue: 'unknown_name' })
                }
                placeholder="Player or team"
                style={styles.input}
              />
              <TextInput
                accessibilityLabel="Signed score change"
                value={row.value === null ? '' : String(row.value)}
                onChangeText={(value) => {
                  const parsed = /^-?\d+$/.test(value) ? Number(value) : null;
                  updateRow(row.id, {
                    value: Number.isSafeInteger(parsed) ? parsed : null,
                    issue: Number.isSafeInteger(parsed) ? null : 'invalid_value',
                  });
                }}
                keyboardType="numbers-and-punctuation"
                placeholder="Signed score change"
                style={styles.input}
              />
              {!currentSubject && (
                <View style={styles.row}>
                  {subjects.map((subject) => (
                    <Button
                      key={subject.id}
                      title={`Match to ${subject.name}`}
                      small
                      secondary
                      onPress={() => void chooseSubject(row, subject)}
                    />
                  ))}
                </View>
              )}
              {row.issue && <Text style={styles.error}>{issueText(row.issue)}</Text>}
              {!valid && row.selected && (
                <Text style={styles.error}>
                  Choose a current player or team and enter a whole number.
                </Text>
              )}
              {result === 'recorded' && <Text style={{ color: colors.success }}>Recorded</Text>}
              {result === 'failed' && (
                <Text style={styles.error}>Not recorded. You can retry this row.</Text>
              )}
              <View style={styles.row}>
                <Button
                  title={row.selected ? 'Remove row' : 'Remove'}
                  danger
                  small
                  onPress={() => setRows((current) => current.filter((item) => item.id !== row.id))}
                />
              </View>
            </Card>
          );
        })}
        {duplicateSelected && (
          <Text style={styles.error}>
            This game scores one value per Player or Team in each round. Deselect repeats and keep
            one value for each.
          </Text>
        )}
        {notice ? <Text style={styles.muted}>{notice}</Text> : null}
        <Button
          title={sample ? 'Close sample' : 'Record selected score changes'}
          onPress={() => void recordSelected()}
          disabled={
            processing ||
            (!sample &&
              (!rows.some(
                (row) =>
                  row.selected &&
                  row.subjectId &&
                  row.value !== null &&
                  Number.isSafeInteger(row.value),
              ) ||
                !onRecord ||
                duplicateSelected))
          }
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function issueText(issue: NonNullable<VoiceDraftRow['issue']>) {
  switch (issue) {
    case 'unknown_name':
      return 'Name not found in this game. Choose a current player or team.';
    case 'ambiguous_name':
      return 'More than one player or team has this name. Choose the right one.';
    case 'invalid_value':
      return 'Score change must be a whole number.';
    case 'repeated_name':
      return 'This player or team appears more than once in this recording.';
  }
}
