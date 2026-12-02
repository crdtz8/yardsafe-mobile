import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { registerForPush } from '@/lib/push';
import { passwordGate, loadMustChangePassword, gateRoute } from '@/lib/passwordGate';

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready,   setReady]   = useState(false);
  // null = still checking, true = must choose their own password first
  const [mustChangePassword, setMustChangePassword] = useState<boolean | null>(passwordGate.get());
  const router   = useRouter();
  const segments = useSegments();
  const userId   = session?.user?.id ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setReady(true);
      if (session) registerForPush().catch(() => {});
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) registerForPush().catch(() => {});
    });

    // Tapping a push notification opens the in-app notifications feed.
    const responseSub = Notifications.addNotificationResponseReceivedListener(() => {
      router.push('/(tabs)/notifications');
    });

    return () => { subscription.unsubscribe(); responseSub.remove(); };
  }, []);

  // Was this person's password set for them? Checked once per sign-in (keyed
  // on the user id, so renewing the login or saving the new password does not
  // re-check and race with the change-password screen).
  useEffect(() => passwordGate.subscribe(setMustChangePassword), []);
  useEffect(() => {
    passwordGate.set(null);
    if (!userId) return;
    let cancelled = false;
    loadMustChangePassword(userId).then(v => { if (!cancelled) passwordGate.set(v); });
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    if (!ready) return;
    const to = gateRoute({
      signedIn:         !!session,
      mustChange:       mustChangePassword,
      inAuth:           segments[0] === '(auth)',
      onChangePassword: (segments[0] as string) === 'change-password',
    });
    if (to) router.replace(to as any);
  }, [session, ready, segments, mustChangePassword]);

  return (
    <>
      <StatusBar style="light" />
      {/* No slide animation between sign-in, the password screen and the app:
          those switches are jumps, and an unfinished animation here can leave
          the iPhone back button unresponsive (see app/(tabs)/_layout.tsx). */}
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
    </>
  );
}
