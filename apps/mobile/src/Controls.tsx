import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import {
  previewSettings,
  subjects,
  type Command,
  type Game,
  type Player,
  type Settings,
} from '@tallywise/domain';
import type { GameSessions } from '@tallywise/client';
import {
  Button,
  Card,
  Choices,
  colors,
  Field,
  integerInput,
  KeyboardAvoidingSurface,
  message,
  SheetHandle,
  SheetHeader,
  styles,
  Toggle,
} from './ui';
import { scoreCardBackground } from './score-card-colors';

type Dispatch = (command: Command) => Promise<unknown>;
export function Controls({
  game,
  actorId,
  deviceId,
  dispatch,
  sessions,
  section = 'all',
}: {
  game: Game;
  actorId: string;
  deviceId: string;
  dispatch: Dispatch;
  sessions: GameSessions;
  section?: 'all' | 'people' | 'table_rules' | 'adjustments';
}) {
  const [primary, setPrimary] = useState(game.settings.primaryTrackerId);
  const [winRule, setWinRule] = useState(game.settings.winRule);
  const [target, setTarget] = useState(String(game.settings.target));
  const [threshold, setThreshold] = useState(String(game.settings.threshold));
  const [count, setCount] = useState(String(game.settings.plannedRounds));
  const [newPlayer, setNewPlayer] = useState('');
  const [saveNewPlayer, setSaveNewPlayer] = useState(true);
  const [newTeam, setNewTeam] = useState('');
  const [restoreLife, setRestoreLife] = useState(String(game.settings.threshold + 1));
  const [validation, setValidation] = useState<string | null>(null);
  const set = (patch: Partial<Settings>) => dispatch({ type: 'settings', patch });
  return (
    <>
      {section === 'all' && game.editor.deviceId !== deviceId && (
        <Card>
          <Text style={styles.heading}>Another device is editing</Text>
          <Text style={styles.muted}>
            Taking over may leave unsynced changes on the other device. Those changes are retained
            for review and will not replay automatically.
          </Text>
          <Button
            title="Take over on this device"
            onPress={() => dispatch({ type: 'takeover', acknowledgeUnsynced: true })}
          />
        </Card>
      )}
      {game.lifecycle === 'active' && (
        <>
          {(section === 'all' || section === 'table_rules') && (
            <Card>
              <Text style={styles.heading}>Table rules</Text>
              <Button
                title={game.paused ? 'Resume scoring' : 'Pause scoring'}
                secondary
                onPress={() => dispatch({ type: 'pause', paused: !game.paused })}
              />
              <Text style={styles.muted}>
                Pausing stops scoring while review and game controls remain available.
              </Text>
              <Choices
                label="Player scoring"
                options={[
                  { value: 'host_only', label: 'Host only' },
                  { value: 'direct', label: 'Direct' },
                  { value: 'approval_required', label: 'Approval required' },
                ]}
                value={game.settings.scoringMode}
                onChange={(scoringMode) => {
                  void set({ scoringMode });
                }}
              />
              <Choices
                label="New arrivals"
                options={[
                  { value: 'open', label: 'Open' },
                  { value: 'approval_required', label: 'Approval required' },
                  { value: 'closed', label: 'Closed' },
                ]}
                value={game.settings.joinPolicy}
                onChange={(joinPolicy) => {
                  void set({ joinPolicy });
                }}
              />
              <Toggle
                label="Players can rename themselves"
                value={game.settings.allowSelfNaming}
                onChange={(allowSelfNaming) => {
                  void set({ allowSelfNaming });
                }}
              />
              <Toggle
                label="Allow direct edits of older scores"
                value={game.settings.allowOlderEdits}
                onChange={(allowOlderEdits) => {
                  void set({ allowOlderEdits });
                }}
              />
            </Card>
          )}
          {(section === 'all' || section === 'adjustments') && (
            <Card>
              <Text style={styles.heading}>Adjust this game</Text>
              <Text style={styles.muted}>
                Preview the effect before changing the result rules. Your preset stays as it was.
              </Text>
              {game.trackers.length > 1 && (
                <Choices
                  label="Primary tracker"
                  value={primary}
                  onChange={setPrimary}
                  options={game.trackers.map((tracker) => ({
                    value: tracker.id,
                    label: tracker.name,
                  }))}
                />
              )}
              <Choices
                label="Win rule"
                value={winRule}
                onChange={setWinRule}
                options={[
                  { value: 'high_score', label: 'High score' },
                  { value: 'low_score', label: 'Low score' },
                  { value: 'target', label: 'Target' },
                  { value: 'last_standing', label: 'Last standing' },
                ]}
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
                <>
                  <Field
                    label="Advanced · elimination threshold"
                    value={threshold}
                    onChangeText={setThreshold}
                    keyboardType="numbers-and-punctuation"
                  />
                  <Toggle
                    label="Allow explicit restoration"
                    value={game.settings.allowRestoration}
                    onChange={(allowRestoration) => {
                      void set({ allowRestoration });
                    }}
                  />
                </>
              )}
              {game.settings.rounds === 'fixed' && (
                <Field
                  label="Planned rounds · completed rounds remain"
                  value={count}
                  onChangeText={setCount}
                  keyboardType="number-pad"
                />
              )}
              {validation && <Text style={styles.error}>{validation}</Text>}
              <Button
                title="Preview changes"
                secondary
                onPress={() => {
                  try {
                    const patch = {
                      primaryTrackerId: primary,
                      winRule,
                      target: integerInput(target),
                      threshold: integerInput(threshold),
                      plannedRounds: integerInput(count),
                    };
                    const preview = previewSettings(game, patch);
                    setValidation(null);
                    Alert.alert(
                      'Apply these rules?',
                      `${preview.result.reason}. Suggested winners: ${preview.result.winners.map((id) => subjects(game).find((subject) => subject.id === id)?.name).join(', ') || 'None'}.${preview.newlyEliminated.length ? ` Newly eliminated: ${preview.newlyEliminated.join(', ')}.` : ''}`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Apply',
                          onPress: () => {
                            void set(patch);
                          },
                        },
                      ],
                    );
                  } catch (error) {
                    setValidation(error instanceof Error ? error.message : 'Check these settings.');
                  }
                }}
              />
            </Card>
          )}
          {(section === 'all' || section === 'people') && (
            <Card>
              <Text style={styles.heading}>People at the table</Text>
              {game.players.map((player) => (
                <PlayerControls
                  key={player.id}
                  game={game}
                  player={player}
                  actorId={actorId}
                  dispatch={dispatch}
                />
              ))}
              <Field label="New player name" value={newPlayer} onChangeText={setNewPlayer} />
              <Toggle
                label="Save player to device"
                value={saveNewPlayer}
                onChange={setSaveNewPlayer}
              />
              <Button
                title="Add player"
                secondary
                disabled={!newPlayer.trim()}
                onPress={() => {
                  const cleaned = newPlayer.trim();
                  const add = (name: string) => {
                    void dispatch({ type: 'add_player', name }).then(() => {
                      setNewPlayer('');
                      setSaveNewPlayer(true);
                    });
                  };
                  void (async () => {
                    const duplicate = saveNewPlayer
                      ? (await sessions.savedPlayers()).find(
                          (player) =>
                            player.name.toLocaleLowerCase() === cleaned.toLocaleLowerCase(),
                        )
                      : undefined;
                    if (duplicate) {
                      Alert.alert(
                        'Saved player already exists',
                        `“${duplicate.name}” is already saved on this device.`,
                        [
                          {
                            text: 'Add existing player to this game',
                            onPress: () => add(duplicate.name),
                          },
                          { text: 'Create for this game only', onPress: () => add(cleaned) },
                          { text: 'Cancel', style: 'cancel' },
                        ],
                      );
                      return;
                    }
                    if (saveNewPlayer) await sessions.savePlayer(cleaned);
                    add(cleaned);
                  })().catch((error) => Alert.alert('Could not add player', message(error)));
                }}
              />
            </Card>
          )}
          {game.settings.gameType === 'team' && (section === 'all' || section === 'people') && (
            <Card>
              <Text style={styles.heading}>Team score submitters</Text>
              {game.teams.map((team) => (
                <Choices
                  key={team.id}
                  label={team.name}
                  labelTint={scoreCardBackground(team.color)}
                  value={team.submitterId ?? ''}
                  options={[
                    { value: '', label: 'Host only' },
                    ...game.players
                      .filter((player) => player.teamId === team.id && player.status === 'active')
                      .map((player) => ({
                        value: player.id,
                        label: player.name,
                        tint: scoreCardBackground(player.color),
                      })),
                  ]}
                  onChange={(playerId) => {
                    void dispatch({
                      type: 'team_submitter',
                      teamId: team.id,
                      playerId: playerId || null,
                    });
                  }}
                />
              ))}
              {game.teams
                .filter((team) => team.joinedRound > 1)
                .map((team) => (
                  <Toggle
                    key={team.id}
                    label={`Allow late-entry result eligibility: ${team.name}`}
                    labelTint={scoreCardBackground(team.color)}
                    value={team.eligible}
                    onChange={(eligible) => {
                      void dispatch({ type: 'team', teamId: team.id, eligible });
                    }}
                  />
                ))}
              <Field label="New team name" value={newTeam} onChangeText={setNewTeam} />
              <Button
                title="Add team"
                secondary
                disabled={!newTeam.trim()}
                onPress={async () => {
                  await dispatch({ type: 'add_team', name: newTeam });
                  setNewTeam('');
                }}
              />
            </Card>
          )}
          {(section === 'all' || section === 'people') &&
            game.settings.winRule === 'last_standing' &&
            game.settings.allowRestoration &&
            subjects(game).some((subject) => subject.eliminated) && (
              <Card>
                <Text style={styles.heading}>Back in the game</Text>
                <Field
                  label="Life after restoration"
                  value={restoreLife}
                  onChangeText={setRestoreLife}
                  keyboardType="numbers-and-punctuation"
                />
                {subjects(game)
                  .filter((subject) => subject.eliminated)
                  .map((subject) => (
                    <Button
                      key={subject.id}
                      title={`Restore ${subject.name}`}
                      secondary
                      onPress={() => {
                        try {
                          return dispatch({
                            type: 'restore',
                            subjectId: subject.id,
                            life: integerInput(restoreLife),
                          });
                        } catch (error) {
                          Alert.alert(
                            'Check life value',
                            error instanceof Error ? error.message : 'Enter a whole number.',
                          );
                        }
                      }}
                    />
                  ))}
              </Card>
            )}
          {(section === 'all' || section === 'people') &&
            game.members.some((member) => member.role === 'spectator') && (
              <Card>
                <Text style={styles.heading}>Assign spectator to a player place</Text>
                {game.members
                  .filter((member) => member.role === 'spectator')
                  .map((member) => (
                    <Choices
                      key={member.identityId}
                      label={`Spectator ${member.identityId.slice(0, 8)}`}
                      value={member.playerId ?? ''}
                      options={game.players.map((player) => ({
                        value: player.id,
                        label: player.name,
                        tint: scoreCardBackground(player.color),
                      }))}
                      onChange={(playerId) => {
                        void dispatch({
                          type: 'assign_member',
                          identityId: member.identityId,
                          playerId,
                        });
                      }}
                    />
                  ))}
              </Card>
            )}
        </>
      )}
    </>
  );
}

