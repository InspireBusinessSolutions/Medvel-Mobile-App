import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthError, type AuthenticatorEnrollment, type Credentials } from '@/backend/types';
import { KeyboardForm, useKeepVisible } from '@/components/KeyboardForm';
import { Logo } from '@/components/Logo';
import { Icon, type IconName } from '@/components/ui/Icon';
import { groupSecret, loginErrorMessage } from '@/session/loginErrors';
import { useSession } from '@/session/SessionProvider';
import { authGradient, authGradientStops, colors, font, radius } from '@/theme';

/**
 * Sign-in (DA-AUTH-01, DA-AUTH-02):
 *   credentials -> signed in (known device)
 *               -> one-time code from the authenticator app (new device)
 *               -> authenticator setup, then the code (user has no authenticator yet)
 * The password and the setup key stay in this screen's memory only, and are
 * dropped when the flow finishes or goes back.
 */
type Step =
  | { kind: 'credentials' }
  | { kind: 'code'; afterSetup: boolean }
  | { kind: 'setup-intro' }
  | { kind: 'setup'; enrollment: AuthenticatorEnrollment };

export default function LoginScreen() {
  const { signIn, beginEnrollment, confirmEnrollment, notice, clearNotice, lastOrganization, backend } = useSession();
  // Until the user edits it, the field shows the hospital code used last time.
  const [orgInput, setOrgInput] = useState<string | null>(null);
  const org = orgInput ?? lastOrganization;
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loginRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const orgValue = org.trim().toLowerCase();
  const credentials: Credentials = { organization: orgValue, login: login.trim(), password };
  const canSubmit = orgValue.length >= 2 && login.trim().length > 0 && password.length > 0 && !busy;
  const codeReady = /^\d{6}$/.test(code) && !busy;

  const restart = (message: string | null = null) => {
    setStep({ kind: 'credentials' });
    setPassword('');
    setCode('');
    setBusy(false);
    setError(message);
  };

  /** Routes a sign-in failure to the right step. */
  const handleSignInError = (e: unknown, afterSetup = false) => {
    setBusy(false);
    setCode('');
    if (e instanceof AuthError) {
      if (e.code === 'mfa_required') return setStep({ kind: 'code', afterSetup });
      if (e.code === 'mfa_invalid') {
        setStep({ kind: 'code', afterSetup });
        return setError(e.message);
      }
      if (e.code === 'mfa_setup_required') {
        if (backend.capabilities.authenticatorEnrollment) return setStep({ kind: 'setup-intro' });
        return restart(`${e.message} Ask your hospital administrator how to set one up.`);
      }
    }
    restart(loginErrorMessage(e));
  };

  const submitCredentials = async () => {
    if (!canSubmit) {
      setError(`Enter your ${backend.organizationLabel.toLowerCase()}, username and password.`);
      return;
    }
    setBusy(true);
    setError(null);
    clearNotice();
    try {
      await signIn(credentials);
    } catch (e) {
      handleSignInError(e);
    }
  };

  const submitCode = async (afterSetup: boolean) => {
    if (!codeReady) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(credentials, code);
    } catch (e) {
      handleSignInError(e, afterSetup);
    }
  };

  const startSetup = async () => {
    setBusy(true);
    setError(null);
    try {
      const enrollment = await beginEnrollment(credentials);
      setStep({ kind: 'setup', enrollment });
      setBusy(false);
    } catch (e) {
      if (e instanceof AuthError && e.code === 'mfa_already_enabled') {
        // Someone finished setup meanwhile (e.g. on another phone): just ask for the code.
        setBusy(false);
        setStep({ kind: 'code', afterSetup: false });
        return;
      }
      restart(loginErrorMessage(e));
    }
  };

  const confirmSetup = async (enrollment: AuthenticatorEnrollment) => {
    if (!codeReady) return;
    setBusy(true);
    setError(null);
    try {
      await confirmEnrollment(enrollment, code);
    } catch (e) {
      setBusy(false);
      setCode('');
      if (e instanceof AuthError && e.code === 'mfa_setup_expired') return restart(e.message);
      return setError(loginErrorMessage(e));
    }
    // The authenticator is set up; the same code also verifies this phone.
    try {
      await signIn(credentials, code);
    } catch (e) {
      handleSignInError(e, true);
    }
  };

  const openAuthenticator = async (uri: string) => {
    try {
      await Linking.openURL(uri);
    } catch {
      setError('No authenticator app opened. Install one (for example Google or Microsoft Authenticator), or type the key in by hand.');
    }
  };

  let card: ReactNode;
  if (step.kind === 'credentials') {
    card = (
      <>
        {notice ? (
          <View style={styles.notice} accessibilityLiveRegion="polite">
            <Icon name="info" size={18} color={colors.info} />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <TextField
          label={backend.organizationLabel}
          value={org}
          onChangeText={(t) => setOrgInput(t.replace(/\s/g, ''))}
          placeholder="e.g. city-hospital"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => loginRef.current?.focus()}
        />
        <TextField
          label="Username or email"
          inputRef={loginRef}
          value={login}
          onChangeText={setLogin}
          placeholder={`Your ${backend.displayName} username`}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          label="Password"
          inputRef={passwordRef}
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submitCredentials}
          accessory={
            <Pressable
              onPress={() => setShowPassword((s) => !s)}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              hitSlop={8}
              style={styles.eye}>
              <Icon name="eye" size={22} color={showPassword ? colors.brand : colors.muted} />
            </Pressable>
          }
        />

        <ErrorBox error={error} />
        <Cta label="Sign in" busy={busy} dim={!canSubmit} onPress={submitCredentials} />
        <Text style={styles.help}>
          Use your {backend.displayName} username and password. On a new phone you also enter a code from your authenticator app.
          Ask your hospital admin if you cannot sign in.
        </Text>
      </>
    );
  } else if (step.kind === 'code') {
    card = (
      <>
        <StepHeader
          icon="shield"
          title={step.afterSetup ? 'Finish signing in' : 'Verify this phone'}
          text={
            step.afterSetup
              ? 'Your authenticator app is set up. Enter the code it shows now to finish signing in.'
              : 'This is a new phone for your account. Enter the six-digit code from your authenticator app. You only need to do this once per phone.'
          }
        />
        <CodeInput value={code} onChange={setCode} onSubmit={() => submitCode(step.afterSetup)} />
        <ErrorBox error={error} />
        <Cta label="Verify and sign in" busy={busy} dim={!codeReady} onPress={() => submitCode(step.afterSetup)} />
        <BackLink onPress={() => restart()} />
      </>
    );
  } else if (step.kind === 'setup-intro') {
    card = (
      <>
        <StepHeader
          icon="lock"
          title="Set up an authenticator app"
          text={`To sign in on a phone, ${backend.displayName} needs an authenticator app such as Google Authenticator or Microsoft Authenticator. You set it up once; after that you only need a code when you sign in on a new phone.`}
        />
        <ErrorBox error={error} />
        <Cta label="Start setup" busy={busy} onPress={startSetup} />
        <BackLink onPress={() => restart()} />
      </>
    );
  } else {
    const { enrollment } = step;
    card = (
      <>
        <StepHeader icon="lock" title="Add your account to the authenticator" text="1. Open your authenticator app and add this key, or tap the button to add it automatically." />
        <View style={styles.secretBox} accessible accessibilityLabel={`Setup key: ${enrollment.secret.split('').join(' ')}`}>
          <Text selectable style={styles.secret}>
            {groupSecret(enrollment.secret)}
          </Text>
        </View>
        <Pressable
          onPress={() => openAuthenticator(enrollment.otpauthUri)}
          accessibilityRole="button"
          accessibilityLabel="Open authenticator app"
          style={({ pressed }) => [styles.secondaryBtn, pressed && { backgroundColor: colors.brandSoft }]}>
          <Icon name="link" size={18} color={colors.brand} />
          <Text style={styles.secondaryText}>Open authenticator app</Text>
        </Pressable>
        <Text style={styles.stepText}>2. Enter the six-digit code your authenticator app shows.</Text>
        <CodeInput value={code} onChange={setCode} onSubmit={() => confirmSetup(enrollment)} />
        <ErrorBox error={error} />
        <Cta label="Confirm and sign in" busy={busy} dim={!codeReady} onPress={() => confirmSetup(enrollment)} />
        <Text style={styles.help}>Keep this key private. It is shown only now and is not saved on this phone.</Text>
        <BackLink onPress={() => restart()} />
      </>
    );
  }

  return (
    // CSS linear-gradient(170deg, ...): nearly top to bottom, leaning slightly right.
    <LinearGradient colors={authGradient} locations={authGradientStops} start={{ x: 0.41, y: 0 }} end={{ x: 0.59, y: 1 }} style={styles.screen}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardForm contentContainerStyle={styles.scroll}>
          <View style={styles.brand}>
            <Logo size={64} />
            <Text style={styles.brandName}>{backend.displayName}</Text>
            <Text style={styles.brandSub}>Doctor app</Text>
          </View>
          <View style={styles.card}>{card}</View>
        </KeyboardForm>
      </SafeAreaView>
    </LinearGradient>
  );
}

