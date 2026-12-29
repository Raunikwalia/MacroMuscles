import React, { useState, useRef, useMemo } from 'react';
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
import { groupsFromExercises } from '../../utils/muscleRecovery';
import { useTheme } from '../../theme/ThemeContext';
const { width } = Dimensions.get('window');
export default function ChestBackWorkout({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [exercises, setExercises] = useState([
    {
      id: '1',
      name: 'Bench Press',
      sets: [{ weight: 80, reps: 10, completed: false }],
      maxReps: 12,
      muscle: 'chest',
    },
    {
      id: '2',
      name: 'Incline Dumbbell Press',
      sets: [{ weight: 25, reps: 12, completed: false }],
      maxReps: 15,
      muscle: 'chest',
    },
    {
      id: '3',
      name: 'Cable Fly',
      sets: [{ weight: 15, reps: 15, completed: false }],
      maxReps: 20,
      muscle: 'chest',
    },
    {
      id: '4',
      name: 'Pull-ups',
      sets: [{ weight: 0, reps: 8, completed: false }],
      maxReps: 12,
      muscle: 'back',
    },
    {
      id: '5',
      name: 'Barbell Row',
      sets: [{ weight: 60, reps: 10, completed: false }],
      maxReps: 12,
      muscle: 'back',
    },
    {
      id: '6',
      name: 'Lat Pulldown',
      sets: [{ weight: 55, reps: 12, completed: false }],
      maxReps: 15,
      muscle: 'back',
    },
  ]);

  const [editMode, setEditMode] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseMaxReps, setNewExerciseMaxReps] = useState('');
  const [newExerciseMuscle, setNewExerciseMuscle] = useState('chest');
  const [workoutStarted, setWorkoutStarted] = useState(false);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Filter exercises by muscle group
  const chestExercises = exercises.filter(ex => ex.muscle === 'chest');
  const backExercises = exercises.filter(ex => ex.muscle === 'back');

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
    // Reset all sets to not completed
    setExercises(exercises.map(exercise => ({
      ...exercise,
      sets: exercise.sets.map(set => ({ ...set, completed: false }))
    })));
    
    // Exit edit mode if active
    if (editMode) setEditMode(false);
    
    // Animate and set workout started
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

  // Calculate completion percentage
  const calculateProgress = () => {
    const totalSets = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
    const completedSets = exercises.reduce(
      (acc, ex) => acc + ex.sets.filter(set => set.completed).length, 
      0
    );
    
    return totalSets > 0 ? (completedSets / totalSets) * 100 : 0;
  };
  
  const progressPercentage = calculateProgress();

  const completeWorkout = async () => {
    try {
      // Calculate total duration (for demo purposes, let's assume 1 minute per completed set)
      const completedSets = exercises.reduce(
        (acc, ex) => acc + ex.sets.filter(set => set.completed).length, 
        0
      );
      const duration = completedSets * 1; // 1 minute per set
      
      // Calculate calories burned (rough estimate: 10 calories per completed set)
      const caloriesBurned = completedSets * 10;
      
      // Get current user ID
      const userId = await getCurrentUserId();
      
      if (userId) {
        // Save workout history to backend
        await saveWorkoutHistory({
          user_id: userId,
          workout_type: 'Chest and Back',
          muscle_groups: groupsFromExercises(exercises),
          duration: duration,
          calories_burned: caloriesBurned
        });

        // Update user statistics
        await updateUserStatistics({
          user_id: userId,
          workout_duration: duration,
          calories_burned: caloriesBurned
        });
      } else {
        Alert.alert('Not Logged In', 'Log in to save your workout history.');
      }
      
      // Reset workout state
      setWorkoutStarted(false);
      
      // Navigate back
      navigation.goBack();
    } catch (error) {
      console.error('Error completing workout:', error);
      Alert.alert('Error', 'Failed to save your workout history.');
    }
  };

  // Render an exercise card
  const renderExerciseCard = (exercise) => (
    <View key={exercise.id} style={styles.exerciseCard}>
      <View style={styles.exerciseHeader}>
        <View style={styles.exerciseNameContainer}>
          <View style={[styles.muscleDot, { backgroundColor: exercise.muscle === 'chest' ? '#4A90E2' : '#50E3C2' }]} />
          <Text style={styles.exerciseName}>{exercise.name}</Text>
        </View>
        {editMode && (
          <TouchableOpacity 
            style={styles.removeExerciseButton}
            onPress={() => removeExercise(exercise.id)}
          >
            <Ionicons name="trash-outline" size={20} color="#E53935" />
          </TouchableOpacity>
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
          style={[
            styles.setRow,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
          ]}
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
            style={[
              styles.checkButton, 
              set.completed && styles.checkButtonCompleted
            ]}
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
      
      {/* Max Reps */}
      <View style={styles.maxRepsRow}>
        <Text style={styles.maxRepsText}>Max Reps: {exercise.maxReps}</Text>
      </View>
      
      {/* Add Set Button */}
      <TouchableOpacity 
        style={styles.addSetButton}
        onPress={() => addSet(exercise.id)}
      >
        <Ionicons name="add-circle-outline" size={20} color={colors.textTertiary} />
        <Text style={styles.addSetText}>Add Set</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surfaceSecondary} />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chest & Back</Text>
        <TouchableOpacity 
          style={styles.editButton}
          onPress={() => setEditMode(!editMode)}
        >
          <Text style={styles.editButtonText}>{editMode ? 'Done' : 'Edit'}</Text>
        </TouchableOpacity>
      </View>
      
      {/* Progress Bar */}
      {workoutStarted && (
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <Animated.View 
              style={[
                styles.progressFill, 
                { width: `${progressPercentage}%` }
              ]} 
            />
          </View>
          <Text style={styles.progressText}>{Math.round(progressPercentage)}% Complete</Text>
        </View>
      )}
      
      {!workoutStarted ? (
        <View style={styles.startSection}>
          <Image 
            source={require('../../assets/dumbbell.jpg')} 
            style={styles.workoutImage} 
            resizeMode="cover"
          />
          <View style={styles.workoutInfoContainer}>
            <Text style={styles.workoutInfoTitle}>Chest & Back Workout</Text>
            <Text style={styles.workoutInfoText}>
              A complete upper body workout targeting chest and back muscles.
              {'\n\n'}
              • 6 exercises
              {'\n'}
              • Estimated time: 45-60 min
              {'\n'}
              • Difficulty: Intermediate
            </Text>
            <TouchableOpacity 
              style={styles.startButton}
              onPress={startWorkout}
            >
              <Text style={styles.startButtonText}>START WORKOUT</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
          <View style={styles.workoutContainer}>
            {/* Chest Section */}
            <View style={styles.muscleSection}>
              <View style={styles.muscleTitleContainer}>
                <View style={[styles.muscleDot, { backgroundColor: '#4A90E2' }]} />
                <Text style={styles.muscleTitle}>CHEST</Text>
              </View>
              {chestExercises.map(renderExerciseCard)}
            </View>
            {/* Back Section */}
            <View style={styles.muscleSection}>
              <View style={styles.muscleTitleContainer}>
                <View style={[styles.muscleDot, { backgroundColor: '#50E3C2' }]} />
                <Text style={styles.muscleTitle}>BACK</Text>
              </View>
              {backExercises.map(renderExerciseCard)}
            </View>
            {/* Complete Workout Button */}
            <TouchableOpacity 
              style={styles.completeButton}
              onPress={completeWorkout}
            >
              <Text style={styles.completeButtonText}>COMPLETE WORKOUT</Text>
            </TouchableOpacity>
            {/* Add Exercise Button */}
            {editMode && (
              <TouchableOpacity 
                style={styles.addExerciseButton}
                onPress={() => setModalVisible(true)}
              >
                <Ionicons name="add-circle" size={24} color="#fff" />
                <Text style={styles.addExerciseText}>Add Exercise</Text>
              </TouchableOpacity>
            )}
            {/* Bottom spacing */}
            <View style={{ height: 80 }} />
          </View>
        </ScrollView>
      )}
      
      {/* Add Exercise Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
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
                  style={[
                    styles.muscleTypeButton, 
                    newExerciseMuscle === 'chest' && styles.muscleTypeButtonActive
                  ]}
                  onPress={() => setNewExerciseMuscle('chest')}
                >
                  <Text style={[
                    styles.muscleTypeButtonText,
                    newExerciseMuscle === 'chest' && styles.muscleTypeButtonTextActive
                  ]}>Chest</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[
                    styles.muscleTypeButton, 
                    newExerciseMuscle === 'back' && styles.muscleTypeButtonActive
                  ]}
                  onPress={() => setNewExerciseMuscle('back')}
                >
                  <Text style={[
                    styles.muscleTypeButtonText,
                    newExerciseMuscle === 'back' && styles.muscleTypeButtonTextActive
                  ]}>Back</Text>
                </TouchableOpacity>
              </View>
            </View>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.modalButton, styles.saveButton]}
                onPress={addNewExercise}
              >
                <Text style={styles.saveButtonText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
  },
  editButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.surfaceSecondary,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
  },
  progressContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surfaceSecondary,
  },
  progressBar: {
    height: 6,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#E53935',
    borderRadius: 3,
  },
  progressText: {
    marginTop: 8,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  scrollView: {
    flex: 1,
  },
  startSection: {
    margin: 16,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSecondary,
  },
  workoutImage: {
    width: '100%',
    height: 200,
  },
  workoutInfoContainer: {
    padding: 16,
  },
  workoutInfoTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 12,
  },
  workoutInfoText: {
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
    marginBottom: 20,
  },
  startButton: {
    backgroundColor: '#E53935',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  startButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  workoutContainer: {
    padding: 16,
  },
  muscleSection: {
    marginBottom: 24,
  },
  muscleTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  muscleDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
  },
  muscleTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
    letterSpacing: 1,
  },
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
  exerciseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  exerciseNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  removeExerciseButton: {
    padding: 4,
  },
  setsHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: 8,
  },
  setsHeaderText: {
    flex: 1,
    fontSize: 12,
    color: colors.textTertiary,
    textAlign: 'center',
    fontWeight: '600',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  setText: {
    flex: 1,
    textAlign: 'center',
    color: colors.textSecondary,
  },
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
  inputCompleted: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
    borderColor: '#4CAF50',
  },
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
  checkButtonText: {
    color: '#E53935',
    fontWeight: 'bold',
    fontSize: 12,
  },
  checkButtonCompleted: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  removeSetButton: {
    padding: 4,
    marginLeft: 4,
  },
  maxRepsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingVertical: 8,
  },
  maxRepsText: {
    fontSize: 12,
    color: colors.textTertiary,
  },
  addSetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  addSetText: {
    fontSize: 14,
    color: colors.textTertiary,
    marginLeft: 4,
  },
  completeButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  completeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  addExerciseButton: {
    flexDirection: 'row',
    backgroundColor: '#E53935',
    marginHorizontal: 16,
    marginVertical: 16,
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExerciseText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 8,
  },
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
}); 