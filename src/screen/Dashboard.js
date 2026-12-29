import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ImageBackground,
  FlatList,
  StatusBar,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dashboardStyles } from '../style/dashboardStyles';
import { Ionicons } from '@expo/vector-icons';
import { getUserProfile, getUserStatistics, updateUserStatistics, localDay } from '../api/profile';
import { getWorkoutHistory, saveWorkoutHistory, deleteWorkout, getMuscleRecovery } from '../api/workouts';
import { getCurrentUserId } from '../api/auth';
import { Calendar } from 'react-native-calendars';
import { useFocusEffect } from '@react-navigation/native';
import { getAllChallengeProgress } from '../api/challenges';
import { getUserLevel } from '../api/profileEnhancements';
import { useTheme } from '../theme/ThemeContext';
import MuscleMap from '../components/MuscleMap';
import { MUSCLE_LABELS } from '../components/muscleMapPaths';
import { computeRecovery, MUSCLE_GROUPS } from '../utils/muscleRecovery';

export default function Dashboard({ navigation }) {
  const { colors } = useTheme();
  const [userName, setUserName] = useState('User');
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userStats, setUserStats] = useState({
    total_workouts: 0,
    total_calories_burned: 0,
    current_streak: 0
  });
  const [recentWorkouts, setRecentWorkouts] = useState([]);
  const [markedDates, setMarkedDates] = useState({});
  const [userLevel, setUserLevel] = useState({ level: 1, experience_points: 0 });
  const [recovery, setRecovery] = useState({});
  const [recoveryDays, setRecoveryDays] = useState(3);
  const [logVisible, setLogVisible] = useState(false);
  const [logSelection, setLogSelection] = useState([]);
  const [logSaving, setLogSaving] = useState(false);
  
  const markCalendar = (dates) => {
    const marks = {};
    dates.forEach((date) => {
      marks[date] = {
        marked: true,
        dotColor: '#44bd32',
        customStyles: {
          container: { backgroundColor: '#44bd32', borderRadius: 16 },
          text: { color: 'white', fontWeight: 'bold' }
        }
      };
    });
    return marks;
  };

  // Each request is independent, so one failure (e.g. no profile yet) doesn't blank the screen.
  const loadDashboard = React.useCallback(async () => {
    const id = await getCurrentUserId();
    setUserId(id);
    if (!id) return;
    const [profile, stats, level, workouts, challenges, sessions] = await Promise.allSettled([
      getUserProfile(id),
      getUserStatistics(id),
      getUserLevel(id),
      getWorkoutHistory(id),
      getAllChallengeProgress(id),
      getMuscleRecovery(),
    ]);
    if (profile.status === 'fulfilled') {
      if (profile.value.display_name) setUserName(profile.value.display_name);
      setRecoveryDays(profile.value.recovery_days || 3);
    }
    if (stats.status === 'fulfilled') setUserStats(stats.value);
    if (level.status === 'fulfilled') setUserLevel(level.value);
    if (workouts.status === 'fulfilled') setRecentWorkouts(workouts.value.slice(0, 5));
    if (workouts.status === 'fulfilled' || challenges.status === 'fulfilled') {
      const all = [
        ...(workouts.status === 'fulfilled' ? workouts.value : []),
        ...(challenges.status === 'fulfilled' ? challenges.value : []),
      ];
      const days = new Set(all.filter((r) => r.completed_at).map((r) => localDay(new Date(r.completed_at))));
      setMarkedDates(markCalendar(days));
    }
    if (sessions.status === 'fulfilled') setRecovery(computeRecovery(sessions.value));
    if (sessions.status === 'rejected') console.warn('Could not load muscle recovery:', sessions.reason?.message);
  }, []);

  // Reload whenever Home comes into focus (e.g. after finishing a workout)
  useFocusEffect(
    React.useCallback(() => {
      setLoading(true);
      loadDashboard()
        .catch((error) => console.error('Error loading dashboard data:', error))
        .finally(() => setLoading(false));
    }, [loadDashboard])
  );
  
  const popularWorkouts = [
    {
      id: '1',
      title: 'Chest and Back',
      calories: 500,
      duration: 50,
      image: require('../assets/dumbbell.jpg'),
    },
    {
      id: '2',
      title: 'Arms',
      calories: 600,
      duration: 40,
      image: require('../assets/kettle.jpg'),
    },
    {
      id: '3',
      title: 'Legs',
      calories: 900,
      duration: 60,
      image: require('../assets/shirtless.jpg'),
    },
    {
      id: '4',
      title: 'Shoulders',
      calories: 700,
      duration: 45,
      image: require('../assets/dumbbell.jpg'),
    },
  ];

  const popularChallenges = [
    {
      id: '1',
      title: 'Plank Challenge',
      icon: 'flame',
      color: '#e91e63',
    },
    {
      id: '2',
      title: 'Sprint Challenge',
      icon: 'walk-outline', // changed from 'run' to a valid Ionicons name
      color: '#1e272e',
    },
    {
      id: '3',
      title: 'Swimming Challenge',
      icon: 'water',
      color: '#0097e6',
    },
    {
      id: '4',
      title: 'Cycle Challenge',
      icon: 'bicycle',
      color: '#44bd32',
    },
  ];

  const handleWorkoutPress = async (item) => {
    switch (item.title) {
      case 'Chest and Back':
        return navigation.navigate('ChestBackWorkout');
      case 'Arms':
        return navigation.navigate('ArmsWorkout');
      case 'Legs':
        return navigation.navigate('LegsWorkout');
      case 'Shoulders':
        return navigation.navigate('ShouldersWorkout');
    }
  
    // 2. Fallback to quick-start / generic flow
    try {
      const id = await getCurrentUserId();
      if (!id) {
        return navigation.navigate('Workout', { screen: 'WorkoutMain' });
      }
      const profile = await getUserProfile(id);
      if (!profile?.workout_split) {
        return navigation.navigate('Workout', { screen: 'WorkoutMain' });
      }
      navigation.navigate('Workout', {
        screen: 'MonthlyWorkoutPlan',
        params: {
          workoutSplit: profile.workout_split,
          includeCardio: profile.include_cardio || false,
          cardioType: profile.cardio_type || 'mid',
          quickStart: true,
        },
      });
    } catch (e) {
      navigation.navigate('Workout', { screen: 'WorkoutMain' });
    }
  };

  const renderWorkoutItem = ({ item }) => (
    <TouchableOpacity 
      style={dashboardStyles.workoutCard}
      onPress={() => handleWorkoutPress(item)}
    >
      <ImageBackground 
        source={item.image} 
        style={dashboardStyles.workoutImage}
        imageStyle={{ borderRadius: 12 }}
      >
        <View style={dashboardStyles.workoutOverlay}>
          <Text style={dashboardStyles.workoutTitle}>{item.title}</Text>
          
          <View style={dashboardStyles.workoutStats}>
            <View style={dashboardStyles.statItem}>
              <Ionicons name="flame-outline" size={16} color="white" />
              <Text style={dashboardStyles.statText}>{item.calories} Kcal</Text>
            </View>
            
            <View style={dashboardStyles.statItem}>
              <Ionicons name="time-outline" size={16} color="white" />
              <Text style={dashboardStyles.statText}>{item.duration} Min</Text>
            </View>
          </View>
          
          <View style={dashboardStyles.playButton}>
            <Ionicons name="play" size={20} color="white" />
          </View>
        </View>
      </ImageBackground>
    </TouchableOpacity>
  );

  const renderChallengeItem = ({ item }) => (
    <TouchableOpacity 
      style={[dashboardStyles.challengeCard, { backgroundColor: item.color }]}
      onPress={() => {
      if (item.title === 'Plank Challenge') {
          navigation.navigate('PlankChallenge');
        } else if (item.title === 'Cycle Challenge') {
          navigation.navigate('CyclingChallenge');
        } else if (item.title === 'Sprint Challenge') {
          navigation.navigate('SprintChallenge');
        } else if (item.title === 'Swimming Challenge') {
          navigation.navigate('SwimChallenge');
        }
      }}
    >
      <Ionicons name={item.icon} size={32} color="white" />
      <Text style={dashboardStyles.challengeTitle}>{item.title}</Text>
    </TouchableOpacity>
  );

  const renderRecentWorkout = ({ item }) => (
    <TouchableOpacity
      style={[dashboardStyles.recentWorkoutItem, { backgroundColor: colors.surfaceSecondary }]}
      onLongPress={() => confirmDeleteWorkout(item)}
      delayLongPress={400}
      activeOpacity={0.7}
      accessibilityHint="Long press to delete this workout"
    >
      <View style={dashboardStyles.recentWorkoutInfo}>
        <Text style={[dashboardStyles.recentWorkoutTitle, { color: colors.text }]}>{item.workout_type}</Text>
        <Text style={[dashboardStyles.recentWorkoutDate, { color: colors.textSecondary }]}>
          {new Date(item.completed_at).toLocaleDateString()}
        </Text>
      </View>
      <View style={dashboardStyles.recentWorkoutStats}>
        {item.workout_type === 'Logged Session' && !item.duration ? (
          <Text style={[dashboardStyles.recentWorkoutDuration, { color: colors.textSecondary }]}>Logged</Text>
        ) : (
          <>
            <Text style={[dashboardStyles.recentWorkoutCalories, { color: colors.text }]}>{item.calories_burned} cal</Text>
            <Text style={[dashboardStyles.recentWorkoutDuration, { color: colors.textSecondary }]}>{item.duration} min</Text>
          </>
        )}
      </View>
    </TouchableOpacity>
  );

  const currentDate = new Date();
  const currentMonth = currentDate.toLocaleString('default', { month: 'long' });
  const currentYear = currentDate.getFullYear();
  const totalXP = typeof userLevel.experience_points === 'number' ? userLevel.experience_points : 0;
  const xpWithinLevel = totalXP % 1000;

  const toggleLogMuscle = (group) => {
    setLogSelection(cur => (cur.includes(group) ? cur.filter(g => g !== group) : [...cur, group]));
  };

  const saveLoggedMuscles = async () => {
    if (!userId || logSelection.length === 0) return;
    setLogSaving(true);
    try {
      await saveWorkoutHistory({
        workout_type: 'Logged Session',
        duration: 0,
        calories_burned: 0,
        muscle_groups: logSelection,
      });
      await updateUserStatistics({ workout_duration: 0, calories_burned: 0 });
      setLogVisible(false);
      await loadDashboard();
      setLogSelection([]);
    } catch (error) {
      Alert.alert('Error', error.message || 'Could not log your muscles. Please try again.');
    } finally {
      setLogSaving(false);
    }
  };

  const confirmDeleteWorkout = (item) => {
    if (!item._id) return;
    Alert.alert(
      'Delete workout?',
      `Remove "${item.workout_type}" from ${new Date(item.completed_at).toLocaleDateString()}? This also updates your totals and muscle map.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteWorkout(item._id);
              await loadDashboard();
            } catch (error) {
              Alert.alert('Error', error.message || 'Could not delete this workout.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[dashboardStyles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
      >
        {/* Header Section */}
        <View style={[dashboardStyles.header, { backgroundColor: colors.background }]}>
          <View>
            <Text style={[dashboardStyles.welcomeText, { color: colors.textSecondary }]}>Hello, welcome back</Text>
            <Text style={[dashboardStyles.userName, { color: colors.text }]}>{userName}</Text>
            <View style={dashboardStyles.levelRow}>
              <View style={[dashboardStyles.levelChip, { backgroundColor: colors.surface }]}>
                <Ionicons name="star" size={14} color={colors.primary} />
                <Text style={[dashboardStyles.levelChipText, { color: colors.text }]}>Level {userLevel.level}</Text>
              </View>
              <Text style={[dashboardStyles.levelXpText, { color: colors.textSecondary }]}>
                {xpWithinLevel} / 1000 XP
              </Text>
            </View>
          </View>
        </View>

        {/* User Stats Section */}
        <View style={[dashboardStyles.sectionContainer, { paddingHorizontal: 20 }]}>
          <Text style={[dashboardStyles.sectionTitle, { color: colors.text }]}>Your Progress</Text>
          <View style={dashboardStyles.statsContainer}>
            <View style={[dashboardStyles.statCard, { backgroundColor: colors.surface }]}>
              <Ionicons name="fitness-outline" size={24} color={colors.text} />
              <Text style={[dashboardStyles.statNumber, { color: colors.text }]}>{userStats.total_workouts}</Text>
              <Text style={[dashboardStyles.statLabel, { color: colors.textSecondary }]}>Workouts</Text>
            </View>
            
            <View style={[dashboardStyles.statCard, { backgroundColor: colors.surface }]}>
              <Ionicons name="flame-outline" size={24} color={colors.text} />
              <Text style={[dashboardStyles.statNumber, { color: colors.text }]}>{userStats.total_calories_burned}</Text>
              <Text style={[dashboardStyles.statLabel, { color: colors.textSecondary }]}>Calories</Text>
            </View>
            
            <View style={[dashboardStyles.statCard, { backgroundColor: colors.surface }]}>
              <Ionicons name="trending-up-outline" size={24} color={colors.text} />
              <Text style={[dashboardStyles.statNumber, { color: colors.text }]}>{userStats.current_streak}</Text>
              <Text style={[dashboardStyles.statLabel, { color: colors.textSecondary }]}>Streak</Text>
            </View>
          </View>
        </View>

        {/* Muscle Recovery Section */}
        <View style={[dashboardStyles.sectionContainer, { paddingHorizontal: 20 }]}>
          <View style={localStyles.recoveryHeader}>
            <Text style={[dashboardStyles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>Muscle Recovery</Text>
            <TouchableOpacity
              style={[localStyles.logButton, { borderColor: colors.primary }]}
              onPress={() => setLogVisible(true)}
            >
              <Ionicons name="add" size={16} color={colors.primary} />
              <Text style={[localStyles.logButtonText, { color: colors.primary }]}>Log muscles</Text>
            </TouchableOpacity>
          </View>
          <View style={[localStyles.recoveryCard, { backgroundColor: colors.surface }]}>
            <MuscleMap recovery={recovery} recoveryDays={recoveryDays} />
          </View>
        </View>

        {/* Search Bar */}
        <View style={[dashboardStyles.searchContainer, { backgroundColor: colors.surface }]}>
          <Ionicons name="search-outline" size={20} color={colors.textSecondary} style={dashboardStyles.searchIcon} />
          <TextInput
            style={[dashboardStyles.searchInput, { color: colors.text }]}
            placeholder="Search"
            placeholderTextColor={colors.textTertiary}
          />
        </View>

        {/* Popular Workouts Section */}
        <View style={[dashboardStyles.sectionContainer, { paddingHorizontal: 20 }]}>
          <Text style={[dashboardStyles.sectionTitle, { color: colors.text }]}>Quick Start</Text>
          <FlatList
            data={popularWorkouts}
            renderItem={renderWorkoutItem}
            keyExtractor={item => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={dashboardStyles.workoutList}
            nestedScrollEnabled={true}
          />
        </View>

        {/* Popular Challenges Section */}
        <View style={[dashboardStyles.sectionContainer, { paddingHorizontal: 20 }]}>
          <Text style={[dashboardStyles.sectionTitle, { color: colors.text }]}>Popular Challenges</Text>
          <FlatList
            data={popularChallenges}
            renderItem={renderChallengeItem}
            keyExtractor={item => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={dashboardStyles.challengeList}
            nestedScrollEnabled={true}
          />
        </View>

        {/* Recent Workouts Section */}
        {recentWorkouts.length > 0 && (
          <View style={[dashboardStyles.sectionContainer, { backgroundColor: colors.surface }]}>
            <Text style={[dashboardStyles.sectionTitle, { color: colors.text, marginBottom: 4 }]}>Recent Workouts</Text>
            <Text style={{ color: colors.textTertiary, fontSize: 12, marginBottom: 10 }}>Long-press a workout to delete it</Text>
            <FlatList
              data={recentWorkouts}
              renderItem={renderRecentWorkout}
              keyExtractor={(item, index) => item._id || index.toString()}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled={true}
              scrollEnabled={false}
            />
          </View>
        )}

        {/* Consistency Report Section */}
        <View style={[dashboardStyles.sectionContainer, { backgroundColor: colors.surface }]}>
          <Text style={[dashboardStyles.sectionTitle, { color: colors.text }]}>Consistency Report</Text>
          <View style={[dashboardStyles.calendarContainer, { backgroundColor: colors.surface }]}>
            <Calendar
              enableSwipeMonths
              markingType={'custom'}
              markedDates={markedDates}
              theme={colors.calendar}
              style={{ borderRadius: 12 }}
            />
          </View>
        </View>
        
        {/* Bottom spacing */}
        <View style={{ height: 80 }} />
      </ScrollView>

      <Modal visible={logVisible} transparent animationType="slide" onRequestClose={() => setLogVisible(false)}>
        <View style={[localStyles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[localStyles.modalSheet, { backgroundColor: colors.surface }]}>
            <Text style={[localStyles.modalTitle, { color: colors.text }]}>What did you train today?</Text>
            <Text style={[localStyles.modalSubtitle, { color: colors.textSecondary }]}>
              For workouts you did outside the app. These muscles will show as sore on your map.
            </Text>
            <View style={localStyles.chipWrap}>
              {MUSCLE_GROUPS.map(group => {
                const on = logSelection.includes(group);
                return (
                  <TouchableOpacity
                    key={group}
                    onPress={() => toggleLogMuscle(group)}
                    style={[
                      localStyles.chip,
                      { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent' },
                    ]}
                  >
                    <Text style={{ color: on ? '#fff' : colors.text, fontWeight: '600' }}>{MUSCLE_LABELS[group]}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={localStyles.modalButtons}>
              <TouchableOpacity
                style={[localStyles.modalButton, { backgroundColor: colors.buttonSecondary }]}
                onPress={() => { setLogVisible(false); setLogSelection([]); }}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[localStyles.modalButton, { backgroundColor: colors.primary, opacity: logSelection.length ? 1 : 0.5 }]}
                disabled={!logSelection.length || logSaving}
                onPress={saveLoggedMuscles}
              >
                {logSaving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '600' }}>Save</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const localStyles = {
  recoveryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  logButton: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  logButtonText: { fontSize: 13, fontWeight: '600', marginLeft: 2 },
  recoveryCard: { borderRadius: 16, paddingVertical: 16, paddingHorizontal: 8 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36 },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  modalSubtitle: { fontSize: 13, marginTop: 6, marginBottom: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7, margin: 4 },
  modalButtons: { flexDirection: 'row', marginTop: 18 },
  modalButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, marginHorizontal: 5 },
};
