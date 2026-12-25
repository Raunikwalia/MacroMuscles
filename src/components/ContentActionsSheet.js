import React, { useState, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, TextInput, Alert, ActivityIndicator, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { reportContent, blockUser, deletePost, deleteComment } from '../api/social';

const REASONS = [
  { id: 'spam', label: 'Spam or scam' },
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'hate', label: 'Hate speech' },
  { id: 'nudity', label: 'Nudity or sexual content' },
  { id: 'violence', label: 'Violence or threats' },
  { id: 'self_harm', label: 'Self-harm or eating disorder' },
  { id: 'misinformation', label: 'Dangerous health misinformation' },
  { id: 'other', label: 'Something else' }
];

/**
 * Bottom sheet with safety actions for a post, comment or user.
 *
 * target: {
 *   type: 'post' | 'comment' | 'user',
 *   id: string,              // post/comment/user id
 *   userId: string,          // author / user being acted on
 *   userName?: string,
 *   isOwn?: boolean,         // your own content: shows Delete instead of Report/Block
 *   canDelete?: boolean      // e.g. post owner deleting a comment on their post
 * }
 * onDeleted(target), onBlocked(userId), onReported(target) are optional callbacks.
 */
export default function ContentActionsSheet({ visible, target, onClose, onDeleted, onBlocked, onReported }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [step, setStep] = useState('menu'); // 'menu' | 'report'
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  if (!target) return null;

  const close = () => {
    setStep('menu');
    setReason(null);
    setDetails('');
    setBusy(false);
    onClose && onClose();
  };

  const noun = target.type === 'post' ? 'post' : target.type === 'comment' ? 'comment' : 'user';
  const name = target.userName || 'this user';

  const handleDelete = () => {
    Alert.alert(`Delete ${noun}?`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            setBusy(true);
            if (target.type === 'post') await deletePost(target.id);
            else await deleteComment(target.id);
            onDeleted && onDeleted(target);
            close();
          } catch (e) {
            setBusy(false);
            Alert.alert('Error', e?.message || `Could not delete the ${noun}.`);
          }
        }
      }
    ]);
  };

  const handleBlock = () => {
    Alert.alert(
      `Block ${name}?`,
      "You won't see each other's posts, comments or profiles, and any friendship will be removed. You can unblock them in Settings.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusy(true);
              await blockUser(target.userId);
              onBlocked && onBlocked(target.userId);
              close();
              Alert.alert('Blocked', `${name} has been blocked.`);
            } catch (e) {
              setBusy(false);
              Alert.alert('Error', e?.message || 'Could not block this user.');
            }
          }
        }
      ]
    );
  };

  const submitReport = async () => {
    if (!reason) return;
    try {
      setBusy(true);
      const res = await reportContent(target.type, target.id, reason, details.trim());
      onReported && onReported(target);
      close();
      Alert.alert('Report sent', res?.message || 'Thanks. We review every report within 24 hours.', [
        { text: 'OK' },
        ...(target.type !== 'user' && target.userId ? [{ text: `Also block ${name}`, style: 'destructive', onPress: handleBlock }] : [])
      ]);
    } catch (e) {
      setBusy(false);
      Alert.alert('Error', e?.message || 'Could not send the report. Please try again.');
    }
  };

  const Row = ({ icon, label, onPress, destructive }) => (
    <TouchableOpacity style={[styles.row, { borderBottomColor: colors.border }]} onPress={onPress} disabled={busy}>
      <Ionicons name={icon} size={20} color={destructive ? colors.error : colors.text} />
      <Text style={[styles.rowText, { color: destructive ? colors.error : colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.overlay} onPress={close}>
        <Pressable style={[styles.sheet, { backgroundColor: colors.surface }]} onPress={() => {}}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          {busy && <ActivityIndicator style={{ marginBottom: 12 }} color={colors.primary} />}

          {step === 'menu' && (
            <>
              {(target.isOwn || target.canDelete) && target.type !== 'user' && (
                <Row icon="trash-outline" label={`Delete ${noun}`} onPress={handleDelete} destructive />
              )}
              {!target.isOwn && (
                <>
                  <Row icon="flag-outline" label={`Report ${noun}`} onPress={() => setStep('report')} destructive />
                  {target.userId && <Row icon="ban-outline" label={`Block ${name}`} onPress={handleBlock} destructive />}
                </>
              )}
              <Row icon="close" label="Cancel" onPress={close} />
            </>
          )}

          {step === 'report' && (
            <>
              <Text style={[styles.title, { color: colors.text }]}>Why are you reporting this {noun}?</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                Your report is anonymous. We review reports within 24 hours.
              </Text>
              {REASONS.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  style={[styles.reason, { borderColor: reason === r.id ? colors.primary : colors.border }]}
                  onPress={() => setReason(r.id)}
                >
                  <Ionicons
                    name={reason === r.id ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={reason === r.id ? colors.primary : colors.textSecondary}
                  />
                  <Text style={[styles.reasonText, { color: colors.text }]}>{r.label}</Text>
                </TouchableOpacity>
              ))}
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
                placeholder="Add details (optional)"
                placeholderTextColor={colors.textTertiary}
                value={details}
                onChangeText={setDetails}
                maxLength={1000}
                multiline
              />
              <View style={styles.buttons}>
                <TouchableOpacity style={[styles.button, { backgroundColor: colors.surfaceSecondary }]} onPress={() => setStep('menu')}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: reason ? colors.primary : colors.surfaceTertiary }]}
                  onPress={submitReport}
                  disabled={!reason || busy}
                >
                  <Text style={{ color: '#fff', fontWeight: '600' }}>Submit report</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { fontSize: 16, marginLeft: 14, fontWeight: '500' },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
  subtitle: { fontSize: 13, marginBottom: 12 },
  reason: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10, marginBottom: 8 },
  reasonText: { fontSize: 15, marginLeft: 10 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, minHeight: 60, marginTop: 4, textAlignVertical: 'top' },
  buttons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  button: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 10, marginHorizontal: 4 }
});
