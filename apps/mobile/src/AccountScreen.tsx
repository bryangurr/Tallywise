import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { emailCooldownRemaining, emailCooldownUntil, normalizeEmail } from './email-code';
import type { Runtime } from './runtime';
import { Button, Card, ErrorText, Field, message, styles } from './ui';

const COOLDOWNS_KEY = 'auth.emailCodeCooldowns';

export function AccountScreen({
  runtime,
  onSignedIn,
}: {
  runtime: Runtime;
  onSignedIn?: () => void;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [enteringCode, setEnteringCode] = useState(false);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [now, setNow] = useState(Date.now());
  const [cooldownsLoaded, setCooldownsLoaded] = useState(false);
  const [signedIn, setSignedIn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void Promise.all([
      runtime.client?.auth.getUser(),
      runtime.store.get<Record<string, number>>(COOLDOWNS_KEY),
    ]).then(([userResult, savedCooldowns]) => {
      if (!mounted) return;
      const user = userResult && 'data' in userResult ? userResult.data.user : null;
      if (user && !user.is_anonymous) setSignedIn(user.email ?? 'Signed in');
      setCooldowns(savedCooldowns ?? {});
      setCooldownsLoaded(true);
    });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [runtime]);

  useEffect(() => {
    if (!enteringCode || signedIn) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setEnteringCode(false);
      setCode('');
      setError(null);
      return true;
    });
    return () => subscription.remove();
  }, [enteringCode, signedIn]);

  const normalizedEmail = normalizeEmail(email);
  const remaining = emailCooldownRemaining(normalizedEmail, cooldowns, now);

  async function run(task: () => Promise<unknown>) {
    setError(null);
    try {
      await task();
    } catch (caught) {
      setError(message(caught));
    }
  }

  async function requestCode() {
    if (emailCooldownRemaining(normalizedEmail, cooldowns, Date.now()) > 0) return;
    await runtime.requestCode(normalizedEmail);
    const updated = { ...cooldowns, [normalizedEmail]: emailCooldownUntil(Date.now()) };
    setCooldowns(updated);
    setCode('');
    setError(null);
    setEnteringCode(true);
    try {
      await runtime.store.set([{ key: COOLDOWNS_KEY, value: updated }]);
    } catch {
      setError('The code was sent, but this device could not save the resend timer.');
    }
  }

  function changeEmail() {
    setEnteringCode(false);
    setCode('');
    setError(null);
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Card>
        {signedIn ? (
          <Button
            title="Log out"
            onPress={() =>
              run(async () => {
                await runtime.logOut();
                setSignedIn(null);
                setEmail('');
                changeEmail();
              })
            }
          />
        ) : enteringCode ? (
          <View style={{ gap: 14 }}>
            <Text style={styles.heading}>Enter your sign-in code</Text>
            <Text style={styles.body}>We sent a code to {normalizedEmail}.</Text>
            <Field
              label="One-time code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
            />
            <Button
              title="Log in"
              disabled={code.trim().length < 6}
              onPress={() =>
                run(async () => {
                  await runtime.verifyCode(normalizedEmail, code.trim());
                  setSignedIn(normalizedEmail);
                  onSignedIn?.();
                })
              }
            />
            <Button
              title={remaining > 0 ? `Resend code in ${remaining}s` : 'Resend code'}
              secondary
              disabled={remaining > 0 || !cooldownsLoaded}
              onPress={() => run(requestCode)}
            />
            <Pressable accessibilityRole="button" onPress={changeEmail} hitSlop={8}>
              <Text style={[styles.body, { textDecorationLine: 'underline', textAlign: 'center' }]}>
                Change email
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            <Text style={styles.heading}>Log in</Text>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <Button
              title={remaining > 0 ? `Send code in ${remaining}s` : 'Send a sign-in code'}
              disabled={!normalizedEmail.includes('@') || remaining > 0 || !cooldownsLoaded}
              onPress={() => run(requestCode)}
            />
          </View>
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
