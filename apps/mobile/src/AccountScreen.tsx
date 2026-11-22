import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import type { Runtime } from './runtime';
import { Button, Card, ErrorText, Field, message, styles } from './ui';

export function AccountScreen({
  runtime,
  onSignedIn,
}: {
  runtime: Runtime;
  onSignedIn?: () => void;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [signedIn, setSignedIn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void runtime.client?.auth.getUser().then(({ data }) => {
      if (data.user && !data.user.is_anonymous) setSignedIn(data.user.email ?? 'Signed in');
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
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Card>
        {signedIn ? (
          <>
            <Button
              title="Log out"
              onPress={() =>
                run(async () => {
                  await runtime.logOut();
                  setSignedIn(null);
                  setEmail('');
                  setCode('');
                  setSent(false);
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
              title={sent ? 'Send another code' : 'Send a sign-in code'}
              disabled={!email.includes('@')}
              onPress={() =>
                run(async () => {
                  await runtime.requestCode(email.trim());
                  setSent(true);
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
                  title="Log in"
                  disabled={code.length < 6}
                  onPress={() =>
                    run(async () => {
                      await runtime.verifyCode(email.trim(), code.trim());
                      setSignedIn(email);
                      onSignedIn?.();
                    })
                  }
                />
              </>
            )}
          </>
        )}
        <ErrorText error={error} />
      </Card>
      <Text style={styles.muted}>
        An account is required to host a shared game. Local games and joining as a guest do not
        require an account.
      </Text>
    </ScrollView>
  );
}
