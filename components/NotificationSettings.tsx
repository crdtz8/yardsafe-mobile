// Profile → NOTIFICATIONS.
//
// Shows whether this phone can receive YardSafe notifications, lets the person
// turn them on, and sends a real test notification through the same path the
// server uses (server → Expo → Apple/Google → this phone), so "I'm not getting
// notifications" can be checked on the spot.
//
// There are deliberately no switches for muting training reminders or safety
// alerts: those messages are the point of the app. Anyone who wants silence
// can turn notifications off in the phone's own settings.

import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, AppState, Linking, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { colors } from '@/constants/theme';
import { registerForPush } from '@/lib/push';
import { callNotificationsApi } from '@/lib/api';

type Mode = 'checking' | 'on' | 'ask' | 'blocked' | 'unsupported';

const AMBER = '#B45309';

export default function NotificationSettings() {
  const [mode, setMode] = useState<Mode>('checking');
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    if (!Device.isDevice) { setMode('unsupported'); return; }
    try {
      const perm = await Notifications.getPermissionsAsync();
      const granted = perm.granted || perm.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
      setMode(granted ? 'on' : perm.canAskAgain ? 'ask' : 'blocked');
    } catch {
      setMode('unsupported');
    }
  }, []);

  // Re-check when the app comes back to the front, so turning notifications on
  // in the phone's Settings and switching back updates this screen.
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => sub.remove();
  }, [check]);

  const turnOn = async () => {
    if (mode === 'ask') {
      setBusy(true);
      try {
        const req = await Notifications.requestPermissionsAsync();
        if (req.granted) await registerForPush().catch(() => {});
      } finally {
        setBusy(false);
        check();
      }
    } else {
      Linking.openSettings().catch(() => Alert.alert('Open Settings', 'Open the Settings app, find YardSafe, and turn on Notifications.'));
    }
  };

  const sendTest = async () => {
    setBusy(true);
    try {
      await registerForPush().catch(() => {});          // make sure this phone is on file for this account
      const { data, error } = await callNotificationsApi('test_push');
      if (error) {
        Alert.alert('Test not sent', error.message);
      } else if (data?.ok) {
        Alert.alert('Test sent', 'A test notification is on its way to this phone. It should arrive within a few seconds.');
      } else if (data?.reason === 'no_device') {
        Alert.alert('This phone is not registered', 'Close YardSafe completely, open it again, and try the test once more.');
      } else {
        Alert.alert('Test could not be delivered', data?.message || 'The notification service did not accept the test. Please tell your administrator.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'unsupported') return null;

  const on = mode === 'on';
  const statusText =
    mode === 'checking' ? 'Checking…'
    : on                ? 'On for this phone'
    : mode === 'ask'    ? 'Not turned on yet'
    :                     'Turned off in this phone\'s settings';
  const helpText =
    on                ? 'You will get training assignments, reminders and messages from your company on this phone.'
    : mode === 'ask'  ? 'Turn them on to get training assignments, reminders and messages from your company.'
    : mode === 'blocked' ? 'Notifications for YardSafe are switched off on this phone. Open Settings to switch them back on.'
    :                   '';

  return (
    <>
      <Text style={s.section}>NOTIFICATIONS</Text>
      <View style={s.card}>
        <View style={s.statusRow}>
          <Ionicons
            name={on ? 'notifications-outline' : 'notifications-off-outline'}
            size={20}
            color={on ? colors.greenMd : mode === 'checking' ? colors.muted : AMBER}
          />
          <Text style={[s.status, !on && mode !== 'checking' && s.statusOff]}>{statusText}</Text>
        </View>
        {!!helpText && <Text style={s.help}>{helpText}</Text>}

        {(mode === 'ask' || mode === 'blocked') && (
          <TouchableOpacity style={[s.btn, busy && s.dim]} onPress={turnOn} disabled={busy}>
            <Text style={s.btnTxt}>{mode === 'ask' ? 'TURN ON NOTIFICATIONS' : 'OPEN SETTINGS'}</Text>
          </TouchableOpacity>
        )}
        {on && (
          <TouchableOpacity style={[s.btnOutline, busy && s.dim]} onPress={sendTest} disabled={busy}>
            <Text style={s.btnOutlineTxt}>{busy ? 'SENDING…' : 'SEND ME A TEST NOTIFICATION'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  // same look as the other cards on the Profile screen
  section:   { fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 1.5, marginTop: 24, marginBottom: 8 },
  card:      { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 16 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  status:    { fontSize: 16, fontWeight: '700', color: colors.text },
  statusOff: { color: AMBER },
  help:      { fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: 8 },
  btn:       { backgroundColor: colors.greenDk, borderRadius: 8, paddingVertical: 13, alignItems: 'center', marginTop: 16 },
  btnTxt:    { color: colors.cream, fontWeight: '800', fontSize: 13, letterSpacing: 1 },
  btnOutline:    { borderWidth: 1, borderColor: colors.greenMd, borderRadius: 8, paddingVertical: 12, alignItems: 'center', marginTop: 16 },
  btnOutlineTxt: { color: colors.greenDk, fontWeight: '800', fontSize: 13, letterSpacing: 1 },
  dim:       { opacity: 0.5 },
});
