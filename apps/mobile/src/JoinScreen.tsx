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
  const [roster, setRoster] = useState<{ id: string; name: string; status: string }[]>([]);
  const [joinPolicy, setJoinPolicy] = useState<'open' | 'approval_required' | 'closed' | null>(
    null,
  );
  const [claimPlayerId, setClaimPlayerId] = useState('');
  const [role, setRole] = useState<'player' | 'spectator'>('player');
  const [scan, setScan] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingId || !runtime.remote) return;
    const ownerId = runtime.sessions.actor.identityId;
    let cancelled = false;
    const timer = setInterval(() => {
      void runtime
        .remote!.fetch(pendingId)
        .then(async (game) => {
          if (cancelled || ownerId !== runtime.sessions.actor.identityId) return;
          await runtime.sessions.cacheRemote(game, { ownerId });
          if (!cancelled && ownerId === runtime.sessions.actor.identityId) onJoined(game.id);
        })
        .catch(() => {});
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pendingId, runtime, onJoined]);
  useEffect(() => {
    const normalized = invitationCode(code);
    if (normalized.length < 6) {
      setRoster([]);
      setJoinPolicy(null);
      setClaimPlayerId('');
      return;
    }
    let cancelled = false;
    void runtime.sessions
      .resolveInvitation(normalized)
      .then((invitation) => {
        if (!cancelled) {
          setRoster(invitation.players);
          setJoinPolicy(invitation.joinPolicy);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoster([]);
          setJoinPolicy(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code, runtime]);
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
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
        {joinPolicy === 'closed' ? (
          <Text style={styles.muted}>This game is closed to new guests.</Text>
        ) : roster.length > 0 ? (
          <Choices
            label="Player identity"
            options={[
              { value: '', label: 'Create a new player' },
              ...roster
                .filter((player) => player.status !== 'departed')
                .map((player) => ({ value: player.id, label: player.name })),
            ]}
            value={claimPlayerId}
            onChange={setClaimPlayerId}
          />
        ) : null}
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
          title="Pull up a chair"
          disabled={joinPolicy === 'closed' || !code.trim() || (!claimPlayerId && !name.trim())}
          onPress={async () => {
            setError(null);
            try {
              await runtime.ensureOnlineIdentity();
              if (joinPolicy === 'closed') return;
              if (joinPolicy === null) {
                const invite = await runtime.sessions.resolveInvitation(invitationCode(code));
                setRoster(invite.players);
                setJoinPolicy(invite.joinPolicy);
                if (invite.joinPolicy === 'closed') return;
                if (invite.players.length) return;
              }
              const result = await runtime.sessions.join(
                invitationCode(code),
                name.trim() || roster.find((player) => player.id === claimPlayerId)?.name || '',
                role,
                role === 'player' ? claimPlayerId || undefined : undefined,
              );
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
