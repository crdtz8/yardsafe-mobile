// Shown right after sign-in when the person's password was set for them
// (a manager-set or shared starting password). They must choose their own
// before they can use the app. The website has the same step.

import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Image,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { currentUser } from '@/lib/session';
import { callAdminApi } from '@/lib/api';
import { signOut } from '@/lib/auth';
import { passwordGate } from '@/lib/passwordGate';

const MIN_LENGTH = 6;   // same rule as the website

export default function ChangePasswordScreen() {
  const [newPw,   setNewPw]   = useState('');
  const [confirm, setConfirm] = useState('');
  const [show,    setShow]    = useState(false);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');
  // The password itself is saved, but the "must change" mark could not be
  // cleared (no signal). Retrying only clears the mark; it does not ask for
  // the password again.
  const [passwordSaved, setPasswordSaved] = useState(false);

  const finish = async (): Promise<boolean> => {
    const user = await currentUser();
    if (!user) { setError('You are signed out. Please sign in again.'); return false; }
    const { error: clearError } = await callAdminApi('clear_must_change_password', { userId: user.id });
    if (clearError) {
      setError('Your new password is saved, but we could not finish setting up your account. Check your connection and tap Try again.');
      return false;
    }
    // Best effort: mark the invite as accepted so later resets show the normal screen.
    supabase.from('profiles').update({ invite_accepted: true }).eq('id', user.id).then(() => {}, () => {});
    passwordGate.set(false);   // app/_layout.tsx now sends them into the app
    return true;
  };

  const submit = async () => {
    setError('');
    if (passwordSaved) {
      setSaving(true);
      await finish();
      setSaving(false);
      return;
    }
    if (newPw.length < MIN_LENGTH) { setError(`Use at least ${MIN_LENGTH} characters.`); return; }
    if (newPw !== confirm)         { setError('The two passwords do not match.'); return; }

    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: newPw });
    if (updateError) {
      const same = /different from the old|same.?password/i.test(updateError.message || '');
      setError(same
        ? 'Choose a password that is different from the one you were given.'
        : (updateError.message || 'Could not save your password. Please try again.'));
      setSaving(false);
      return;
    }
    setPasswordSaved(true);
    await finish();
    setSaving(false);
  };

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.logoWrap}>
          <Image source={require('@/assets/logo.png')} style={s.logo} resizeMode="contain" />
        </View>

        <View style={s.card}>
          <Text style={s.title}>Choose your own password</Text>
          <Text style={s.sub}>
            Your password was set for you. Pick a new one that only you know. You will use it from now on.
          </Text>

          {!passwordSaved && (
            <>
              <Text style={s.label}>NEW PASSWORD</Text>
              <View style={s.pwRow}>
                <TextInput
                  style={[s.input, s.pwInput]}
                  value={newPw}
                  onChangeText={setNewPw}
                  secureTextEntry={!show}
                  placeholder={`At least ${MIN_LENGTH} characters`}
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="newPassword"
                />
                <TouchableOpacity style={s.eyeBtn} onPress={() => setShow(v => !v)} accessibilityLabel={show ? 'Hide password' : 'Show password'}>
                  <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
                </TouchableOpacity>
              </View>

              <Text style={s.label}>TYPE IT AGAIN</Text>
              <TextInput
                style={s.input}
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry={!show}
                placeholder="Repeat password"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                onSubmitEditing={submit}
                returnKeyType="done"
              />
            </>
          )}

          {!!error && <Text style={s.error}>{error}</Text>}

          <TouchableOpacity style={[s.btn, saving && s.btnBusy]} onPress={submit} disabled={saving}>
            <Text style={s.btnText}>{saving ? 'SAVING…' : passwordSaved ? 'TRY AGAIN' : 'SAVE PASSWORD'}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={s.linkRow} onPress={() => signOut()} disabled={saving}>
          <Text style={s.linkText}>Not you? <Text style={s.linkBold}>Sign out</Text></Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content:   { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 48 },
  logoWrap:  { alignItems: 'center', marginBottom: 28 },
  logo:      { width: 180, height: 48 },
  card: {
    backgroundColor: colors.surface, borderRadius: 14, padding: 24,
    borderWidth: 1, borderColor: colors.border, marginBottom: 20,
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 8 },
  sub:   { fontSize: 14, lineHeight: 20, color: colors.muted, marginBottom: 22 },
  label: { fontSize: 10, fontWeight: '700', color: colors.muted, letterSpacing: 1.5, marginBottom: 6 },
  input: {
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: colors.text, marginBottom: 16,
  },
  pwRow:   { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  pwInput: { flex: 1, marginBottom: 0 },
  eyeBtn:  { padding: 12, marginLeft: 4 },
  error:   { color: colors.red, fontSize: 13, lineHeight: 18, marginBottom: 14 },
  btn:     { backgroundColor: colors.greenDk, borderRadius: 8, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  btnBusy: { opacity: 0.6 },
  btnText: { color: colors.cream, fontWeight: '800', fontSize: 14, letterSpacing: 1.5 },
  linkRow:  { alignItems: 'center', marginTop: 12 },
  linkText: { fontSize: 13, color: colors.muted },
  linkBold: { color: colors.greenDk, fontWeight: '600' },
});
