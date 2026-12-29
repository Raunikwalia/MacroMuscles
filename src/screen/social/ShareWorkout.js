import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  StatusBar,
  ActivityIndicator,
  Image,
  ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { pickPhoto, choosePhotoSource } from '../../utils/image';
import { shareWorkout } from '../../api/social';
import { getWorkoutHistory } from '../../api/profile';
import { getCurrentUserId } from '../../api/auth';

import { useTheme } from '../../theme/ThemeContext';
export default function ShareWorkout({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [userId, setUserId] = useState(null);
  const [workouts, setWorkouts] = useState([]);
  const [selectedWorkout, setSelectedWorkout] = useState(null);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState('friends');
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const id = await getCurrentUserId();
      setUserId(id);
      if (id) {
        await loadWorkouts(id);
      }
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const loadWorkouts = async (id) => {
    try {
      const workoutData = await getWorkoutHistory(id);
      setWorkouts(Array.isArray(workoutData) ? workoutData : []);
    } catch (error) {
      Alert.alert('Error', 'Failed to load workout history');
    }
  };

  // selectedImage is { uri, base64DataUri } from pickPhoto (resized for upload)
  const addPhoto = async (source) => {
    try {
      const photo = await pickPhoto({ source, maxSize: 1280 });
      if (photo) setSelectedImage(photo);
    } catch (error) {
      Alert.alert('Error', 'Could not load that photo. Please try another one.');
    }
  };

  const showImageOptions = () => choosePhotoSource(addPhoto);

  const handleShare = async () => {
    if (!selectedWorkout) {
      Alert.alert('Error', 'Please select a workout to share');
      return;
    }

    if (!caption.trim()) {
      Alert.alert('Error', 'Please add a caption for your post');
      return;
    }

    try {
      setSharing(true);
      const workoutId = selectedWorkout.id || selectedWorkout._id;
      
      await shareWorkout(userId, workoutId, caption.trim(), visibility, selectedImage);
      
      navigation.goBack();
    } catch (error) {
      Alert.alert('Error', error.message || 'Failed to share workout');
    } finally {
      setSharing(false);
    }
  };

  const renderWorkoutItem = ({ item }) => {
    if (!item) return null;
    
    const itemId = item.id || item._id;
    const isSelected = selectedWorkout && (selectedWorkout.id === itemId || selectedWorkout._id === itemId);
    const formattedDate = item.completed_at ? new Date(item.completed_at).toLocaleDateString() : 'Unknown date';
    
    return (
      <TouchableOpacity
        style={[styles.workoutCard, isSelected && styles.selectedWorkout]}
        onPress={() => setSelectedWorkout(item)}
      >
        <View style={styles.workoutHeader}>
          <Text style={styles.workoutType}>{item.workout_type}</Text>
          <Text style={styles.workoutDate}>{formattedDate}</Text>
        </View>
        
        <View style={styles.workoutStats}>
          <View style={styles.statItem}>
            <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.statText}>{item.duration || 0} min</Text>
          </View>
          <View style={styles.statItem}>
            <Ionicons name="flame-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.statText}>{item.calories_burned || 0} cal</Text>
          </View>
          {item.exercises && (
            <View style={styles.statItem}>
              <Ionicons name="barbell-outline" size={16} color={colors.textSecondary} />
              <Text style={styles.statText}>{item.exercises.length} exercises</Text>
            </View>
          )}
        </View>
        
        {isSelected && (
          <View style={styles.selectedIndicator}>
            <Ionicons name="checkmark-circle" size={20} color="#44bd32" />
            <Text style={styles.selectedText}>Selected</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderVisibilityOption = (option, label, icon) => (
    <TouchableOpacity
      style={[
        styles.visibilityOption,
        visibility === option && styles.selectedVisibility
      ]}
      onPress={() => setVisibility(option)}
    >
      <Ionicons 
        name={icon} 
        size={20} 
        color={visibility === option ? '#fff' : '#666'} 
      />
      <Text style={[
        styles.visibilityText,
        visibility === option && styles.selectedVisibilityText
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#E53935" />
        <Text style={styles.loadingText}>Loading workouts...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surface} />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Share Workout</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Select a Workout</Text>
        
        <FlatList
          data={workouts}
          renderItem={renderWorkoutItem}
          keyExtractor={item => (item.id || item._id || Math.random()).toString()}
          contentContainerStyle={styles.workoutList}
          showsVerticalScrollIndicator={false}
          scrollEnabled={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="fitness-outline" size={64} color={colors.textTertiary} />
              <Text style={styles.emptyText}>No workouts to share</Text>
              <Text style={styles.emptySubtext}>
                Complete some workouts first to share them
              </Text>
            </View>
          }
        />

        {selectedWorkout && (
          <>
            {/* Workout Details - Always Visible */}
            <View style={styles.workoutDetails}>
              <Text style={styles.detailsTitle}>Workout Summary</Text>
              <View style={styles.detailsGrid}>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Duration</Text>
                  <Text style={styles.detailValue}>{selectedWorkout.duration || 0} min</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Calories</Text>
                  <Text style={styles.detailValue}>{selectedWorkout.calories_burned || 0}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Date</Text>
                  <Text style={styles.detailValue}>
                    {new Date(selectedWorkout.completed_at || selectedWorkout.date).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Type</Text>
                  <Text style={styles.detailValue}>{selectedWorkout.workout_type}</Text>
                </View>
              </View>
            </View>

            {/* Photo Section */}
            <Text style={styles.sectionTitle}>Add Photo (Optional)</Text>
            <View style={styles.photoSection}>
              {selectedImage ? (
                <View style={styles.selectedImageContainer}>
                  <Image source={{ uri: selectedImage.uri }} style={styles.selectedImage} />
                  <TouchableOpacity 
                    style={styles.removeImageButton}
                    onPress={() => setSelectedImage(null)}
                  >
                    <Ionicons name="close-circle" size={24} color="#e74c3c" />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.addPhotoButton} onPress={showImageOptions}>
                  <Ionicons name="camera" size={32} color="#E53935" />
                  <Text style={styles.addPhotoText}>Add Photo</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.sectionTitle}>Caption</Text>
            <TextInput
              style={styles.captionInput}
              placeholder="What's on your mind about this workout?"
              placeholderTextColor={colors.inputPlaceholder}
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={500}
            />
            <Text style={styles.characterCount}>
              {caption.length}/500
            </Text>

            <Text style={styles.sectionTitle}>Visibility</Text>
            <View style={styles.visibilityContainer}>
              {renderVisibilityOption('friends', 'Friends Only', 'people-outline')}
              {renderVisibilityOption('public', 'Public', 'globe-outline')}
              {renderVisibilityOption('private', 'Private', 'lock-closed-outline')}
            </View>

            <TouchableOpacity
              style={[
                styles.shareButton,
                (!selectedWorkout || !caption.trim() || sharing) && styles.shareButtonDisabled
              ]}
              onPress={handleShare}
              disabled={!selectedWorkout || !caption.trim() || sharing}
            >
              {sharing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="share-social" size={20} color="#fff" />
                  <Text style={styles.shareButtonText}>Share Workout</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
  },
  content: {
    flex: 1,
    padding: 15,
  },
  workoutDetails: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
  },
  detailsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 12,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  detailItem: {
    width: '48%',
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
  },
  photoSection: {
    marginBottom: 20,
  },
  selectedImageContainer: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  selectedImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  removeImageButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
  },
  addPhotoButton: {
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: '#E53935',
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoText: {
    marginTop: 8,
    fontSize: 16,
    color: '#E53935',
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 10,
    marginTop: 20,
  },
  workoutList: {
    paddingBottom: 20,
  },
  workoutCard: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selectedWorkout: {
    borderColor: '#E53935',
    backgroundColor: 'rgba(229,57,53,0.12)',
  },
  workoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  workoutType: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
  },
  workoutDate: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  workoutStats: {
    flexDirection: 'row',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 15,
  },
  statText: {
    marginLeft: 5,
    fontSize: 14,
    color: colors.textSecondary,
  },
  selectedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  selectedText: {
    marginLeft: 5,
    fontSize: 14,
    color: '#44bd32',
    fontWeight: 'bold',
  },
  captionInput: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 15,
    fontSize: 16,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  characterCount: {
    textAlign: 'right',
    fontSize: 12,
    color: colors.textTertiary,
    marginTop: 5,
  },
  visibilityContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  visibilityOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginHorizontal: 5,
  },
  selectedVisibility: {
    backgroundColor: '#E53935',
  },
  visibilityText: {
    marginLeft: 5,
    fontSize: 14,
    color: colors.textSecondary,
  },
  selectedVisibilityText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  shareButton: {
    backgroundColor: '#E53935',
    borderRadius: 12,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 30,
  },
  shareButtonDisabled: {
    backgroundColor: colors.surfaceTertiary,
  },
  shareButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textSecondary,
    marginTop: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: 5,
  },
});