type TextFieldProps = Omit<ComponentProps<typeof TextInput>, 'style'> & {
  label: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  accessory?: ReactNode;
  inputStyle?: ComponentProps<typeof TextInput>['style'];
};

/** A labelled input styled like the web form fields, kept above the keyboard while focused. */
function TextField({ label, inputRef, accessory, inputStyle, onFocus, onBlur, ...input }: TextFieldProps) {
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const keepVisible = useKeepVisible(boxRef);
  const [focused, setFocused] = useState(false);
  return (
    <View ref={boxRef} collapsable={false} style={{ gap: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputBox, focused && styles.inputBoxFocused]}>
        <TextInput
          ref={inputRef}
          placeholderTextColor={colors.faint}
          accessibilityLabel={label || input.accessibilityLabel}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            keepVisible.onFocus();
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            keepVisible.onBlur();
            onBlur?.(e);
          }}
          style={[styles.input, inputStyle]}
        />
        {accessory}
      </View>
    </View>
  );
}

function StepHeader({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.stepIcon}>
        <Icon name={icon} size={22} color={colors.brand} />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

function CodeInput({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  return (
    <TextField
      label=""
      value={value}
      onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))}
      placeholder="123456"
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={6}
      returnKeyType="go"
      onSubmitEditing={onSubmit}
      inputStyle={styles.codeInput}
      accessibilityLabel="Authenticator code"
      autoFocus
    />
  );
}

