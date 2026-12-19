import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { pickPhoto } from '../utils/image';
import { uploadProfilePicture } from '../api/profileEnhancements';

// Modal to take/choose a profile photo, crop it square, and upload it.
// onSuccess(dataUri | null) is called after a successful upload or removal.
export default function ProfilePictureUpload({ visible, onClose, onSuccess, hasPicture }) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState(null); // { uri, base64DataUri }
  const [uploading, setUploading] = useState(false);

  const close = () => {
    setSelected(null);
    setUploading(false);
    onClose && onClose();
  };

  const choose = async (source) => {
    try {
      const photo = await pickPhoto({ source, maxSize: 512, square: true, quality: 0.75 });
      if (photo) setSelected(photo);
    } catch (error) {
      Alert.alert('Error', 'Could not load that photo. Please try another one.');
    }
  };

  const upload = async () => {
    if (!selected) return;
    try {
      setUploading(true);
      await uploadProfilePicture(selected.base64DataUri);
      onSuccess && onSuccess(selected.base64DataUri);
      close();
    } catch (error) {
      setUploading(false);
      Alert.alert('Upload failed', error?.message || 'Please try again.');
    }
  };

  const remove = () => {
    Alert.alert('Remove profile photo?', '', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            setUploading(true);
            await uploadProfilePicture(null);
            onSuccess && onSuccess(null);
            close();
          } catch (error) {
            setUploading(false);
            Alert.alert('Error', error?.message || 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Profile Photo</Text>
            <TouchableOpacity onPress={close} style={styles.closeButton} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {selected ? (
            <View style={styles.previewContainer}>
              <Image source={{ uri: selected.uri }} style={styles.previewImage} />
              {uploading ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <View style={{ flexDirection: 'row' }}>
                  <TouchableOpacity style={[styles.secondaryButton, { backgroundColor: colors.surfaceSecondary }]} onPress={() => setSelected(null)}>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>Choose Another</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.uploadButton} onPress={upload}>
                    <Text style={styles.uploadButtonText}>Save</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : (
            <>
              <View style={styles.optionsContainer}>
                <TouchableOpacity style={[styles.option, { backgroundColor: colors.surfaceSecondary }]} onPress={() => choose('camera')}>
                  <Ionicons name="camera" size={32} color="#E53935" />
                  <Text style={[styles.optionText, { color: colors.textSecondary }]}>Take Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.option, { backgroundColor: colors.surfaceSecondary }]} onPress={() => choose('library')}>
                  <Ionicons name="images" size={32} color="#E53935" />
                  <Text style={[styles.optionText, { color: colors.textSecondary }]}>Choose from Library</Text>
                </TouchableOpacity>
              </View>
              {hasPicture && (
                <TouchableOpacity onPress={remove} disabled={uploading} style={{ alignItems: 'center', paddingVertical: 8 }}>
                  {uploading ? <ActivityIndicator color={colors.primary} /> : <Text style={{ color: colors.error, fontWeight: '600' }}>Remove Current Photo</Text>}
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { borderRadius: 16, padding: 20, width: '85%', maxWidth: 400 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 18, fontWeight: 'bold' },
  closeButton: { padding: 4 },
  optionsContainer: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 12 },
  option: { alignItems: 'center', padding: 16, borderRadius: 12, minWidth: 120 },
  optionText: { marginTop: 8, fontSize: 14, textAlign: 'center' },
  previewContainer: { alignItems: 'center' },
  previewImage: { width: 140, height: 140, borderRadius: 70, marginBottom: 16 },
  secondaryButton: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 8, marginRight: 10 },
  uploadButton: { backgroundColor: '#E53935', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  uploadButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
