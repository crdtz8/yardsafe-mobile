import { Stack, useRouter } from 'expo-router';
import { TouchableOpacity, Alert, Platform, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/theme';
import { signOut } from '@/lib/auth';

function SignOutBtn() {
  const handle = () =>
    Alert.alert('Sign out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOut() },
    ]);
  return (
    <TouchableOpacity onPress={handle} style={{ paddingHorizontal: 4 }}>
      <Ionicons name="log-out-outline" size={22} color={colors.cream} />
    </TouchableOpacity>
  );
}

// The "‹ Home" button at the top left.
//
// On iPhone we draw it ourselves instead of using the system back button. On
// iOS 26 the navigation library (react-native-screens 4.16) refuses a tap on
// the system back button whenever it believes a screen change is still in
// progress; when that gets stuck the button lights up but does nothing.
// This button asks the router to go back directly, which does not go through
// that check. Swiping from the left edge still works as before.
// Android keeps its normal back arrow.
function BackButton({ label }: { label: string }) {
  const router = useRouter();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  return (
    <TouchableOpacity
      onPress={goBack}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 2, paddingRight: 10, minHeight: 36 }}
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
    >
      <Ionicons name="chevron-back" size={24} color={colors.cream} />
      <Text style={{ color: colors.cream, fontSize: 17 }}>{label}</Text>
    </TouchableOpacity>
  );
}

const back = (label: string) =>
  Platform.OS === 'ios'
    ? { headerBackVisible: false, headerLeft: () => <BackButton label={label} /> }
    : { headerBackTitle: label };

const baseOptions = {
  headerStyle:        { backgroundColor: colors.greenDk },
  headerTintColor:    colors.cream,
  headerTitleStyle:   { fontWeight: '700' as const, letterSpacing: 0.5 },
  ...back('Home'),
};

export default function AppLayout() {
  return (
    <Stack screenOptions={baseOptions}>
      <Stack.Screen name="index"          options={{ headerShown: false }} />
      <Stack.Screen name="incidents"      options={{ title: 'Incidents' }} />
      <Stack.Screen name="employees"      options={{ title: 'Employees' }} />
      <Stack.Screen name="groups"         options={{ title: 'Groups' }} />
      <Stack.Screen name="group/[id]"     options={{ title: 'Group', ...back('Groups') }} />
      <Stack.Screen name="library"        options={{ title: 'Training Library' }} />
      <Stack.Screen name="inspections"    options={{ title: 'Safety Inspections' }} />
      <Stack.Screen name="corrective"     options={{ title: 'Corrective Actions' }} />
      <Stack.Screen name="certifications" options={{ title: 'Certifications' }} />
      <Stack.Screen name="documents"      options={{ title: 'Documents' }} />
      <Stack.Screen name="equipment"         options={{ title: 'Equipment' }} />
      <Stack.Screen name="equipment-inspection" options={{ title: 'Pre-Op Inspection', ...back('Back') }} />
      <Stack.Screen name="my-trainings"     options={{ title: 'My Trainings' }} />
      <Stack.Screen name="my-history"       options={{ title: 'My History' }} />
      <Stack.Screen name="inspection/[id]"  options={{ title: 'Inspection' }} />
      <Stack.Screen name="permits"          options={{ title: 'Safety Permits' }} />
      <Stack.Screen name="tools"            options={{ title: 'Specialty Tools' }} />
      <Stack.Screen name="regulatory-tasks" options={{ title: 'Regulatory Tasks' }} />
      <Stack.Screen name="notifications"   options={{ title: 'Notifications' }} />
      <Stack.Screen name="profile"         options={{ title: 'My Profile' }} />
      <Stack.Screen name="training-player" options={{ title: 'Training',          ...back('Back') }} />
      <Stack.Screen name="sds-detail"      options={{ title: 'Chemical Details',  ...back('Back') }} />
      <Stack.Screen name="pdf-viewer"      options={{ title: 'Document',          ...back('Back') }} />
    </Stack>
  );
}
