import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import type { Game, Setup, Settings } from '@tallywise/domain';
import type { Preset, SavedPlayer, SavedPlayerSort } from '@tallywise/client';
import type { Runtime } from './runtime';
import { BackSwipeScrollView } from './BackSwipe';
import {
  Button,
  Card,
  Choices,
  colors,
  ErrorText,
  Field,
  integerInput,
  KeyboardAvoidingSurface,
  message,
  SheetHandle,
  SheetHeader,
  styles,
  Toggle,
} from './ui';

type Step = 'name' | 'rules' | 'players';
type RuleSetup = Pick<Setup, 'trackers' | 'primaryTrackerIndex' | 'settings'>;

function localDate() {
  const now = new Date();
  return `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;
}

function gameName(label: string) {
  return `${label} ${localDate()}`;
}

function initialRules(input?: Setup): RuleSetup {
  const life =
    input?.settings?.scoringFormat === 'life' || input?.settings?.winRule === 'last_standing';
  const tracker = input?.trackers?.[input.primaryTrackerIndex ?? 0];
  return {
    trackers: [
      { name: life ? 'Lives' : 'Points', startingValue: tracker?.startingValue ?? (life ? 20 : 0) },
    ],
    primaryTrackerIndex: 0,
    settings: {
      scoringFormat: life ? 'life' : 'score',
      winRule: life
        ? 'last_standing'
        : input?.settings?.winRule === 'low_score'
          ? 'low_score'
          : 'high_score',
      target: input?.settings?.target ?? 100,
      threshold: 0,
      rounds: input?.settings?.rounds ?? 'none',
      plannedRounds: input?.settings?.plannedRounds ?? 5,
    },
  };
}

function equalRules(left: RuleSetup, right: RuleSetup) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function SetupScreen({
  runtime,
  online,
  initial,
  presetId,
  presetName: initialPresetName,
  startAt = 'name',
  onCreated,
  onBack,
}: {
  runtime: Runtime;
  online: boolean;
  initial?: Setup;
  presetId?: string;
  presetName?: string;
  startAt?: Step;
  onCreated: (game: Game) => void;
  onBack: () => void;
}) {
  const generatedDefault = gameName('Game Night');
  const [step, setStep] = useState<Step>(presetId ? 'rules' : startAt);
  const [name, setName] = useState(
    presetId
      ? ''
      : initialPresetName && startAt === 'rules'
        ? gameName(initialPresetName)
        : generatedDefault,
  );
  const [nameIsGenerated, setNameIsGenerated] = useState(true);
  const [gameType, setGameType] = useState<Settings['gameType']>(
    initial?.settings?.gameType ?? 'individual',
  );
  const [rules, setRules] = useState<RuleSetup>(() => initialRules(initial));
  const [baseline, setBaseline] = useState<RuleSetup>(() => initialRules(initial));
  const [rulesDirty, setRulesDirty] = useState(false);
  const [startingValue, setStartingValue] = useState(
    String(initialRules(initial).trackers?.[0]?.startingValue ?? 0),
  );
  const [roundCount, setRoundCount] = useState(String(initial?.settings?.plannedRounds ?? 5));
  const [players, setPlayers] = useState<string[]>([]);
  const [teams, setTeams] = useState<string[]>(['Team 1', 'Team 2']);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [savedPlayers, setSavedPlayers] = useState<SavedPlayer[]>([]);
  const [savedPlayerSort, setSavedPlayerSort] = useState<SavedPlayerSort>('recent');
  const [playerSearch, setPlayerSearch] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [presetName, setPresetName] = useState(initialPresetName ?? '');
  const [modal, setModal] = useState<'presets' | 'save-preset' | 'players' | 'preset-name' | null>(
    null,
  );
  const [pickerTeam, setPickerTeam] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [newPlayer, setNewPlayer] = useState('');
  const [saveNewPlayer, setSaveNewPlayer] = useState(true);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameNameStart, setRenameNameStart] = useState('');
  const [presetNameValue, setPresetNameValue] = useState(initialPresetName ?? '');
  const [presetNameStart, setPresetNameStart] = useState(initialPresetName ?? '');
  const [error, setError] = useState<string | null>(null);
  const life = rules.settings?.scoringFormat === 'life';
  const currentPresetRules = useMemo(() => rules, [rules]);

  async function refreshLists() {
    const [playersSaved, rulePresets] = await Promise.all([
      runtime.sessions.savedPlayers(savedPlayerSort),
      runtime.sessions.presets(),
    ]);
    setSavedPlayers(playersSaved);
    setPresets(rulePresets);
  }
  useEffect(() => {
    void runtime.sessions
      .preference<SavedPlayerSort>('saved-player-sort', 'recent')
      .then(setSavedPlayerSort)
      .catch((caught) => setError(message(caught)));
  }, [runtime]);
  useEffect(() => {
    void refreshLists().catch((caught) => setError(message(caught)));
  }, [runtime, savedPlayerSort]);

  function buildSetup(): Setup {
    return {
      name: name.trim(),
      players,
      teams: gameType === 'team' ? teams : [],
      teamAssignments: gameType === 'team' ? assignments : {},
      ...rules,
      trackers: [{ name: life ? 'Lives' : 'Points', startingValue: integerInput(startingValue) }],
      settings: {
        ...rules.settings,
        gameType,
        ...(rules.settings?.rounds === 'fixed' ? { plannedRounds: integerInput(roundCount) } : {}),
      },
    };
  }

  async function perform(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(message(caught));
    }
  }

  function setRule(
    key: 'winRule' | 'rounds',
    value: 'high_score' | 'low_score' | 'none' | 'open_ended' | 'fixed',
  ) {
    setRulesDirty(true);
    setRules((current) => ({ ...current, settings: { ...current.settings, [key]: value } }));
  }

  function addPlayerToGame(playerName: string, team = pickerTeam) {
    const cleaned = playerName.trim();
    if (!cleaned) return;
    setPlayers((current) =>
      current.some((name) => name.toLocaleLowerCase() === cleaned.toLocaleLowerCase())
        ? current
        : [...current, cleaned],
    );
    if (team) setAssignments((current) => ({ ...current, [cleaned]: team }));
  }

  function applyPreset(preset: Preset) {
    const apply = () => {
      const next = initialRules(preset.setup);
      setRules(next);
      setBaseline(next);
      setRulesDirty(false);
      setStartingValue(String(next.trackers?.[0]?.startingValue ?? 0));
      setRoundCount(String(next.settings?.plannedRounds ?? 5));
      if (nameIsGenerated || !name.trim()) {
        setName(gameName(preset.name));
        setNameIsGenerated(true);
      }
      setModal(null);
    };
    if (!rulesDirty && equalRules(currentPresetRules, baseline)) apply();
    else
      Alert.alert(
        'Replace current rules?',
        'Your rule changes will be replaced. Your game name and player choices will stay as they are.',
        [
          { text: 'Keep editing', style: 'cancel' },
          { text: 'Load preset', onPress: apply },
        ],
      );
  }

  const ruleSummary = (preset: Preset) => {
    const saved = initialRules(preset.setup);
    const style = saved.settings?.scoringFormat === 'life' ? 'Life' : 'Score';
    const round =
      saved.settings?.rounds === 'none'
        ? 'No rounds'
        : saved.settings?.rounds === 'fixed'
          ? `${saved.settings.plannedRounds ?? 5} rounds`
          : 'Open-ended rounds';
    return `${style} · ${round}`;
  };

  const pickerList = (
    pickerTeam
      ? savedPlayers.filter(
          (player) => !players.includes(player.name) || assignments[player.name] !== pickerTeam,
        )
      : savedPlayers.filter((player) => !players.includes(player.name))
  ).filter((player) =>
    player.name.toLocaleLowerCase().includes(playerSearch.trim().toLocaleLowerCase()),
  );
  const savePreset = () =>
    perform(async () => {
      const preset = await runtime.sessions.savePreset(presetNameValue, buildSetup());
      await runtime.saveCloudPreset(preset);
      setPresetName(preset.name);
      await refreshLists();
      setModal(null);
      Alert.alert('Preset saved', `${preset.name} is ready to use.`);
    });
  const saveRename = () =>
    perform(async () => {
      if (renameId?.startsWith('preset:')) {
        const renamed = await runtime.sessions.renamePreset(renameId.slice(7), renameValue);
        await runtime.saveCloudPreset(renamed);
        setPresetName(renamed.name);
      } else if (renameId) await runtime.sessions.renameSavedPlayer(renameId, renameValue);
      setRenameId(null);
      await refreshLists();
    });
  const selectSavedPlayers = () => {
    selected.forEach((player) => addPlayerToGame(player));
    setModal(null);
  };
  const createPlayer = async () => {
    const cleaned = newPlayer.trim();
    if (!cleaned) throw new Error('Give this player a name.');
    const duplicate = saveNewPlayer
      ? savedPlayers.find(
          (player) => player.name.toLocaleLowerCase() === cleaned.toLocaleLowerCase(),
        )
      : undefined;
    if (duplicate) {
      Alert.alert(
        'Saved player already exists',
        `“${duplicate.name}” is already saved on this device.`,
        [
          {
            text: 'Add existing player to this game',
            onPress: () => {
              addPlayerToGame(duplicate.name);
              setNewPlayer('');
              setSaveNewPlayer(true);
              setError(null);
            },
          },
          {
            text: 'Create for this game only',
            onPress: () => {
              addPlayerToGame(cleaned);
              setNewPlayer('');
              setSaveNewPlayer(true);
              setError(null);
            },
          },
          { text: 'Cancel', style: 'cancel' },
        ],
      );
      return;
    }
    if (saveNewPlayer) await runtime.sessions.savePlayer(cleaned);
    addPlayerToGame(cleaned);
    setNewPlayer('');
    setSaveNewPlayer(true);
    setError(null);
    await refreshLists();
  };
  const closeRename = () => {
    if (renameValue.trim() === renameNameStart.trim()) {
      setRenameId(null);
      return;
    }
    Alert.alert('Discard name change?', 'Your unsaved name change will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => setRenameId(null) },
    ]);
  };
  const closeSavePreset = () => {
    if (presetNameValue.trim() === presetNameStart.trim()) {
      setModal(null);
      return;
    }
    Alert.alert('Discard preset?', 'Your unsaved Rule preset will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => setModal(null) },
    ]);
  };
  const closePlayerPicker = () => {
    if (!selected.length && !newPlayer.trim()) {
      setModal(null);
      return;
    }
    Alert.alert('Discard changes?', 'Your player selection has not been added yet.', [
      { text: 'Keep selecting', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => setModal(null) },
    ]);
  };

  function goBack() {
    if (presetId) return onBack();
    if (step === 'players') setStep('rules');
    else if (step === 'rules') setStep('name');
    else onBack();
  }

  return (
    <>
      <BackSwipeScrollView
        onBack={goBack}
        blocked={Boolean(modal || renameId)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.between}>
          <Button title="‹ Back" secondary small onPress={goBack} />
          <Text style={styles.label}>
            {step === 'name' ? '1 of 3' : step === 'rules' ? '2 of 3' : '3 of 3'}
          </Text>
          {presetId && (
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rename Rule preset"
                onPress={() => {
                  setRenameId(`preset:${presetId}`);
                  setRenameValue(presetName);
                  setRenameNameStart(presetName);
                }}
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'pencil', android: 'edit' }}
                  size={21}
                  tintColor={colors.ink}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete Rule preset"
                onPress={() =>
                  Alert.alert(
                    'Delete Rule preset?',
                    `${presetName} and any cloud copy will be permanently deleted. This cannot be undone.`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => {
                          void perform(async () => {
                            const preset = (await runtime.sessions.presets()).find(
                              (item) => item.id === presetId,
                            );
                            if (preset) await runtime.deletePresets([preset], { online });
                            onBack();
                          });
                        },
                      },
                    ],
                  )
                }
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'trash', android: 'delete' }}
                  size={21}
                  tintColor={colors.danger}
                />
              </Pressable>
            </View>
          )}
          {step === 'rules' && !presetId && (
            <Button title="Rule presets" secondary small onPress={() => setModal('presets')} />
          )}
        </View>
        {step === 'name' ? (
          <>
            <Text style={styles.heading}>Game name</Text>
            <Field
              label="Optional game name"
              value={name}
              onChangeText={(value) => {
                setName(value);
                setNameIsGenerated(value === generatedDefault);
              }}
              maxLength={80}
            />
            <Button title="Continue to rules" onPress={() => setStep('rules')} />
          </>
        ) : step === 'rules' ? (
          <>
            <Text style={styles.heading}>{presetId ? 'Edit rule preset' : 'Table rules'}</Text>
            <Card>
              <Choices
                label="Scoring style"
                options={[
                  { value: 'score', label: 'Score' },
                  { value: 'life', label: 'Life' },
                ]}
                value={life ? 'life' : 'score'}
                onChange={(format) => {
                  const nextLife = format === 'life';
                  setRulesDirty(true);
                  setStartingValue(nextLife ? '20' : '0');
                  setRules((current) => ({
                    trackers: [
                      { name: nextLife ? 'Lives' : 'Points', startingValue: nextLife ? 20 : 0 },
                    ],
                    primaryTrackerIndex: 0,
                    settings: {
                      ...current.settings,
                      scoringFormat: format,
                      winRule: nextLife ? 'last_standing' : 'high_score',
                      threshold: 0,
                    },
                  }));
                }}
              />
              {!life && (
                <Choices
                  label="Winning score"
                  options={[
                    { value: 'high_score', label: 'High score' },
                    { value: 'low_score', label: 'Low score' },
                  ]}
                  value={rules.settings?.winRule === 'low_score' ? 'low_score' : 'high_score'}
                  onChange={(value) => setRule('winRule', value)}
                />
              )}
              <Field
                label={life ? 'Starting lives' : 'Starting score'}
                value={startingValue}
                keyboardType="numbers-and-punctuation"
                onChangeText={(value) => {
                  setStartingValue(value);
                  setRulesDirty(true);
                }}
              />
              <Choices
                label="Rounds"
                options={[
                  { value: 'none', label: 'No rounds' },
                  { value: 'open_ended', label: 'Open-ended' },
                  { value: 'fixed', label: 'Fixed count' },
                ]}
                value={rules.settings?.rounds ?? 'none'}
                onChange={(value) => setRule('rounds', value)}
              />
              {rules.settings?.rounds === 'fixed' && (
                <Field
                  label="Number of rounds"
                  value={roundCount}
                  keyboardType="number-pad"
                  onChangeText={(value) => {
                    setRoundCount(value);
                    setRulesDirty(true);
                  }}
                />
              )}
            </Card>
            <Button
              title="Save as a private preset"
              outline
              onPress={() => {
                setPresetNameValue(name.trim() || gameName('Game Night'));
                setPresetNameStart(name.trim() || gameName('Game Night'));
                setModal('save-preset');
              }}
            />
            {presetId ? (
              <Button
                title="Save changes"
                onPress={() =>
                  perform(async () => {
                    const saved = await runtime.sessions.savePreset(
                      presetName || 'Rules',
                      buildSetup(),
                      presetId,
                    );
                    await runtime.saveCloudPreset(saved);
                    onBack();
                  })
                }
              />
            ) : (
              <Button title="Continue to players and teams" onPress={() => setStep('players')} />
            )}
          </>
        ) : (
          <>
            <Text style={styles.heading}>Players and teams</Text>
            <Choices
              label="Scoring for"
              options={[
                { value: 'individual', label: 'Individual players' },
                { value: 'team', label: 'Teams' },
              ]}
              value={gameType}
              onChange={(value) => setGameType(value)}
            />
            {gameType === 'individual' ? (
              <>
                <Text style={styles.label}>Players in this Game session</Text>
                {!players.length && (
                  <Text style={styles.muted}>
                    No players added yet. Tap Add Player to get started.
                  </Text>
                )}
                {players.map((player) => (
                  <Card key={player}>
                    <View style={styles.between}>
                      <Text style={styles.body}>{player}</Text>
                      <Button
                        title="Remove"
                        secondary
                        small
                        onPress={() =>
                          setPlayers((current) => current.filter((item) => item !== player))
                        }
                      />
                    </View>
                  </Card>
                ))}
                <Button
                  title="Add Player"
                  secondary
                  onPress={() => {
                    setPickerTeam(null);
                    setSelected([]);
                    setPlayerSearch('');
                    setNewPlayer('');
                    setSaveNewPlayer(true);
                    setError(null);
                    setModal('players');
                  }}
                />
              </>
            ) : (
              <>
                <Text style={styles.muted}>
                  Teams can start without players. Add players to a team when useful.
                </Text>
                {teams.map((team, index) => (
                  <Card key={`${team}-${index}`}>
                    <Field
                      label={`Team ${index + 1}`}
                      value={team}
                      onChangeText={(value) => {
                        const previous = team;
                        setTeams((current) =>
                          current.map((item, i) => (i === index ? value : item)),
                        );
                        setAssignments((current) =>
                          Object.fromEntries(
                            Object.entries(current).map(([player, assigned]) => [
                              player,
                              assigned === previous ? value : assigned,
                            ]),
                          ),
                        );
                      }}
                    />
                    {players
                      .filter((player) => assignments[player] === team)
                      .map((player) => (
                        <View key={player} style={styles.between}>
                          <Text style={styles.muted}>{player}</Text>
                          <Button
                            title="Unassign"
                            small
                            secondary
                            onPress={() =>
                              setAssignments((current) => {
                                const next = { ...current };
                                delete next[player];
                                return next;
                              })
                            }
                          />
                        </View>
                      ))}
                    <View style={styles.row}>
                      <Button
                        title="Add players"
                        small
                        secondary
                        onPress={() => {
                          setPickerTeam(team);
                          setSelected([]);
                          setPlayerSearch('');
                          setNewPlayer('');
                          setSaveNewPlayer(true);
                          setError(null);
                          setModal('players');
                        }}
                      />
                      {teams.length > 1 && (
                        <Button
                          title="Remove team"
                          small
                          danger
                          onPress={() => {
                            const assigned = players.filter(
                              (player) => assignments[player] === team,
                            );
                            const remove = () => {
                              setTeams((current) => current.filter((_, i) => i !== index));
                              setAssignments((current) =>
                                Object.fromEntries(
                                  Object.entries(current).filter(
                                    ([, assignedTeam]) => assignedTeam !== team,
                                  ),
                                ),
                              );
                            };
                            if (assigned.length)
                              Alert.alert(
                                'Remove this team?',
                                `${assigned.join(', ')} will stay in the game without a team.`,
                                [
                                  { text: 'Cancel', style: 'cancel' },
                                  { text: 'Remove team', style: 'destructive', onPress: remove },
                                ],
                              );
                            else remove();
                          }}
                        />
                      )}
                    </View>
                  </Card>
                ))}
                <Button
                  title="+ Add a team"
                  secondary
                  onPress={() => setTeams((current) => [...current, `Team ${current.length + 1}`])}
                />
                <Button
                  title="Add a new player"
                  secondary
                  onPress={() => {
                    setPickerTeam(null);
                    setSelected([]);
                    setPlayerSearch('');
                    setNewPlayer('');
                    setSaveNewPlayer(true);
                    setError(null);
                    setModal('players');
                  }}
                />
                {players
                  .filter((player) => !assignments[player])
                  .map((player) => (
                    <Text key={player} style={styles.muted}>
                      {player} · no team
                    </Text>
                  ))}
                {players.length > 0 && (
                  <Button
                    title="Remove all players"
                    small
                    secondary
                    onPress={() => {
                      setPlayers([]);
                      setAssignments({});
                    }}
                  />
                )}
              </>
            )}
            <ErrorText error={error} />
            <Button
              title="Start game"
              disabled={gameType === 'individual' && players.length === 0}
              onPress={() =>
                perform(async () => onCreated(await runtime.sessions.create(buildSetup())))
              }
            />
          </>
        )}
        <ErrorText error={error} />
      </BackSwipeScrollView>

      <Modal
        visible={modal === 'presets'}
        animationType="slide"
        presentationStyle="pageSheet"
        allowSwipeDismissal
        onRequestClose={() => setModal(null)}
      >
        <SafeAreaView style={styles.page}>
          <SheetHandle onDismiss={() => setModal(null)} />
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <SheetHeader
              title="Rule presets"
              onClose={() => setModal(null)}
              onDone={() => setModal(null)}
            />
            {!presets.length ? (
              <Text style={styles.muted}>No rule presets saved yet.</Text>
            ) : (
              presets.map((preset) => (
                <Card key={preset.id}>
                  <Text style={styles.heading}>{preset.name}</Text>
                  <Text style={styles.muted}>{ruleSummary(preset)}</Text>
                  <Button title="Load rules" onPress={() => applyPreset(preset)} />
                </Card>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={modal === 'save-preset'}
        animationType="slide"
        transparent
        onRequestClose={closeSavePreset}
      >
        <KeyboardAvoidingSurface>
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
            <Card style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}>
              <SheetHandle onDismiss={closeSavePreset} />
              <SheetHeader title="Save Rule preset" onClose={closeSavePreset} onDone={savePreset} />
              <Field
                label="Preset name"
                value={presetNameValue}
                onChangeText={setPresetNameValue}
              />
            </Card>
          </View>
        </KeyboardAvoidingSurface>
      </Modal>

      <Modal
        visible={modal === 'players'}
        animationType="slide"
        presentationStyle="pageSheet"
        allowSwipeDismissal
        onRequestClose={closePlayerPicker}
      >
        <SafeAreaView style={styles.page}>
          <SheetHandle onDismiss={closePlayerPicker} />
          <ScrollView
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <SheetHeader
              title={pickerTeam ? `Players for ${pickerTeam}` : 'Saved players'}
              onClose={closePlayerPicker}
              onDone={selectSavedPlayers}
            />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Search Saved players"
                  value={playerSearch}
                  onChangeText={setPlayerSearch}
                  autoCapitalize="none"
                />
              </View>
              <Button
                title={savedPlayerSort === 'recent' ? 'Sort: Most recently used' : 'Sort: A–Z'}
                small
                secondary
                onPress={() =>
                  Alert.alert('Sort Saved players', 'Choose how Saved players are ordered.', [
                    {
                      text: 'Most recently used',
                      onPress: () => {
                        void perform(async () => {
                          await runtime.sessions.setPreference('saved-player-sort', 'recent');
                          setSavedPlayerSort('recent');
                        });
                      },
                    },
                    {
                      text: 'Alphabetical A–Z',
                      onPress: () => {
                        void perform(async () => {
                          await runtime.sessions.setPreference('saved-player-sort', 'alphabetical');
                          setSavedPlayerSort('alphabetical');
                        });
                      },
                    },
                    { text: 'Cancel', style: 'cancel' },
                  ])
                }
              />
            </View>
            {!pickerList.length && (
              <Text style={styles.muted}>No Saved players to choose yet.</Text>
            )}
            {pickerList.map((player) => (
              <Pressable
                key={player.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected.includes(player.name) }}
                onPress={() =>
                  setSelected((current) =>
                    current.includes(player.name)
                      ? current.filter((name) => name !== player.name)
                      : [...current, player.name],
                  )
                }
                style={[styles.between, { paddingVertical: 12 }]}
              >
                <View style={styles.row}>
                  <SymbolView
                    name={{
                      ios: selected.includes(player.name) ? 'checkmark.square.fill' : 'square',
                      android: selected.includes(player.name)
                        ? 'check_box'
                        : 'check_box_outline_blank',
                    }}
                    size={21}
                    tintColor={colors.ink}
                  />
                  <Text style={styles.body}>{player.name}</Text>
                </View>
              </Pressable>
            ))}
            <Button
              title={pickerTeam ? 'Add selected to team' : 'Add selected players'}
              onPress={selectSavedPlayers}
            />
            <Card>
              <Field label="New player name" value={newPlayer} onChangeText={setNewPlayer} />
              <Toggle
                label="Save player to device"
                value={saveNewPlayer}
                onChange={setSaveNewPlayer}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                <Button title="Create player" onPress={() => perform(createPlayer)} />
              </View>
              <ErrorText error={error} />
            </Card>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={Boolean(renameId)}
        animationType="slide"
        transparent
        onRequestClose={closeRename}
      >
        <KeyboardAvoidingSurface>
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
            <Card style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}>
              <SheetHandle onDismiss={closeRename} />
              <SheetHeader
                title={
                  renameId?.startsWith('preset:') ? 'Rename Rule preset' : 'Rename Saved player'
                }
                onClose={closeRename}
                onDone={saveRename}
              />
              <Field label="Name" value={renameValue} onChangeText={setRenameValue} />
            </Card>
          </View>
        </KeyboardAvoidingSurface>
      </Modal>
    </>
  );
}
