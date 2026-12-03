import { useEffect, useState } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import { emailCooldownRemaining, emailCooldownUntil, normalizeEmail } from './email-code';
import {
  accountSyncFailed,
  accountSyncSucceeded,
  accountVerificationFailed,
  accountVerificationSucceeded,
  initialAccountSignInState,
} from './account-sign-in';
import { ClearDataSettings } from './ClearDataSettings';
import type { Runtime } from './runtime';
import { BackSwipeScrollView } from './BackSwipe';
import { AppearanceSettings, LanguageModelSettings } from './SettingsPreferences';
import { Button, Card, ErrorText, Field, message, styles } from './ui';

const COOLDOWNS_KEY = 'auth.emailCodeCooldowns';

export function AccountScreen({
  runtime,
  onSignedIn,
  onSyncFailed,
  onSyncRecovered,
}: {
  runtime: Runtime;
  onSignedIn?: () => void;
  onSyncFailed?: (error: string) => void;
  onSyncRecovered?: () => void;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [signIn, setSignIn] = useState(initialAccountSignInState);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [now, setNow] = useState(Date.now());
  const [cooldownsLoaded, setCooldownsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void Promise.all([
      runtime.client?.auth.getSession(),
      runtime.store.get<Record<string, number>>(COOLDOWNS_KEY),
    ]).then(([userResult, savedCooldowns]) => {
      if (!mounted) return;
      const user = userResult?.data.session?.user;
      if (user && !user.is_anonymous)
        setSignIn({
          ...initialAccountSignInState,
          signedIn: user.email ?? 'Signed in',
        });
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
    if (!signIn.enteringCode || signIn.signedIn) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSignIn((current) => ({ ...current, enteringCode: false, authError: null }));
      setCode('');
      setError(null);
      return true;
    });
    return () => subscription.remove();
  }, [signIn.enteringCode, signIn.signedIn]);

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
    setSignIn({ ...initialAccountSignInState, enteringCode: true });
    try {
      await runtime.store.set([{ key: COOLDOWNS_KEY, value: updated }]);
    } catch {
      setError('The code was sent, but this device could not save the resend timer.');
    }
  }

  function changeEmail() {
    setSignIn(initialAccountSignInState);
    setCode('');
    setError(null);
  }

  async function submitCode() {
    setError(null);
    try {
      const attempt = await runtime.verifyCode(normalizedEmail, code.trim());
      setSignIn((current) => accountVerificationSucceeded(current, attempt.email));
      onSignedIn?.();
      void attempt
        .sync()
        .then(() => {
          setSignIn((current) => accountSyncSucceeded(current));
          onSyncRecovered?.();
        })
        .catch((caught) => {
          const detail = message(caught);
          setSignIn((current) => accountSyncFailed(current, detail));
          onSyncFailed?.(detail);
        });
    } catch {
      let existingAccount: string | null = null;
      try {
        const result = await runtime.client?.auth.getSession();
        const user = result?.data.session?.user;
        if (user && !user.is_anonymous) existingAccount = user.email ?? 'Signed in';
      } catch {
        // Keep the code entry visible when the current session cannot be checked.
      }
      setSignIn((current) =>
        accountVerificationFailed(
          current,
          'That code could not be verified. Check it or request a fresh code.',
          existingAccount,
        ),
      );
      if (existingAccount) onSignedIn?.();
    }
  }

  async function retryAccountSync() {
    setSignIn((current) => ({ ...current, syncPending: true, syncError: null }));
    try {
      await runtime.retryAccountSync();
      setSignIn((current) => accountSyncSucceeded(current));
      onSyncRecovered?.();
    } catch (caught) {
      setSignIn((current) => accountSyncFailed(current, message(caught)));
    }
  }

  return (
    <BackSwipeScrollView
      onBack={signIn.enteringCode && !signIn.signedIn ? changeEmail : undefined}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Text accessibilityRole="header" style={styles.title}>
        Settings
      </Text>
      <Card>
        {signIn.signedIn ? (
          <View style={{ gap: 14 }}>
            {signIn.syncPending ? (
              <Text style={styles.body}>Finishing account sync…</Text>
            ) : signIn.syncError ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.body}>
                  You’re signed in, but account sync needs another try.
                </Text>
                <ErrorText error={signIn.syncError} />
                <Button title="Retry account sync" onPress={retryAccountSync} />
              </View>
            ) : null}
            <Text style={styles.body}>{signIn.signedIn}</Text>
            <Button
              title="Log out"
              onPress={() =>
                run(async () => {
                  await runtime.logOut();
                  setSignIn(initialAccountSignInState);
                  setEmail('');
                  changeEmail();
                })
              }
            />
          </View>
        ) : signIn.enteringCode ? (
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
            <Button title="Log in" disabled={code.trim().length < 6} onPress={submitCode} />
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
        <ErrorText error={error ?? signIn.authError} />
      </Card>
      <Text style={styles.muted}>
        An account is required to host a shared game. Local games and joining as a guest do not
        require an account.
      </Text>
      <AppearanceSettings />
      <LanguageModelSettings />
      <ClearDataSettings runtime={runtime} signedIn={Boolean(signIn.signedIn)} />
    </BackSwipeScrollView>
  );
}