function PlayerControls({
  game,
  player,
  actorId,
  dispatch,
}: {
  game: Game;
  player: Player;
  actorId: string;
  dispatch: Dispatch;
}) {
  const [name, setName] = useState(player.name);
  const [open, setOpen] = useState(false);
  const savedName = useRef(player.name);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveName = (value: string) => {
    const next = value.trim();
    if (!next || next === savedName.current) return saveQueue.current;
    savedName.current = next;
    saveQueue.current = saveQueue.current
      .catch(() => {})
      .then(async () => {
        await dispatch({ type: 'player', playerId: player.id, name: next });
      })
      .catch((error) => {
        if (savedName.current === next) savedName.current = player.name;
        throw error;
      });
    return saveQueue.current;
  };
  const close = async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    try {
      await saveName(name);
      setOpen(false);
    } catch (error) {
      Alert.alert('Could not save name', message(error));
    }
  };
  const confirmDelete = () =>
    Alert.alert(
      'Delete player?',
      `${name.trim() || player.name}'s scores will be permanently deleted from this game. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void saveName(name)
              .then(() => dispatch({ type: 'remove_player', playerId: player.id }))
              .then(() => setOpen(false))
              .catch((error) => Alert.alert('Could not delete player', message(error)));
          },
        },
      ],
    );
  useEffect(() => {
    if (!open || name.trim() === savedName.current || !name.trim()) return;
    saveTimer.current = setTimeout(() => {
      void saveName(name).catch((error) => Alert.alert('Could not save name', message(error)));
    }, 350);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [name, open, player.name]);
  return (
    <Card style={{ gap: 12, padding: 14, backgroundColor: scoreCardBackground(player.color) }}>
      <View style={styles.between}>
        <Text style={styles.body}>{player.name}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${player.name}`}
          onPress={() => {
            setName(player.name);
            savedName.current = player.name;
            setOpen(true);
          }}
          hitSlop={10}
        >
          <SymbolView name={{ ios: 'pencil', android: 'edit' }} size={22} tintColor={colors.ink} />
        </Pressable>
      </View>
      <Text style={styles.muted}>{player.status.replace('_', ' ')}</Text>
      {player.joinedRound > 1 && (
        <Toggle
          label="Allow late-entry result eligibility"
          labelTint={scoreCardBackground(player.color)}
          value={player.eligible}
          onChange={(eligible) => {
            void dispatch({ type: 'player', playerId: player.id, eligible });
          }}
        />
      )}
      {game.settings.gameType === 'team' && (
        <Choices
          label="Team"
          value={player.teamId ?? ''}
          options={[
            { value: '', label: 'Unassigned' },
            ...game.teams.map((team) => ({
              value: team.id,
              label: team.name,
              tint: scoreCardBackground(team.color),
            })),
          ]}
          onChange={(teamId) => {
            void dispatch({ type: 'assign_team', playerId: player.id, teamId: teamId || null });
          }}
        />
      )}
      {!game.members.some(
        (member) => member.identityId === actorId && member.playerId === player.id,
      ) && (
        <Button
          title="This is my player place"
          small
          secondary
          onPress={() =>
            dispatch({ type: 'assign_member', identityId: actorId, playerId: player.id })
          }
        />
      )}
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        allowSwipeDismissal
        onRequestClose={() => void close()}
      >
        <KeyboardAvoidingSurface>
          <SafeAreaView style={styles.page}>
            <SheetHandle onDismiss={() => void close()} />
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              <SheetHeader
                title="Edit player"
                onClose={() => void close()}
                onDone={() => void close()}
                right={
                  <View style={styles.row}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${name || player.name}`}
                      hitSlop={10}
                      onPress={confirmDelete}
                    >
                      <SymbolView
                        name={{ ios: 'trash', android: 'delete' }}
                        size={22}
                        tintColor={colors.danger}
                      />
                    </Pressable>
                  </View>
                }
              />
              <View style={styles.content}>
                <Field label="Player name" value={name} onChangeText={setName} maxLength={80} />
                <Choices
                  label="Participation"
                  value={player.status === 'view_only' ? 'view_only' : 'active'}
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'view_only', label: 'View-only' },
                  ]}
                  onChange={(status) => {
                    void dispatch({ type: 'player', playerId: player.id, status });
                  }}
                />
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingSurface>
      </Modal>
    </Card>
  );
}
