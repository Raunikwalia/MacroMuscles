import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

// Pick a photo from the camera or library, resize it, and return
// { uri, base64DataUri } (or null if the user cancelled / denied permission).
export async function pickPhoto({ source = 'library', maxSize = 1280, square = false, quality = 0.7 } = {}) {
  const permission = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    Alert.alert(
      'Permission needed',
      source === 'camera'
        ? 'Allow camera access in Settings to take a photo.'
        : 'Allow photo library access in Settings to choose a photo.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() }
      ]
    );
    return null;
  }

  const options = {
    mediaTypes: ['images'],
    allowsEditing: square,
    aspect: square ? [1, 1] : undefined,
    quality: 1
  };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);

  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];

  // Shrink the longest side to maxSize so uploads stay small
  const resize = (asset.width || 0) >= (asset.height || 0) ? { width: maxSize } : { height: maxSize };
  const needsResize = Math.max(asset.width || 0, asset.height || 0) > maxSize;
  const output = await manipulateAsync(asset.uri, needsResize ? [{ resize }] : [], {
    compress: quality,
    format: SaveFormat.JPEG,
    base64: true
  });

  return { uri: output.uri, base64DataUri: `data:image/jpeg;base64,${output.base64}` };
}

// Ask whether to use the camera or library, then pick
export function choosePhotoSource(onChoose) {
  Alert.alert('Add Photo', 'Choose a source', [
    { text: 'Take Photo', onPress: () => onChoose('camera') },
    { text: 'Choose from Library', onPress: () => onChoose('library') },
    { text: 'Cancel', style: 'cancel' }
  ]);
}
