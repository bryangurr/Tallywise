import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Game, Setup, Settings } from '@tallywise/domain';
import type { Runtime } from './runtime';
import { Button, Card, Choices, ErrorText, Field, integerInput, message, styles } from './ui';

export function SetupScreen({
  runtime,
  initial,
  presetId,
  onCreated,
  onBack,
}: {
  runtime: Runtime;
  initial?: Setup;
  presetId?: string;
  onCreated: (game: Game) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? 'Game night');
  const [players, setPlayers] = useState(initial?.players?.join(', ') ?? 'Player 1, Player 2');
  const [teams, setTeams] = useState(initial?.teams?.join(', ') ?? 'Team 1, Team 2');
  const [gameType, setGameType] = useState<Settings['gameType']>(
    initial?.settings?.gameType ?? 'individual',
  );
  const [trackers, setTrackers] = useState(
    (initial?.trackers ?? [{ name: 'Points', startingValue: 0 }]).map((tracker) => ({
      name: tracker.name,
      startingValue: String(tracker.startingValue ?? 0),
    })),
  );
  const [primary, setPrimary] = useState(String(initial?.primaryTrackerIndex ?? 0));
  const [winRule, setWinRule] = useState<Settings['winRule']>(
    initial?.settings?.winRule ?? 'high_score',
  );
  const [rounds, setRounds] = useState<Settings['rounds']>(initial?.settings?.rounds ?? 'none');
  const [count, setCount] = useState(String(initial?.settings?.plannedRounds ?? 5));
  const [target, setTarget] = useState(String(initial?.settings?.target ?? 100));
  const [error, setError] = useState<string | null>(null);
  const setup = (): Setup => ({
    name,
    players: players
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    teams:
      gameType === 'team'
        ? teams
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
        : [],
    trackers: trackers.map((tracker) => ({
      name: tracker.name,
      startingValue: integerInput(tracker.startingValue),
    })),
    primaryTrackerIndex: Number(primary),
    settings: {
      ...initial?.settings,
      gameType,
      winRule,
      rounds,
      plannedRounds: integerInput(count),
      target: integerInput(target),
    },
  });
  async function perform(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (error) {
      setError(message(error));
    }
  }
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Button title="‹ Back" secondary small onPress={onBack} />
      <Text style={styles.label}>A good game starts here</Text>
      <Text style={styles.title}>{presetId ? 'Edit your preset.' : 'Make room for play.'}</Text>
      <Text style={styles.muted}>
        No account, no fuss. Everything saves on this device as you play.
      </Text>
      <Card>
        <Field label="Game name" value={name} onChangeText={setName} maxLength={80} />
        <Choices
          label="Who is scoring?"
          options={[
            { value: 'individual', label: 'Players' },
            { value: 'team', label: 'Teams' },
          ]}
          value={gameType}
          onChange={setGameType}
        />
        <Field
          label="Players · separated by commas"
          value={players}
          onChangeText={setPlayers}
          multiline
        />
        {gameType === 'team' && (
          <>
            <Field label="Teams · separated by commas" value={teams} onChangeText={setTeams} />
            <Text style={styles.muted}>
              Assign players and a score submitter to each team in game controls.
            </Text>
          </>
        )}
      </Card>
      <Card>
        <Text style={styles.heading}>What are we counting?</Text>
        {trackers.map((tracker, index) => (
          <View key={index} style={{ gap: 10 }}>
            <Field
              label={`Tracker ${index + 1}`}
              value={tracker.name}
              onChangeText={(name) =>
                setTrackers(trackers.map((item, i) => (i === index ? { ...item, name } : item)))
              }
            />
            <Field
              label="Starting value"
              value={tracker.startingValue}
              keyboardType="numbers-and-punctuation"
              onChangeText={(startingValue) =>
                setTrackers(
                  trackers.map((item, i) => (i === index ? { ...item, startingValue } : item)),
                )
              }
            />
          </View>
        ))}
        {trackers.length < 12 && (
          <Button
            title="+ Add a tracker"
            secondary
            onPress={() => setTrackers([...trackers, { name: '', startingValue: '0' }])}
          />
        )}
        {trackers.length > 1 && (
          <Choices
            label="Result tracker"
            options={trackers.map((tracker, index) => ({
              value: String(index),
              label: tracker.name || `Tracker ${index + 1}`,
            }))}
            value={primary}
            onChange={setPrimary}
          />
        )}
      </Card>
      <Card>
        <Choices
          label="How do you win?"
          options={[
            { value: 'high_score', label: 'High score' },
            { value: 'low_score', label: 'Low score' },
            { value: 'target', label: 'Target' },
            { value: 'last_standing', label: 'Last standing' },
          ]}
          value={winRule}
          onChange={setWinRule}
        />
        {winRule === 'target' && (
          <Field
            label="Target"
            value={target}
            onChangeText={setTarget}
            keyboardType="numbers-and-punctuation"
          />
        )}
        {winRule === 'last_standing' && (
          <Text style={styles.muted}>
            Use a life tracker with a starting value above zero. Elimination defaults to zero;
            adjust it in game controls.
          </Text>
        )}
        <Choices
          label="Rounds"
          options={[
            { value: 'none', label: 'No rounds' },
            { value: 'open_ended', label: 'Open-ended' },
            { value: 'fixed', label: 'Fixed count' },
          ]}
          value={rounds}
          onChange={setRounds}
        />
        {rounds === 'fixed' && (
          <Field
            label="Number of rounds"
            value={count}
            onChangeText={setCount}
            keyboardType="number-pad"
          />
        )}
      </Card>
      <ErrorText error={error} />
      {!presetId && (
        <Button
          title="Let’s play →"
          onPress={() => perform(async () => onCreated(await runtime.sessions.create(setup())))}
        />
      )}
      <Button
        title={presetId ? 'Save preset changes' : 'Save as a private preset'}
        secondary
        onPress={() =>
          perform(async () => {
            const preset = await runtime.sessions.savePreset(name, setup(), presetId);
            await runtime.saveCloudPreset(preset);
            onBack();
          })
        }
      />
    </ScrollView>
  );
}
