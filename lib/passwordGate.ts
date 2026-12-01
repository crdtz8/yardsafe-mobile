// Does the signed-in person still have to replace a password that was set for
// them (by a manager, or a shared starting password)?
//
//   null   not known yet (just signed in, still checking)
//   true   they must choose their own password before using the app
//   false  nothing to do
//
// app/_layout.tsx reads this to decide where to send the user;
// app/change-password.tsx sets it to false once the new password is saved.

import { supabase } from './supabase';

type Listener = (value: boolean | null) => void;

let value: boolean | null = null;
const listeners = new Set<Listener>();

export const passwordGate = {
  get: (): boolean | null => value,
  set(next: boolean | null): void {
    value = next;
    listeners.forEach(l => l(next));
  },
  /** Returns the unsubscribe function. */
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

export type GateRoute = '/(auth)/login' | '/change-password' | '/(tabs)';

/**
 * Where the app should send the user, or null to leave them where they are.
 *   signedIn          is there a saved login?
 *   mustChange        the flag above (null while still checking)
 *   inAuth            currently on the sign-in screens
 *   onChangePassword  currently on the choose-your-own-password screen
 */
export function gateRoute(o: {
  signedIn: boolean; mustChange: boolean | null; inAuth: boolean; onChangePassword: boolean;
}): GateRoute | null {
  if (!o.signedIn) return o.inAuth ? null : '/(auth)/login';
  if (o.mustChange === null) return null;                       // still checking: stay put
  if (o.mustChange) return o.onChangePassword ? null : '/change-password';
  return o.inAuth || o.onChangePassword ? '/(tabs)' : null;
}

/**
 * Look up the flag for a user. If the lookup fails (no signal), answer false
 * so a network hiccup cannot lock people out of the app; the flag stays set in
 * the database and is checked again the next time they open the app.
 */
export async function loadMustChangePassword(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('must_change_password')
      .eq('id', userId)
      .single();
    if (error) return false;
    return data?.must_change_password === true;
  } catch {
    return false;
  }
}
