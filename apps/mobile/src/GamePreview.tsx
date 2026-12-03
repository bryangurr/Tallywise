import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { leaderboard, type Game } from '@tallywise/domain';
import { Button, colors, SheetHandle, styles } from './ui';

export function GamePreview({ game, onClose }: { game: Game; onClose: () => void }) {
  const tracker = game.trackers.find(({ id }) => id === game.settings.primaryTrackerId);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Dismiss game preview"
          onPress={onClose}
        />
        <SafeAreaView
          accessibilityViewIsModal
          edges={['left', 'right', 'bottom']}
          style={{
            backgroundColor: colors.paper,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: '78%',
          }}
        >
          <SheetHandle onDismiss={onClose} />
          <View style={[styles.between, { paddingHorizontal: 22, paddingBottom: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={styles.heading}>
                {game.name}
              </Text>
              <Text style={styles.muted}>{tracker?.name ?? 'Standings'}</Text>
            </View>
            <Button title="Close" small secondary onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 16 }}>
            {leaderboard(game).map((row) => (
              <View
                key={row.subjectId}
                style={[
                  styles.between,
                  { paddingVertical: 12, borderTopWidth: 1, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.body, { flex: 1 }]}>{row.name}</Text>
                <Text style={[styles.body, { fontWeight: '700' }]}>{row.total}</Text>
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