function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <View style={styles.error} accessibilityLiveRegion="assertive">
      <Icon name="warn" size={18} color={colors.danger} />
      <Text style={styles.errorText}>{error}</Text>
    </View>
  );
}

function Cta({ label, busy, dim, onPress }: { label: string; busy: boolean; dim?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      style={({ pressed }) => [styles.cta, pressed && { backgroundColor: colors.brandPressed }, (dim || busy) && styles.ctaDim]}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaText}>{label}</Text>}
    </Pressable>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.back}>
      <Text style={styles.backText}>Back to sign in</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Prototype .lgn / .lgt / .lgc
  screen: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'space-between', paddingTop: 50, paddingHorizontal: 20, paddingBottom: 20, gap: 24 },
  brand: { alignItems: 'center', gap: 10 },
  brandName: { color: '#fff', fontFamily: font.display, fontSize: 34, fontWeight: '700' },
  brandSub: { color: colors.onDarkSoft, fontSize: 15, textAlign: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 20,
    gap: 12,
    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
  },
  title: { fontFamily: font.display, fontSize: 20, fontWeight: '700', color: colors.text },
  label: { fontSize: 13, fontWeight: '600', color: colors.label },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  inputBoxFocused: { borderColor: colors.brandBright, boxShadow: '0 0 0 3px rgba(20, 184, 166, 0.2)' },
  input: { flex: 1, height: 46, paddingHorizontal: 14, fontSize: 16, color: colors.text },
  codeInput: { fontFamily: font.display, fontSize: 26, letterSpacing: 8, textAlign: 'center', fontWeight: '600' },
  eye: { width: 48, height: 46, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', gap: 8, backgroundColor: colors.infoSoft, borderRadius: radius.md, padding: 12, alignItems: 'flex-start' },
  noticeText: { flex: 1, color: colors.infoText, fontSize: 13.5, lineHeight: 19 },
  error: { flexDirection: 'row', gap: 8, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 12, alignItems: 'flex-start' },
  errorText: { flex: 1, color: colors.danger, fontSize: 14, lineHeight: 19 },
  cta: { height: 50, borderRadius: 14, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  ctaDim: { opacity: 0.5 },
  ctaText: { color: '#fff', fontSize: 15.5, fontWeight: '700' },
  // Prototype .note
  help: { fontSize: 12.5, color: colors.muted, textAlign: 'center', lineHeight: 18 },
  stepIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  secretBox: { backgroundColor: colors.subtle, borderRadius: radius.md, padding: 14, alignItems: 'center' },
  secret: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 16, letterSpacing: 1, color: colors.text, textAlign: 'center' },
  // Prototype .cta.ghost
  secondaryBtn: { flexDirection: 'row', gap: 8, height: 50, borderRadius: 14, borderWidth: 1, borderColor: '#99d5cc', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.brand, fontWeight: '700', fontSize: 15.5 },
  back: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  backText: { color: colors.brand, fontWeight: '600', fontSize: 14 },
});
