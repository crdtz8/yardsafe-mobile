// Expo push notifications: request permission, obtain the device's Expo push
// token, and store it in device_push_tokens so the server can deliver pushes
// alongside the existing email alerts. Safe to call repeatedly (upsert by token).

import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { currentUser } from './session';

// Foreground behavior: show a banner + play a sound (don't touch the app badge).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// This phone's push address, remembered so sign-out can remove it.
let lastToken: string | null = null;

export async function registerForPush(): Promise<void> {
  // Push tokens only exist on physical devices, never simulators.
  if (!Device.isDevice) return;

  const user = await currentUser();
  if (!user) return;

  // Ask for permission only if not already decided.
  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!granted && current.canAskAgain) {
    const req = await Notifications.requestPermissionsAsync();
    granted = req.granted;
  }
  if (!granted) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants as any).easConfig?.projectId;
  if (!projectId) return;

  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return; // e.g. no APNs entitlement yet in a dev build — fail quietly
  }

  lastToken = token;

  // A phone has one push address. Hand it to whoever is signed in now, even if
  // another account used this phone before (database function, migration 073).
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) {
    // The function is not in the database yet: fall back to the old way, which
    // works when this phone has only ever had one account.
    await supabase.from('device_push_tokens').upsert(
      { user_id: user.id, token, platform: Platform.OS, updated_at: new Date().toISOString() },
      { onConflict: 'token' },
    );
  }
}

/**
 * Stop sending this phone the signed-in person's notifications. Call BEFORE
 * signing out (it needs their login to remove their own registration).
 * Never throws and never takes long: signing out must always work.
 */
export async function unregisterPush(): Promise<void> {
  const token = lastToken;
  if (!token) return;
  lastToken = null;
  try {
    await Promise.race([
      supabase.from('device_push_tokens').delete().eq('token', token),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ]);
  } catch {
    /* best effort */
  }
}
