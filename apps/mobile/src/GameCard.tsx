import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, PanResponder, Pressable, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SavedGame } from '@tallywise/client';
import { GameCardGestures, gameCardDeleteWidth } from './game-card-gestures';
import { Card, colors, styles } from './ui';

export function GameCard({
  record,
  onOpen,
  onPreview,
  onDelete,
  selection,
}: {
  record: SavedGame;
  onOpen: (id: string) => void;
  onPreview?: (id: string) => void;
  onDelete?: () => void;
  selection?: { checked: boolean; disabled: boolean; hostOnly: boolean };
}) {
  const { game } = record;
  const [gestures] = useState(() => new GameCardGestures());
  const [translation] = useState(() => new Animated.Value(0));
  const [revealed, setRevealed] = useState(false);
  const deletable = Boolean(onDelete);
  const settle = useCallback(
    (toValue: number) => {
      Animated.spring(translation, {
        toValue,
        useNativeDriver: true,
        overshootClamping: true,
      }).start();
    },
    [translation],
  );
  const swipe = useMemo(() => {
    const followTouch = (x: number) => translation.setValue(gestures.translationAt(x));
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        if (nativeEvent.touches.length === 1) {
          gestures.startTouch(nativeEvent.pageX, nativeEvent.pageY);
        }
        return false;
      },
      onMoveShouldSetPanResponderCapture: ({ nativeEvent }) =>
        nativeEvent.touches.length === 1 &&
        gestures.shouldSwipe(nativeEvent.pageX, nativeEvent.pageY, deletable),
      onPanResponderGrant: ({ nativeEvent }) => followTouch(nativeEvent.pageX),
      onPanResponderMove: ({ nativeEvent }) => followTouch(nativeEvent.pageX),
      onPanResponderRelease: ({ nativeEvent }) => {
        settle(gestures.settleSwipe(nativeEvent.pageX));
        setRevealed(gestures.revealed);
      },
      onPanResponderTerminate: () => settle(gestures.restingTranslation),
    });
  }, [deletable, gestures, settle, translation]);

  useEffect(() => {
    if (!deletable) {
      gestures.closeSwipe();
      translation.setValue(0);
      setRevealed(false);
    }
    return () => translation.stopAnimation();
  }, [deletable, gestures, translation]);

  const closeSwipe = () => {
    gestures.closeSwipe();
    setRevealed(false);
    settle(0);
  };
  const openPreview = () => {
    if (!onPreview) return;
    closeSwipe();
    onPreview(game.id);
  };
  const activateCard = () => {
    if (gestures.revealed) closeSwipe();
    else onOpen(game.id);
  };
  const activateDelete = () => {
    if (!onDelete) return;
    closeSwipe();
    onDelete();
  };
  const count = game.settings.gameType === 'team' ? game.teams.length : game.players.length;
  const noun = game.settings.gameType === 'team' ? 'team' : 'player';

  return (
    <View {...swipe.panHandlers} style={{ borderRadius: 20, overflow: 'hidden' }}>
      {onDelete && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete game"
          accessibilityElementsHidden={!revealed}
          importantForAccessibility={revealed ? 'yes' : 'no-hide-descendants'}
          pointerEvents={revealed ? 'auto' : 'none'}
          onAccessibilityTap={activateDelete}
          onPress={() => {
            if (gestures.canPress()) activateDelete();
          }}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: gameCardDeleteWidth,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.red,
            borderRadius: 20,
          }}
        >
          <SymbolView
            name={{ ios: 'trash', android: 'delete' }}
            size={22}
            tintColor={colors.danger}
          />
          <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>Delete</Text>
        </Pressable>
      )}
      <Animated.View style={{ transform: [{ translateX: deletable ? translation : 0 }] }}>
        <Pressable
          accessibilityRole={selection ? 'checkbox' : 'button'}
          accessibilityState={
            selection ? { checked: selection.checked, disabled: selection.disabled } : undefined
          }
          disabled={selection?.disabled}
          accessibilityActions={
            onPreview ? [{ name: 'longpress', label: 'Preview standings' }] : undefined
          }
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === 'longpress') openPreview();
          }}
          onLongPress={
            onPreview
              ? () => {
                  if (gestures.beginPreview()) openPreview();
                }
              : undefined
          }
          onAccessibilityTap={selection?.disabled ? undefined : activateCard}
          onPress={() => {
            if (gestures.canPress()) activateCard();
          }}
        >
          <Card>
            <View style={[styles.between, { flexWrap: 'nowrap' }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.heading}>{game.name}</Text>
                <Text style={styles.muted}>
                  {count} {noun}
                  {count === 1 ? '' : 's'}
                </Text>
                {selection?.hostOnly && (
                  <Text style={styles.muted}>Only the Host can delete this game.</Text>
                )}
              </View>
              {selection && (
                <SymbolView
                  name={{
                    ios: selection.checked ? 'checkmark.circle.fill' : 'circle',
                    android: selection.checked ? 'check_circle' : 'radio_button_unchecked',
                  }}
                  size={24}
                  tintColor={selection.checked ? colors.primary : colors.ink}
                />
              )}
            </View>
          </Card>
        </Pressable>
      </Animated.View>
    </View>
  );
}
