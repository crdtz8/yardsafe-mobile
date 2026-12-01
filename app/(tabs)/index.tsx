import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Image, RefreshControl, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { currentUser, guardedLoad } from '@/lib/session';
import { getProfile, getCompany, signOut } from '@/lib/auth';
import { countOverdueAssignments } from '@/lib/overdue';
import NotificationPermissionBanner from '@/components/NotificationPermissionBanner';

type Profile = { name: string; role: string; company_id: string };

type TileDef = {
  id:    string;
  label: string;
  icon:  React.ComponentProps<typeof Ionicons>['name'];
  unit:  string;
  route: string;
  roles: string[];
  module?: string;   // when set, tile shows only if company.enabled_modules includes it
  count: (companyId: string, userId: string) => Promise<number>;
};

const TILES: TileDef[] = [
  // ── Employee-only tiles ──────────────────────────────────────────────────
  // ── "My Trainings" — assigned-to-me, every role ──────────────────────────
  {
    id: 'my_trainings', label: 'MY TRAININGS', icon: 'school-outline', unit: 'assigned', route: '/(tabs)/my-trainings',
    roles: ['employee', 'admin', 'safety_manager', 'manager'],
    count: async (_cid, uid) => {
      const [{ count: assigned }, { count: completed }] = await Promise.all([
        supabase.from('training_assignments').select('id', { count: 'exact', head: true }).eq('user_id', uid),
        supabase.from('training_completions').select('id', { count: 'exact', head: true }).eq('user_id', uid),
      ]);
      return Math.max(0, (assigned ?? 0) - (completed ?? 0));
    },
  },
  {
    id: 'my_history', label: 'MY HISTORY', icon: 'time-outline', unit: 'completed', route: '/(tabs)/my-history',
    roles: ['employee', 'admin', 'safety_manager', 'manager'],
    count: async (_cid, uid) => {
      const { count } = await supabase.from('training_completions').select('id', { count: 'exact', head: true }).eq('user_id', uid);
      return count ?? 0;
    },
  },
  // ── Admin / manager tiles ────────────────────────────────────────────────
  {
    id: 'employees', label: 'EMPLOYEES', icon: 'people-outline', unit: 'employees', route: '/(tabs)/employees',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('company_id', cid).is('archived_at', null);
      return count ?? 0;
    },
  },
  {
    id: 'groups', label: 'GROUPS', icon: 'people-circle-outline', unit: 'teams', route: '/(tabs)/groups',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('groups').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  {
    id: 'library', label: 'TRAINING LIBRARY', icon: 'folder-open-outline', unit: 'courses', route: '/(tabs)/library',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('trainings').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  {
    id: 'inspections', label: 'SAFETY INSPECTIONS', icon: 'clipboard-outline', unit: 'total', route: '/(tabs)/inspections',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('inspections').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  {
    id: 'incidents', label: 'INCIDENTS', icon: 'warning-outline', unit: 'total', route: '/(tabs)/incidents',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('incidents').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  {
    id: 'corrective', label: 'CORRECTIVE ACTIONS', icon: 'checkmark-circle-outline', unit: 'actions', route: '/(tabs)/corrective',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('corrective_actions').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  {
    id: 'certifications', label: 'CERTIFICATIONS', icon: 'ribbon-outline', unit: 'types', route: '/(tabs)/certifications',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('certification_types').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  // ── Shared tiles (all roles) ─────────────────────────────────────────────
  {
    id: 'documents', label: 'DOCUMENTS', icon: 'document-text-outline', unit: 'docs', route: '/(tabs)/documents',
    roles: ['admin', 'safety_manager', 'manager', 'employee'],
    count: async (cid) => {
      const { count } = await supabase.from('documents').select('id', { count: 'exact', head: true }).eq('company_id', cid).eq('is_active', true);
      return count ?? 0;
    },
  },
  {
    id: 'equipment', label: 'EQUIPMENT', icon: 'construct-outline', unit: 'items', route: '/(tabs)/equipment',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('company_id', cid);
      return count ?? 0;
    },
  },
  {
    id: 'permits', label: 'SAFETY PERMITS', icon: 'document-lock-outline', unit: 'active', route: '/(tabs)/permits',
    roles: ['admin', 'safety_manager', 'manager', 'employee'],
    count: async (cid) => {
      const { count } = await supabase.from('permits').select('id', { count: 'exact', head: true }).eq('company_id', cid).eq('status', 'active');
      return count ?? 0;
    },
  },
  {
    id: 'regulatory', label: 'REGULATORY TASKS', icon: 'calendar-outline', unit: 'tasks', route: '/(tabs)/regulatory-tasks',
    roles: ['admin', 'safety_manager', 'manager'],
    count: async (cid) => {
      const { count } = await supabase.from('compliance_items').select('id', { count: 'exact', head: true }).eq('company_id', cid).eq('is_active', true);
      return count ?? 0;
    },
  },
  // ── Per-company module tiles (gated by companies.enabled_modules) ────────────
  {
    id: 'tools', label: 'SPECIALTY TOOLS', icon: 'build-outline', unit: 'tools', route: '/(tabs)/tools',
    roles: ['admin', 'safety_manager', 'manager', 'employee'], module: 'tools',
    count: async (cid) => {
      const { count } = await supabase.from('tools').select('id', { count: 'exact', head: true }).eq('company_id', cid).eq('is_active', true);
      return count ?? 0;
    },
  },
  {
    id: 'notifications', label: 'NOTIFICATIONS', icon: 'notifications-outline', unit: 'unread', route: '/(tabs)/notifications',
    roles: ['admin', 'safety_manager', 'manager', 'employee'],
    count: async (_cid, uid) => {
      const { count } = await supabase.from('notification_log').select('id', { count: 'exact', head: true }).eq('recipient_id', uid).eq('read', false);
      return count ?? 0;
    },
  },
];

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const [profile,    setProfile]    = useState<Profile | null>(null);
  const [company,    setCompany]    = useState<{ name: string } | null>(null);
  const [counts,     setCounts]     = useState<Record<string, number>>({});
  const [modules,    setModules]    = useState<string[]>([]);
  const [empCount,   setEmpCount]   = useState(0);
  const [overdue,    setOverdue]    = useState(0);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadScreen = useCallback(async () => {
    const user = await currentUser();
    if (!user) return;

    const { profile } = await getProfile(user.id);
    if (!profile) { setLoading(false); return; }
    setProfile(profile);

    const cid = profile.company_id;
    const role = profile.role;

    // Local calendar date (UTC rolls over to "tomorrow" in the evening in the US)
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Overdue training assignments, counted the same way as the website's
    // dashboard (see lib/overdue.ts). Archived employees are left out.
    const loadOverdue = async (): Promise<number> => {
      const [tr, people] = await Promise.all([
        supabase.from('trainings')
          .select('id, due_date, training_assignments(user_id, due_date), training_completions(user_id)'),
        supabase.from('profiles').select('id').eq('company_id', cid).eq('is_active', true),
      ]);
      if (tr.error) throw tr.error;
      if (people.error) throw people.error;
      const current = new Set((people.data ?? []).map((p: any) => p.id as string));
      return countOverdueAssignments(tr.data as any, current);
    };

    // Everything below needs only the profile, so it all runs at once
    // (it used to run one request after another). Module tiles are counted
    // too and simply hidden if the company doesn't have that module.
    const roleTiles = TILES.filter(t => t.roles.includes(role));
    const [{ company }, { count: ec }, overdueCount, results] = await Promise.all([
      getCompany(cid),
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('company_id', cid)
        .is('archived_at', null),
      loadOverdue().catch(() => null),   // null = could not count; keep the number on screen
      Promise.all(roleTiles.map(async (t) => {
        const n = await t.count(cid, user.id).catch(() => 0);
        return [t.id, n] as [string, number];
      })),
    ]);

    if (company) setCompany(company);
    const mods: string[] = (company as any)?.enabled_modules ?? [];
    setModules(mods);
    setEmpCount(ec ?? 0);
    if (overdueCount !== null) setOverdue(overdueCount);
    setCounts(Object.fromEntries(results));
    setLoading(false);
    setRefreshing(false);
  }, []);

  // The spinner always clears, even if a request fails or times out.
  const load = useCallback(() => guardedLoad(loadScreen, () => { setLoading(false); setRefreshing(false); }), [loadScreen]);

  // Reloads when you return to this screen or bring the app back to the front.
  useRefreshOnFocus(load);

  const onRefresh = () => { setRefreshing(true); load(); };

  const role = profile?.role ?? 'employee';
  const visibleTiles = TILES.filter(t => t.roles.includes(role) && (!t.module || modules.includes(t.module)));

  const handleSignOut = () =>
    Alert.alert('Sign out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOut() },
    ]);

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.greenMd} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Fixed banner — logo left, icons right. Stays pinned while scrolling. */}
      <View style={[styles.banner, { paddingTop: insets.top + 10 }]}>
        <Image source={require('@/assets/logo-light.png')} style={styles.bannerLogo} resizeMode="contain" />
        <View style={styles.headerBtns}>
          <TouchableOpacity onPress={() => router.push('/(tabs)/profile')} style={styles.iconBtn}>
            <Ionicons name="person-circle-outline" size={26} color={colors.greenLt} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleSignOut} style={styles.iconBtn}>
            <Ionicons name="log-out-outline" size={24} color={colors.greenLt} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.greenMd} />}
      >
        {/* Welcome — scrolls away under the banner */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcome}>WELCOME BACK</Text>
          <Text style={styles.name}>{profile?.name ?? '—'}</Text>
          {(role === 'admin' || role === 'safety_manager' || role === 'manager') && (
            <Text style={styles.meta}>
              {empCount} {empCount === 1 ? 'EMPLOYEE' : 'EMPLOYEES'}
              {overdue > 0 ? ` · ${overdue} OVERDUE` : ''}
            </Text>
          )}
        </View>

        {/* Nudge to enable push if it's off (hidden once granted) */}
        <NotificationPermissionBanner />

        {/* Tile list */}
        <View style={styles.list}>
          {visibleTiles.map((tile, i) => (
            <TouchableOpacity
              key={tile.id}
              style={[styles.tile, i < visibleTiles.length - 1 && styles.tileBorder]}
              activeOpacity={0.6}
              onPress={() => router.push(tile.route as any)}
            >
              <Ionicons name={tile.icon} size={20} color={colors.greenDk} style={styles.tileIcon} />
              <View style={styles.tileBody}>
                <Text style={styles.tileLabel}>{tile.label}</Text>
                <Text style={styles.tileSub}>{counts[tile.id] ?? 0} {tile.unit}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.greenDk },
  scroll:    { flex: 1, backgroundColor: colors.bg },
  center:    { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },

  // Pinned top banner
  banner: {
    backgroundColor: colors.greenDk,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  bannerLogo: { width: 128, height: 32 },
  headerBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn:    { padding: 4 },

  // Scrollable welcome block
  welcomeSection: {
    backgroundColor: colors.greenDk,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 28,
  },
  welcome:    { fontSize: 11, fontWeight: '700', color: colors.greenLt, letterSpacing: 2, marginBottom: 4 },
  name:       { fontSize: 28, fontWeight: '800', color: colors.cream, marginBottom: 4 },
  meta:       { fontSize: 12, fontWeight: '600', color: colors.greenLt, letterSpacing: 1 },

  list: {
    backgroundColor: colors.surface,
    margin: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },

  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
  },
  tileBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tileIcon: { marginRight: 14 },
  tileBody: { flex: 1 },
  tileLabel:{ fontSize: 13, fontWeight: '700', color: colors.text, letterSpacing: 0.5 },
  tileSub:  { fontSize: 12, color: colors.muted, marginTop: 2 },
});
