import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import type { Runtime } from './runtime';
import { Button, Card, ErrorText, Field, message, styles } from './ui';

export function AccountScreen({ runtime }: { runtime: Runtime }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [signedIn, setSignedIn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    void runtime.client?.auth.getUser().then(({ data }) => {
      if (!data.user?.is_anonymous) setSignedIn(data.user?.email ?? null);
    });
  }, [runtime]);
  async function run(task: () => Promise<unknown>) {
    setError(null);
    try {
      await task();
    } catch (error) {
      setError(message(error));
    }
  }
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Your games, wherever you go</Text>
      <Text style={styles.title}>Keep the good games.</Text>
      <Text style={styles.muted}>
        An account is optional. Sign in with an email code to carry your presets, saved games, and
        player places across devices.
      </Text>
      <Card>
        {signedIn ? (
          <>
            <Text style={styles.heading}>Signed in</Text>
            <Text style={styles.body}>{signedIn}</Text>
            <Button
              title="Sync & restore my library"
              onPress={() =>
                run(async () => {
                  await runtime.finishAccountMerge();
                  await runtime.restoreCloud();
                  setNotice('Your library is up to date.');
                })
              }
            />
          </>
        ) : (
          <>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <Button
              title={sent ? 'Send another code' : 'Email me a sign-in code'}
              disabled={!email.includes('@')}
              onPress={() =>
                run(async () => {
                  await runtime.requestCode(email.trim());
                  setSent(true);
                  setNotice('Check your inbox for your one-time code.');
                })
              }
            />
            {sent && (
              <>
                <Field
                  label="One-time code"
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                />
                <Button
                  title="Sign in & bring my games"
                  disabled={code.length < 6}
                  onPress={() =>
                    run(async () => {
                      await runtime.verifyCode(email.trim(), code.trim());
                      setSignedIn(email);
                      setNotice('Your guest games and existing account library are together.');
                    })
                  }
                />
              </>
            )}
          </>
        )}
        <ErrorText error={error} />
        {notice && (
          <Text accessibilityRole="alert" style={styles.muted}>
            {notice}
          </Text>
        )}
      </Card>
      <Card>
        <Text style={styles.heading}>Play now. Sign in later.</Text>
        <Text style={styles.muted}>
          Guest play stays available. Local games are saved on this device. Shared games and private
          presets sync through your optional account.
        </Text>
      </Card>
    </ScrollView>
  );
}
