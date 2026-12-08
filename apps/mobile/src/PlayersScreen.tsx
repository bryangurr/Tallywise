import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SavedPlayer } from '@tallywise/client';
import type { Runtime } from './runtime';
import { Button, Card, colors, ErrorText, Field, message, styles } from './ui';

export function PlayersScreen({ runtime }: { runtime: Runtime }) {
  const [players, setPlayers] = useState<SavedPlayer[]>([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setPlayers(await runtime.sessions.savedPlayers('alphabetical'));
      setError(null);
    } catch (caught) {
      setError(message(caught));
    }
  };
  useEffect(() => {
    void refresh();
    return runtime.sessions.subscribe(() => void refresh());
  }, [runtime]);

  const create = async () => {
    setError(null);
    try {
      await runtime.sessions.savePlayer(name);
      setName('');
      await refresh();
    } catch (caught) {
      setError(message(caught));
    }
  };
  const saveRename = async () => {
    if (!editingId) return;
    setError(null);
    try {
      await runtime.sessions.renameSavedPlayer(editingId, editName);
      setEditingId(null);
      setEditName('');
      await refresh();
    } catch (caught) {
      setError(message(caught));
    }
  };
  const confirmDelete = (player: SavedPlayer) =>
    Alert.alert(
      'Delete Saved player?',
      `${player.name} will be removed from this device’s Saved players. Existing games and their scores will not change.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void runtime.sessions
              .deleteSavedPlayer(player.id)
              .then(refresh)
              .catch((caught) => setError(message(caught)));
          },
        },
      ],
    );

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Players</Text>
      <Text style={styles.muted}>
        Manage Saved players on this device. Changes here do not change players or scores in
        existing games.
      </Text>
      <Card>
        <Field label="New player name" value={name} onChangeText={setName} />
        <Button title="Add Saved player" disabled={!name.trim()} onPress={create} />
      </Card>
      <ErrorText error={error} />
      {!players.length ? (
        <Text style={styles.muted}>
          No Saved players yet. Add a name above to reuse it in future games.
        </Text>
      ) : (
        players.map((player) => (
          <Card key={player.id}>
            {editingId === player.id ? (
              <>
                <Field label="Player name" value={editName} onChangeText={setEditName} />
                <View style={styles.row}>
                  <Button title="Save name" disabled={!editName.trim()} onPress={saveRename} />
                  <Button title="Cancel" secondary onPress={() => setEditingId(null)} />
                </View>
              </>
            ) : (
              <View style={styles.between}>
                <Text style={[styles.body, { flex: 1 }]}>{player.name}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Rename ${player.name}`}
                  hitSlop={10}
                  onPress={() => {
                    setEditingId(player.id);
                    setEditName(player.name);
                    setError(null);
                  }}
                >
                  <SymbolView
                    name={{ ios: 'pencil', android: 'edit' }}
                    size={21}
                    tintColor={colors.ink}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${player.name}`}
                  hitSlop={10}
                  onPress={() => confirmDelete(player)}
                >
                  <SymbolView
                    name={{ ios: 'trash', android: 'delete' }}
                    size={21}
                    tintColor={colors.red}
                  />
                </Pressable>
              </View>
            )}
          </Card>
        ))
      )}
    </ScrollView>
  );
}
