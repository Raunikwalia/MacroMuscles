import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
  Modal,
  TextInput,
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { logoutUser, changePassword, deleteAccount, getCurrentUserId } from '../api/auth';
import { getUserProfile, saveUserProfile } from '../api/profile';
import { RECOVERY_OPTIONS } from '../utils/muscleRecovery';
import { getBlockedUsers, unblockUser } from '../api/social';
import { PRIVACY_URL, TERMS_URL, SUPPORT_EMAIL } from '../api/config';
import appConfig from '../../app.json';

const APP_VERSION = appConfig.expo.version;

export const HEALTH_DISCLAIMER =
  'MacroMuscles provides general fitness and nutrition information for educational purposes only. ' +
  'It is not medical advice. Talk to a doctor or registered dietitian before starting a new exercise ' +
  'program or diet, especially if you have a medical condition, are pregnant, or take medication. ' +
  'Stop exercising and seek help if you feel pain, dizziness or shortness of breath.';

export default function SettingsPage({ navigation }) {
  const { colors, isDarkMode, toggleTheme } = useTheme();

  const [passwordVisible, setPasswordVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [blockedVisible, setBlockedVisible] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const [recoveryDays, setRecoveryDays] = useState(3);

  useEffect(() => {
    (async () => {
      try {
        const id = await getCurrentUserId();
        if (!id) return;
        const profile = await getUserProfile(id);
        if (profile?.recovery_days) setRecoveryDays(profile.recovery_days);
      } catch {
        // No profile yet: keep the default
      }
    })();
  }, []);

  const changeRecoveryDays = async (days) => {
    const previous = recoveryDays;
    setRecoveryDays(days);
    try {
      await saveUserProfile({ recovery_days: days });
    } catch (error) {
      setRecoveryDays(previous);
      Alert.alert('Error', error?.message || 'Could not save this setting.');
    }
  };

  const goToLogin = () => navigation.reset({ index: 0, routes: [{ name: 'Login' }] });

  const openUrl = async (url) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Could not open link', url);
    }
  };

  const emailSupport = (subject) =>
    openUrl(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`\n\n---\nMacroMuscles v${APP_VERSION} (${Platform.OS})`)}`);

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          await logoutUser();
          goToLogin();
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This permanently deletes your account and all of your data: profile, workouts, nutrition logs, measurements, posts, comments and friends. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Are you absolutely sure?', 'Your account will be deleted immediately.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete My Account',
                style: 'destructive',
                onPress: async () => {
                  try {
                    setDeleting(true);
                    await deleteAccount();
                    setDeleting(false);
                    Alert.alert('Account deleted', 'Your account and data have been permanently deleted.');
                    goToLogin();
                  } catch (error) {
                    setDeleting(false);
                    Alert.alert('Error', error?.message || 'Failed to delete your account. Please try again.');
                  }
                },
              },
            ]),
        },
      ]
    );
  };

  const closePasswordModal = () => {
    setPasswordVisible(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      Alert.alert('Missing information', 'Please fill in all fields.');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Password too short', 'Your new password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Passwords don't match", 'Please re-enter your new password.');
      return;
    }
    try {
      setSavingPassword(true);
      await changePassword(currentPassword, newPassword);
      closePasswordModal();
      Alert.alert('Password changed', 'Your password has been updated.');
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const openBlockedUsers = async () => {
    setBlockedVisible(true);
    setLoadingBlocked(true);
    try {
      setBlockedUsers(await getBlockedUsers());
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to load blocked users.');
    } finally {
      setLoadingBlocked(false);
    }
  };

  const handleUnblock = (user) => {
    Alert.alert(`Unblock ${user.name}?`, 'They will be able to see your public posts and send you friend requests again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unblock',
        onPress: async () => {
          try {
            await unblockUser(user.id);
            setBlockedUsers((prev) => prev.filter((u) => u.id !== user.id));
          } catch (error) {
            Alert.alert('Error', error?.message || 'Failed to unblock.');
          }
        },
      },
    ]);
  };

  const SettingItem = ({ icon, title, subtitle, onPress, rightComponent, iconColor }) => (
    <TouchableOpacity style={styles.settingItem} onPress={onPress} disabled={!onPress}>
      <View style={styles.settingLeft}>
        <Ionicons name={icon} size={22} color={iconColor || colors.secondary} />
        <View style={styles.settingText}>
          <Text style={[styles.settingTitle, { color: colors.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.settingSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
        </View>
      </View>
      {rightComponent || (onPress ? <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} /> : null)}
    </TouchableOpacity>
  );

  const Section = ({ title, children }) => (
    <View style={[styles.section, { backgroundColor: colors.surface }]}>
      {title ? <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text> : null}
      {children}
    </View>
  );

  const inputStyle = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={colors.statusBar} />

      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <Section title="Appearance">
          <SettingItem
            icon="moon"
            title="Dark Mode"
            subtitle="Switch between light and dark theme"
            rightComponent={
              <Switch
                value={isDarkMode}
                onValueChange={toggleTheme}
                trackColor={{ false: '#767577', true: colors.secondary }}
                thumbColor="#fff"
              />
            }
          />
        </Section>

        <Section title="Training">
          <SettingItem
            icon="body"
            iconColor={colors.primary}
            title="Muscle Recovery Time"
            subtitle="How long muscles stay coloured on your Home muscle map"
          />
          <View style={[styles.segmented, { backgroundColor: colors.surfaceSecondary }]}>
            {RECOVERY_OPTIONS.map((opt) => {
              const active = opt.days === recoveryDays;
              return (
                <TouchableOpacity
                  key={opt.days}
                  style={[styles.segment, active && { backgroundColor: colors.primary }]}
                  onPress={() => changeRecoveryDays(opt.days)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.segmentLabel, { color: active ? '#fff' : colors.text }]}>{opt.label}</Text>
                  <Text style={[styles.segmentSub, { color: active ? '#fff' : colors.textSecondary }]}>{opt.description}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Section>

        <Section title="Account">
          <SettingItem
            icon="person"
            title="Edit Profile"
            subtitle="Name, photo, height, weight and age"
            onPress={() => navigation.navigate('MainApp', { screen: 'Profile' })}
          />
          <SettingItem icon="key" title="Change Password" subtitle="Update your password" onPress={() => setPasswordVisible(true)} />
          <SettingItem icon="ban" title="Blocked Users" subtitle="Manage people you've blocked" onPress={openBlockedUsers} />
        </Section>

        <Section title="Support & Legal">
          <SettingItem icon="help-circle" title="Help & Support" subtitle="Questions, bugs or feedback" onPress={() => emailSupport('MacroMuscles support')} />
          <SettingItem icon="flag" title="Report a Safety Concern" subtitle="Tell us about abusive content or users" onPress={() => emailSupport('Safety report')} />
          <SettingItem icon="shield-checkmark" title="Privacy Policy" onPress={() => openUrl(PRIVACY_URL)} />
          <SettingItem icon="document-text" title="Terms of Use" onPress={() => openUrl(TERMS_URL)} />
          <SettingItem icon="medkit" title="Health Disclaimer" onPress={() => Alert.alert('Health Disclaimer', HEALTH_DISCLAIMER)} />
          <SettingItem icon="information-circle" title="About" subtitle={`MacroMuscles v${APP_VERSION}`} />
        </Section>

        <Section>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Ionicons name="log-out" size={22} color={colors.error} />
            <Text style={[styles.logoutText, { color: colors.error }]}>Log Out</Text>
          </TouchableOpacity>
        </Section>

        <Section title="Danger Zone">
          <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteAccount} disabled={deleting}>
            {deleting ? (
              <ActivityIndicator color="#e74c3c" />
            ) : (
              <>
                <Ionicons name="trash" size={22} color="#e74c3c" />
                <Text style={styles.deleteText}>Delete Account</Text>
              </>
            )}
          </TouchableOpacity>
          <Text style={[styles.deleteHint, { color: colors.textSecondary }]}>
            Permanently deletes your account and all associated data.
          </Text>
        </Section>

        <View style={{ height: 50 }} />
      </ScrollView>

      {/* Change password */}
      <Modal visible={passwordVisible} transparent animationType="slide" onRequestClose={closePasswordModal}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Change Password</Text>
            <TextInput style={inputStyle} placeholder="Current password" placeholderTextColor={colors.textTertiary} secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} autoCapitalize="none" textContentType="password" />
            <TextInput style={inputStyle} placeholder="New password (8+ characters)" placeholderTextColor={colors.textTertiary} secureTextEntry value={newPassword} onChangeText={setNewPassword} autoCapitalize="none" textContentType="newPassword" />
            <TextInput style={inputStyle} placeholder="Confirm new password" placeholderTextColor={colors.textTertiary} secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} autoCapitalize="none" textContentType="newPassword" />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, { backgroundColor: colors.surfaceSecondary }]} onPress={closePasswordModal}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, { backgroundColor: colors.primary }]} onPress={handleChangePassword} disabled={savingPassword}>
                {savingPassword ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '600' }}>Save</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Blocked users */}
      <Modal visible={blockedVisible} transparent animationType="slide" onRequestClose={() => setBlockedVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, maxHeight: '70%' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Blocked Users</Text>
            {loadingBlocked ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
            ) : (
              <FlatList
                data={blockedUsers}
                keyExtractor={(item) => String(item.id)}
                ListEmptyComponent={<Text style={{ color: colors.textSecondary, textAlign: 'center', marginVertical: 20 }}>You haven't blocked anyone.</Text>}
                renderItem={({ item }) => (
                  <View style={[styles.blockedRow, { borderBottomColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontSize: 16 }}>{item.name}</Text>
                    <TouchableOpacity onPress={() => handleUnblock(item)}>
                      <Text style={{ color: colors.secondary, fontWeight: '600' }}>Unblock</Text>
                    </TouchableOpacity>
                  </View>
                )}
              />
            )}
            <TouchableOpacity style={[styles.modalButton, { backgroundColor: colors.surfaceSecondary, marginTop: 16, flex: 0 }]} onPress={() => setBlockedVisible(false)}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 4, marginTop: 4 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  segmentLabel: { fontSize: 14, fontWeight: '600' },
  segmentSub: { fontSize: 11, marginTop: 2 },
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 15 },
  headerTitle: { fontSize: 20, fontWeight: 'bold' },
  section: { marginHorizontal: 15, marginBottom: 20, borderRadius: 12, padding: 20 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  settingItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  settingLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  settingText: { marginLeft: 15, flex: 1 },
  settingTitle: { fontSize: 16, fontWeight: '600' },
  settingSubtitle: { fontSize: 13, marginTop: 2 },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  logoutText: { fontSize: 16, fontWeight: '600', marginLeft: 10 },
  deleteButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 15,
    borderWidth: 1, borderColor: '#e74c3c', borderRadius: 8, backgroundColor: 'rgba(231, 76, 60, 0.1)',
  },
  deleteText: { fontSize: 16, fontWeight: '600', color: '#e74c3c', marginLeft: 10 },
  deleteHint: { fontSize: 13, textAlign: 'center', marginTop: 10 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 16 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 12 },
  modalButtons: { flexDirection: 'row', marginTop: 4 },
  modalButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 10, marginHorizontal: 4 },
  blockedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
