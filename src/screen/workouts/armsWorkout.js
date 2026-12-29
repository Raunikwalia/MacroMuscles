import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Animated,
  Dimensions,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { saveWorkoutHistory } from '../../api/workouts';
import { getCurrentUserId } from '../../api/auth';
import { updateUserStatistics } from '../../api/profile';
import UniversalWorkoutGIF from '../../components/UniversalWorkoutGIF';
import { getWorkoutData, workoutAnimations } from '../../data/workoutAnimations';
import { groupsFromExercises } from '../../utils/muscleRecovery';

import { useTheme } from '../../theme/ThemeContext';
const { width } = Dimensions.get('window');

const CyclingImage = ({ images, size = 56, onPress }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % images.length);
    }, 1000);
    return () => clearInterval(interval);
  }, [images.length]);

  if (!images.length) return null;

  // Slight left offset for inner image so it is less offcentered
  const innerOffset = -4;

  return (
    <TouchableOpacity onPress={onPress}>
      <View style={[styles.cycleImageContainer, { width: size, height: size, borderRadius: size / 2 }]}>
        <Image
          source={images[index]}
          style={{ width: size, height: size, borderRadius: size / 2, marginLeft: innerOffset }}
        />
      </View>
    </TouchableOpacity>
  );
};

export default function ArmsWorkout({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [exercises, setExercises] = useState([
    { id: '1', name: 'Barbell Curl', sets: [{ weight: 25, reps: 12, completed: false }], maxReps: 15, muscle: 'biceps' },
    { id: '2', name: 'Hammer Curl', sets: [{ weight: 15, reps: 12, completed: false }], maxReps: 15, muscle: 'biceps' },
    { id: '3', name: 'Preacher Curl', sets: [{ weight: 20, reps: 10, completed: false }], maxReps: 12, muscle: 'biceps' },
    { id: '4', name: 'Tricep Pushdown', sets: [{ weight: 30, reps: 12, completed: false }], maxReps: 15, muscle: 'triceps' },
    { id: '5', name: 'Overhead Tricep Extension', sets: [{ weight: 20, reps: 12, completed: false }], maxReps: 15, muscle: 'triceps' },
    { id: '6', name: 'Dips', sets: [{ weight: 0, reps: 10, completed: false }], maxReps: 12, muscle: 'triceps' },
    { id: '7', name: 'Skull Crusher', sets: [{ weight: 20, reps: 12, completed: false }], maxReps: 15, muscle: 'triceps' },
    { id: '8', name: 'Cable Curl', sets: [{ weight: 15, reps: 12, completed: false }], maxReps: 15, muscle: 'biceps' },
    { id: '9', name: 'Tricep Rope Pushdown', sets: [{ weight: 20, reps: 12, completed: false }], maxReps: 15, muscle: 'triceps' },
    { id: '10', name: 'Concentration Curl', sets: [{ weight: 12, reps: 10, completed: false }], maxReps: 12, muscle: 'biceps' },
  ]);

  const [editMode, setEditMode] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseMaxReps, setNewExerciseMaxReps] = useState('');
  const [newExerciseMuscle, setNewExerciseMuscle] = useState('biceps');
  const [workoutStarted, setWorkoutStarted] = useState(false);
  const [animationModalVisible, setAnimationModalVisible] = useState(false);
  const [selectedExerciseForAnimation, setSelectedExerciseForAnimation] = useState(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const bicepsExercises = exercises.filter(ex => ex.muscle === 'biceps');
  const tricepsExercises = exercises.filter(ex => ex.muscle === 'triceps');

  const showExercisePopup = (exerciseKey) => {
    setSelectedExerciseForAnimation(exerciseKey);
    setAnimationModalVisible(true);
  };

  const showExerciseAnimation = (exerciseName) => {
    const animationMap = {
      'Skull Crusher': 'skullCrusher',
    };
    const animationKey = animationMap[exerciseName];
    if (animationKey) {
      setSelectedExerciseForAnimation(animationKey);
      setAnimationModalVisible(true);
    } else {
      Alert.alert('Animation Not Available', `Animation for ${exerciseName} is not available yet.`);
    }
  };

  const hasAnimation = (exerciseName) => {
    const animationMap = {
      'Skull Crusher': 'skullCrusher',
    };
    return animationMap.hasOwnProperty(exerciseName);
  };

  const addSet = (exerciseId) => {
    setExercises(exercises.map(exercise => {
      if (exercise.id === exerciseId) {
        const lastSet = exercise.sets[exercise.sets.length - 1];
        return {
          ...exercise,
          sets: [...exercise.sets, {
            weight: lastSet.weight,
            reps: lastSet.reps,
            completed: false
          }]
        };
      }
      return exercise;
    }));
  };

  const removeSet = (exerciseId, setIndex) => {
    setExercises(exercises.map(exercise => {
      if (exercise.id === exerciseId && exercise.sets.length > 1) {
        return {
          ...exercise,
          sets: exercise.sets.filter((_, index) => index !== setIndex)
        };
      }
      return exercise;
    }));
  };

  const toggleSetCompletion = (exerciseId, setIndex) => {
    setExercises(exercises.map(exercise => {
      if (exercise.id === exerciseId) {
        return {
          ...exercise,
          sets: exercise.sets.map((set, index) => {
            if (index === setIndex) {
              return { ...set, completed: !set.completed };
            }
            return set;
          })
        };
      }
      return exercise;
    }));
  };

  const updateSetWeight = (exerciseId, setIndex, weight) => {
    setExercises(exercises.map(exercise => {
      if (exercise.id === exerciseId) {
        return {
          ...exercise,
          sets: exercise.sets.map((set, index) => {
            if (index === setIndex) {
              return { ...set, weight: parseInt(weight) || 0 };
            }
            return set;
          })
        };
      }
      return exercise;
    }));
  };

  const updateSetReps = (exerciseId, setIndex, reps) => {
    setExercises(exercises.map(exercise => {
      if (exercise.id === exerciseId) {
        return {
          ...exercise,
          sets: exercise.sets.map((set, index) => {
            if (index === setIndex) {
              return { ...set, reps: parseInt(reps) || 0 };
            }
            return set;
          })
        };
      }
      return exercise;
    }));
  };

  const addNewExercise = () => {
    if (newExerciseName.trim() === '') return;

    const newExercise = {
      id: Date.now().toString(),
      name: newExerciseName,
      sets: [{ weight: 0, reps: 10, completed: false }],
      maxReps: parseInt(newExerciseMaxReps) || 12,
      muscle: newExerciseMuscle,
    };

    setExercises([...exercises, newExercise]);
    setNewExerciseName('');
    setNewExerciseMaxReps('');
    setModalVisible(false);
  };

  const removeExercise = (exerciseId) => {
    setExercises(exercises.filter(exercise => exercise.id !== exerciseId));
  };

  const startWorkout = () => {
    setExercises(exercises.map(exercise => ({
      ...exercise,
      sets: exercise.sets.map(set => ({ ...set, completed: false }))
    })));

    if (editMode) setEditMode(false);

    Animated.sequence([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: -20,
        duration: 0,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      setWorkoutStarted(true);
    });
  };

  const completeWorkout = async () => {
    try {
      const completedSets = exercises.reduce(
        (acc, ex) => acc + ex.sets.filter(set => set.completed).length,
        0
      );
      const duration = completedSets * 1; // 1 min/set
      const caloriesBurned = completedSets * 10;
      const userId = await getCurrentUserId();
      if (userId) {
        await saveWorkoutHistory({
          user_id: userId,
          workout_type: 'Arms',
          muscle_groups: groupsFromExercises(exercises),
          duration,
          calories_burned: caloriesBurned,
        });
        await updateUserStatistics({
          user_id: userId,
          workout_duration: duration,
          calories_burned: caloriesBurned,
        });
      } else {
        Alert.alert('Not Logged In', 'Log in to save your workout history.');
      }
      setWorkoutStarted(false);
      navigation.goBack();
    } catch (error) {
      console.error('Error saving workout:', error);
      Alert.alert('Error', 'Failed to save your workout history.');
    }
  };

  const calculateProgress = () => {
    const totalSets = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
    const completedSets = exercises.reduce(
      (acc, ex) => acc + ex.sets.filter(set => set.completed).length,
      0
    );
    return totalSets > 0 ? (completedSets / totalSets) * 100 : 0;
  };

  const progressPercentage = calculateProgress();

  const renderExerciseCard = (exercise) => {
    const animKey = Object.keys(workoutAnimations).find(k => workoutAnimations[k].exerciseName === exercise.name);
    const images = animKey ? workoutAnimations[animKey].images : [];

    const borderColor = exercise.muscle === 'biceps' ? '#00c853' : '#fbc02d';

    return (
      <View key={exercise.id} style={styles.exerciseCard}>
        <View style={[styles.exerciseHeader, { justifyContent: 'space-between' }]}>
          <View style={styles.exerciseNameContainer}>
            <View style={[styles.muscleDot, { backgroundColor: borderColor }]} />
            <Text style={styles.exerciseName}>{exercise.name}</Text>
          </View>
          {images.length > 0 && (
            <CyclingImage images={images} size={56} onPress={() => showExercisePopup(animKey)} />
          )}
        </View>

        <View style={styles.setsHeader}>
          <Text style={styles.setsHeaderText}>SET</Text>
          <Text style={styles.setsHeaderText}>KG</Text>
          <Text style={styles.setsHeaderText}>REPS</Text>
          <Text style={styles.setsHeaderText}></Text>
        </View>

        {exercise.sets.map((set, setIndex) => (
          <Animated.View
            key={setIndex}
            style={[styles.setRow, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
          >
            <Text style={styles.setText}>{setIndex + 1}</Text>

            <TextInput
              style={[styles.weightInput, set.completed && styles.inputCompleted]}
              value={set.weight.toString()}
              onChangeText={(text) => updateSetWeight(exercise.id, setIndex, text)}
              keyboardType="numeric"
              editable={!set.completed}
            />

            <TextInput
              style={[styles.repsInput, set.completed && styles.inputCompleted]}
              value={set.reps.toString()}
              onChangeText={(text) => updateSetReps(exercise.id, setIndex, text)}
              keyboardType="numeric"
              editable={!set.completed}
            />

            <TouchableOpacity
              style={[styles.checkButton, set.completed && styles.checkButtonCompleted]}
              onPress={() => toggleSetCompletion(exercise.id, setIndex)}
            >
              {set.completed ? (
                <Ionicons name="checkmark" size={18} color="#fff" />
              ) : (
                <Text style={styles.checkButtonText}>DO</Text>
              )}
            </TouchableOpacity>

            {editMode && (
              <TouchableOpacity
                style={styles.removeSetButton}
                onPress={() => removeSet(exercise.id, setIndex)}
              >
                <Ionicons name="remove-circle-outline" size={20} color="#E53935" />
              </TouchableOpacity>
            )}
          </Animated.View>
        ))}

        <View style={styles.maxRepsRow}>
          <Text style={styles.maxRepsText}>Max Reps: {exercise.maxReps}</Text>
        </View>

        <TouchableOpacity style={styles.addSetButton} onPress={() => addSet(exercise.id)}>
          <Ionicons name="add-circle-outline" size={20} color={colors.textTertiary} />
          <Text style={styles.addSetText}>Add Set</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surfaceSecondary} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Arms Workout</Text>
        <TouchableOpacity style={styles.editButton} onPress={() => setEditMode(!editMode)}>
          <Text style={styles.editButtonText}>{editMode ? 'Done' : 'Edit'}</Text>
        </TouchableOpacity>
      </View>

      {/* Progress Bar */}
      {workoutStarted && (
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <Animated.View style={[styles.progressFill, { width: `${progressPercentage}%` }]} />
          </View>
          <Text style={styles.progressText}>{Math.round(progressPercentage)}% Complete</Text>
        </View>
      )}

      {!workoutStarted ? (
        <View style={styles.startSection}>
          <Image source={require('../../assets/kettle.jpg')} style={styles.workoutImage} resizeMode="cover" />
          <View style={styles.workoutInfoContainer}>
            <Text style={styles.workoutInfoTitle}>Arms Workout</Text>
            <Text style={styles.workoutInfoText}>
              A focused workout targeting biceps and triceps for stronger, more defined arms.
              {'\n\n'}• 6 exercises{'\n'}• Estimated time: 30-45 min{'\n'}• Difficulty: Intermediate
            </Text>
            <TouchableOpacity style={styles.startButton} onPress={startWorkout}>
              <Text style={styles.startButtonText}>START WORKOUT</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
          <View style={styles.workoutContainer}>
            <View style={styles.debugInfo}>
              <Text style={styles.debugText}>Total Exercises: {exercises.length}</Text>
              <Text style={styles.debugText}>
                Biceps: {bicepsExercises.length} | Triceps: {tricepsExercises.length}
              </Text>
            </View>

            <View style={styles.muscleSection}>
              <View style={styles.muscleTitleContainer}>
                <View style={[styles.muscleDot, { backgroundColor: '#00c853' }]} />
                <Text style={styles.muscleTitle}>BICEPS ({bicepsExercises.length})</Text>
              </View>
              {bicepsExercises.map(renderExerciseCard)}
            </View>

            <View style={styles.muscleSection}>
              <View style={styles.muscleTitleContainer}>
                <View style={[styles.muscleDot, { backgroundColor: '#fbc02d' }]} />
                <Text style={styles.muscleTitle}>TRICEPS ({tricepsExercises.length})</Text>
              </View>
              {tricepsExercises.map(renderExerciseCard)}
            </View>

            <TouchableOpacity style={styles.completeButton} onPress={completeWorkout}>
              <Text style={styles.completeButtonText}>COMPLETE WORKOUT</Text>
            </TouchableOpacity>

            {editMode && (
              <TouchableOpacity style={styles.addExerciseButton} onPress={() => setModalVisible(true)}>
                <Ionicons name="add-circle" size={24} color="#fff" />
                <Text style={styles.addExerciseText}>Add Exercise</Text>
              </TouchableOpacity>
            )}

            <View style={{ height: 80 }} />
          </View>
        </ScrollView>
      )}

      {/* Add Exercise Modal */}
      <Modal animationType="slide" transparent visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add New Exercise</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Exercise Name"
              placeholderTextColor={colors.inputPlaceholder}
              value={newExerciseName}
              onChangeText={setNewExerciseName}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Max Reps"
              placeholderTextColor={colors.inputPlaceholder}
              value={newExerciseMaxReps}
              onChangeText={setNewExerciseMaxReps}
              keyboardType="numeric"
            />
            <View style={styles.muscleTypeContainer}>
              <Text style={styles.muscleTypeLabel}>Muscle Group:</Text>
              <View style={styles.muscleTypeButtons}>
                <TouchableOpacity
                  style={[styles.muscleTypeButton, newExerciseMuscle === 'biceps' && styles.muscleTypeButtonActive]}
                  onPress={() => setNewExerciseMuscle('biceps')}
                >
                  <Text
                    style={[
                      styles.muscleTypeButtonText,
                      newExerciseMuscle === 'biceps' && styles.muscleTypeButtonTextActive,
                    ]}
                  >
                    Biceps
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.muscleTypeButton, newExerciseMuscle === 'triceps' && styles.muscleTypeButtonActive]}
                  onPress={() => setNewExerciseMuscle('triceps')}
                >
                  <Text
                    style={[
                      styles.muscleTypeButtonText,
                      newExerciseMuscle === 'triceps' && styles.muscleTypeButtonTextActive,
                    ]}
                  >
                    Triceps
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, styles.cancelButton]} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.saveButton]} onPress={addNewExercise}>
                <Text style={styles.saveButtonText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Exercise Animation Modal */}
      <Modal animationType="fade" transparent visible={animationModalVisible} onRequestClose={() => setAnimationModalVisible(false)}>
        <View style={styles.popupOverlay}>
          <View style={styles.popupContent}>
            <TouchableOpacity style={styles.popupClose} onPress={() => setAnimationModalVisible(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <ScrollView contentContainerStyle={styles.popupScroll}>
              {selectedExerciseForAnimation && (
                <UniversalWorkoutGIF
                  {...getWorkoutData(selectedExerciseForAnimation)}
                  showInstructions
                  showTips
                  showSafety
                  expandable
                  animationHeight={300}
                  style={styles.popupGif}
                />
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: { padding: 8 },
  cycleImageContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
    backgroundColor: colors.surface,
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.text },
  editButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.surfaceSecondary,
  },
  editButtonText: { fontSize: 14, fontWeight: '500', color: colors.text },
  progressContainer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surfaceSecondary },
  progressBar: { height: 6, backgroundColor: colors.surfaceSecondary, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#E53935', borderRadius: 3 },
  progressText: { marginTop: 8, fontSize: 12, color: colors.textSecondary, textAlign: 'right' },
  scrollView: { flex: 1 },
  startSection: { margin: 16, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceSecondary },
  workoutImage: { width: '100%', height: 200 },
  workoutInfoContainer: { padding: 16 },
  workoutInfoTitle: { fontSize: 24, fontWeight: 'bold', color: colors.text, marginBottom: 12 },
  workoutInfoText: { fontSize: 14, lineHeight: 22, color: colors.textSecondary, marginBottom: 20 },
  startButton: { backgroundColor: '#E53935', paddingVertical: 16, borderRadius: 8, alignItems: 'center' },
  startButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  workoutContainer: { padding: 16 },
  muscleSection: { marginBottom: 24 },
  muscleTitleContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  muscleDot: { width: 12, height: 12, borderRadius: 6, marginRight: 8 },
  muscleTitle: { fontSize: 16, fontWeight: 'bold', color: colors.text, letterSpacing: 1 },
  exerciseCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  exerciseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  exerciseNameContainer: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  exerciseActions: { flexDirection: 'row', alignItems: 'center' },
  animationButton: { padding: 8, marginRight: 8 },
  exerciseName: { fontSize: 16, fontWeight: '600', color: colors.text },
  removeExerciseButton: { padding: 4 },
  setsHeader: { flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 8 },
  setsHeaderText: { flex: 1, fontSize: 12, color: colors.textTertiary, textAlign: 'center', fontWeight: '600' },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  setText: { flex: 1, textAlign: 'center', color: colors.textSecondary },
  weightInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 8,
    padding: 8,
    textAlign: 'center',
    marginHorizontal: 4,
    color: colors.text,
    backgroundColor: colors.surfaceTertiary,
  },
  repsInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 8,
    padding: 8,
    textAlign: 'center',
    marginHorizontal: 4,
    color: colors.text,
    backgroundColor: colors.surfaceTertiary,
  },
  inputCompleted: { backgroundColor: 'rgba(76, 175, 80, 0.2)', borderColor: '#4CAF50' },
  checkButton: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E53935',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
    backgroundColor: 'transparent',
  },
  checkButtonText: { color: '#E53935', fontWeight: 'bold', fontSize: 12 },
  checkButtonCompleted: { backgroundColor: '#4CAF50', borderColor: '#4CAF50' },
  removeSetButton: { padding: 4, marginLeft: 4 },
  maxRepsRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingVertical: 8 },
  maxRepsText: { fontSize: 12, color: colors.textTertiary },
  addSetButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, marginTop: 4 },
  addSetText: { fontSize: 14, color: colors.textTertiary, marginLeft: 4 },
  completeButton: { backgroundColor: '#4CAF50', paddingVertical: 16, borderRadius: 8, alignItems: 'center', marginTop: 16 },
  completeButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  addExerciseButton: { flexDirection: 'row', backgroundColor: '#E53935', marginHorizontal: 16, marginVertical: 16, paddingVertical: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  addExerciseText: { color: '#fff', fontSize: 16, fontWeight: '500', marginLeft: 8 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    padding: 20,
    width: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: colors.text,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    color: colors.text,
    backgroundColor: colors.surfaceTertiary,
  },
  muscleTypeContainer: {
    marginBottom: 20,
  },
  muscleTypeLabel: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  muscleTypeButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  muscleTypeButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginHorizontal: 4,
  },
  muscleTypeButtonActive: {
    backgroundColor: '#E53935',
    borderColor: '#E53935',
  },
  muscleTypeButtonText: {
    color: colors.textSecondary,
    fontWeight: '500',
  },
  muscleTypeButtonTextActive: {
    color: '#fff',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: colors.surfaceSecondary,
    marginRight: 8,
  },
  cancelButtonText: {
    color: colors.textSecondary,
  },
  saveButton: {
    backgroundColor: '#E53935',
    marginLeft: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: '500',
  },
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  popupContent: {
    width: width * 0.85,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    overflow: 'hidden',
  },
  popupClose: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 1,
  },
  popupScroll: {
    padding: 20,
    paddingTop: 44,
    alignItems: 'center',
  },
  popupGif: {
    borderRadius: 12,
  },
});
