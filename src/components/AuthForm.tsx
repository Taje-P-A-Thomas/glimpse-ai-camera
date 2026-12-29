import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { checkFields, useAccount } from '../lib/account';
import { describeError } from '../lib/api';
import { colors, roles } from '../lib/theme';
import { Button } from './Buttons';

const OFFLINE = 'Offline: signing in needs a connection. Glimpse keeps working on this phone.';

/** Sign in, create an account, or step into a private demo account. */
export function AuthForm() {
  const { signIn, signUp, tryDemo } = useAccount();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null);
  const [error, setError] = useState('');

  const submit = async () => {
    const problem = checkFields(email, password, mode === 'signup');
    if (problem) return setError(problem);
    setError('');
    setBusy('form');
    try {
      if (mode === 'signup') await signUp(email.trim(), password, name.trim());
      else await signIn(email.trim(), password);
    } catch (err) {
      setError(describeError(err, OFFLINE));
    } finally {
      setBusy(null);
    }
  };

  const demo = async () => {
    setError('');
    setBusy('demo');
    try {
      await tryDemo();
    } catch (err) {
      setError(describeError(err, OFFLINE));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['signin', 'signup'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              setError('');
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[styles.tab, mode === m && styles.tabOn]}
          >
            <Text style={[styles.tabText, mode === m && { color: colors.text }]}>
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </Text>
          </Pressable>
        ))}
      </View>

      {mode === 'signup' ? <Field label="Name (optional)" value={name} onChange={setName} autoComplete="name" /> : null}
      <Field label="Email" value={email} onChange={setEmail} autoComplete="email" keyboard="email-address" />
      <Field
        label="Password"
        value={password}
        onChange={setPassword}
        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        secure
        onSubmit={submit}
      />
      {mode === 'signup' ? <Text style={styles.hint}>At least 8 characters.</Text> : null}

      {error ? (
        <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <Button
        label={mode === 'signup' ? 'Create account' : 'Sign in'}
        icon={mode === 'signup' ? 'person-add' : 'log-in'}
        onPress={submit}
        busy={busy === 'form'}
        disabled={busy === 'demo'}
      />
      <Button
        label="Try the demo account"
        icon="sparkles"
        tone="quiet"
        onPress={demo}
        busy={busy === 'demo'}
        disabled={busy === 'form'}
        hint="Opens a private demo account with the sample scans"
      />
      <Text style={styles.hint}>
        The demo account is yours alone, starts with the sample scans and is removed after a day. Free scans still count
        against the same daily limit.
      </Text>
    </View>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'email' | 'name' | 'new-password' | 'current-password';
  keyboard?: 'email-address';
  secure?: boolean;
  onSubmit?: () => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChange}
        accessibilityLabel={props.label}
        autoComplete={props.autoComplete}
        autoCapitalize={props.autoComplete === 'name' ? 'words' : 'none'}
        autoCorrect={false}
        keyboardType={props.keyboard}
        secureTextEntry={props.secure}
        onSubmitEditing={props.onSubmit}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface2,
    borderRadius: 18,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tabText: { color: colors.textDim, fontWeight: '800', fontSize: 14 },
  label: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  hint: { color: colors.textDim, fontSize: 12, lineHeight: 17 },
  error: { color: roles.error, fontSize: 13, fontWeight: '700' },
});
