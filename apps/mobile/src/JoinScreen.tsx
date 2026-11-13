import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { Runtime } from './runtime';
import { Button, Card, Choices, ErrorText, Field, message, styles } from './ui';

export function invitationCode(input: string): string {
  if (/^[A-Z2-9]{6,12}$/i.test(input.trim())) return input.trim().toUpperCase();
  try {
    const url = new URL(input);
    return (
      url.searchParams.get('code') ??
      url.pathname.split('/').filter(Boolean).at(-1) ??
      ''
    ).toUpperCase();
  } catch {
    return '';
  }
}
export function JoinScreen({
  runtime,
  initialCode,
  onJoined,
}: {
  runtime: Runtime;
  initialCode?: string;
  onJoined: (id: string) => void;
}) {
  const [code, setCode] = useState(initialCode ?? '');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'player' | 'spectator'>('player');
  const [scan, setScan] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingId || !runtime.remote) return;
    const timer = setInterval(() => {
      void runtime
        .remote!.fetch(pendingId)
        .then(async (game) => {
          await runtime.sessions.cacheRemote(game);
          onJoined(game.id);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [pendingId, runtime, onJoined]);
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>There’s a place for you</Text>
      <Text style={styles.title}>Join the table.</Text>
      <Text style={styles.muted}>
        Enter an invitation code or scan the host’s QR code. You can play as a guest.
      </Text>
      <Card>
        <Field
          label="Game code or invitation link"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Button
          title={scan ? 'Close camera' : 'Scan QR code'}
          secondary
          onPress={async () => {
            if (scan) {
              setScan(false);
              return;
            }
            const result = permission?.granted ? permission : await requestPermission();
            if (result.granted) setScan(true);
            else setError('Allow camera access in your device settings, or enter the code above.');
          }}
        />
        {scan && (
          <View style={{ height: 280, overflow: 'hidden', borderRadius: 16 }}>
            <CameraView
              style={{ flex: 1 }}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                setCode(invitationCode(data));
                setScan(false);
              }}
            />
          </View>
        )}
        <Field
          label="Your player or display name"
          value={name}
          onChangeText={setName}
          maxLength={80}
        />
        <Choices
          label="Join as"
          options={[
            { value: 'player', label: 'Player' },
            { value: 'spectator', label: 'Spectator' },
          ]}
          value={role}
          onChange={setRole}
        />
        <ErrorText error={error} />
        <Button
          title="Pull up a chair →"
          disabled={!code.trim() || !name.trim()}
          onPress={async () => {
            setError(null);
            try {
              await runtime.ensureOnlineIdentity();
              const result = await runtime.sessions.join(invitationCode(code), name, role);
              if (result.game) onJoined(result.game.id);
              else setPendingId(result.gameId);
            } catch (error) {
              setError(message(error));
            }
          }}
        />
      </Card>
      {pendingId && (
        <Card>
          <Text style={styles.heading}>Waiting for the host</Text>
          <Text style={styles.muted}>
            The host needs to approve your request or confirm your existing player place. You’ll
            enter when approved.
          </Text>
        </Card>
      )}
    </ScrollView>
  );
}
