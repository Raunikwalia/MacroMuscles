import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { getCurrentUserId } from '../api/auth';
import { saveUserProfile, getUserProfile, localDay } from '../api/profile';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDailyNutrition, saveDailyNutrition, getUserGoal } from '../api/diet';
import { getRecommendedExercises } from './diets/data/exerciseData';
import { useTheme } from '../theme/ThemeContext';
import HealthDisclaimer from '../components/HealthDisclaimer';

const Tab = createBottomTabNavigator();

// User Preferences Screen
function UserPreferencesScreen({ navigation }) {
  const { colors } = useTheme();
  const [selectedDietPreference, setSelectedDietPreference] = useState('');
  const [selectedWorkoutSplit, setSelectedWorkoutSplit] = useState('');
  const [userId, setUserId] = useState(null);
  
  useEffect(() => {
    const loadUserData = async () => {
      try {
        const id = await getCurrentUserId();
        setUserId(id);
        
        if (id) {
          const userProfile = await getUserProfile(id);
          if (userProfile.diet_preference) {
            setSelectedDietPreference(userProfile.diet_preference);
          }
          if (userProfile.workout_split) {
            setSelectedWorkoutSplit(userProfile.workout_split);
          }
        }
      } catch (error) {
        console.error('Error loading user data:', error);
      }
    };
    
    loadUserData();
  }, []);
  
  const dietPreferences = [
    { id: 'weight_loss', name: 'Weight Loss', icon: 'trending-down', color: '#E53935' },
    { id: 'muscle_gain', name: 'Muscle Gain', icon: 'barbell', color: '#44bd32' },
    { id: 'maintenance', name: 'Maintenance', icon: 'fitness', color: '#0097e6' },
    { id: 'vegan', name: 'Vegan', icon: 'leaf', color: '#16a085' },
    { id: 'vegetarian', name: 'Vegetarian', icon: 'egg-outline', color: '#f39c12' },
    { id: 'keto', name: 'Keto', icon: 'flame', color: '#8e44ad' },
  ];

  const workoutSplits = [
    { id: 'push_pull_legs', name: 'Push/Pull/Legs', icon: 'body', color: '#E53935' },
    { id: 'upper_lower', name: 'Upper/Lower', icon: 'fitness', color: '#44bd32' },
    { id: 'full_body', name: 'Full Body', icon: 'body-outline', color: '#0097e6' },
    { id: 'bro_split', name: 'Bro Split', icon: 'barbell', color: '#8e44ad' },
  ];

  const handleContinue = async () => {
    if (!selectedDietPreference || !selectedWorkoutSplit) {
      Alert.alert('Missing Information', 'Please select both diet preference and workout split.');
      return;
    }

    try {
      if (userId) {
        await saveUserProfile({
            user_id: userId,
          diet_preference: selectedDietPreference,
          workout_split: selectedWorkoutSplit,
        });
      }
      
      navigation.navigate('RecommendedDietPlan', {
        dietPreference: selectedDietPreference,
        workoutSplit: selectedWorkoutSplit,
        });
      } catch (error) {
      console.error('Error saving preferences:', error);
      Alert.alert('Error', 'Failed to save preferences.');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Personalized Recommendations</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            Tell us about your preferences to get personalized diet and workout recommendations
          </Text>
        </View>

        {/* Diet Preference Section */}
        <View style={[styles.sectionContainer, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Diet Preference</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>What's your primary diet goal?</Text>
          
          <View style={styles.optionsContainer}>
            {dietPreferences.map((pref) => (
              <TouchableOpacity
                key={pref.id}
                style={[
                  styles.optionCard,
                  { backgroundColor: colors.surface, borderColor: pref.color },
                  selectedDietPreference === pref.id && styles.selectedOptionCard,
                ]}
                onPress={() => setSelectedDietPreference(pref.id)}
                activeOpacity={0.8}
              >
                <Ionicons 
                  name={pref.icon} 
                  size={24} 
                  color={selectedDietPreference === pref.id ? '#fff' : pref.color} 
                />
                <Text style={[
                  styles.optionText,
                  { color: colors.text },
                  selectedDietPreference === pref.id && styles.selectedOptionText
                ]}>
                  {pref.name}
                </Text>
                {selectedDietPreference === pref.id && (
                  <View style={[styles.checkmark, { backgroundColor: pref.color }]}>
                    <Ionicons name="checkmark" size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Workout Split Section */}
        <View style={[styles.sectionContainer, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Workout Split</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>How do you like to organize your workouts?</Text>
          
          <View style={styles.optionsContainer}>
            {workoutSplits.map((split) => (
              <TouchableOpacity
                key={split.id}
                style={[
                  styles.optionCard,
                  { backgroundColor: colors.surface, borderColor: split.color },
                  selectedWorkoutSplit === split.id && styles.selectedOptionCard,
                ]}
                onPress={() => setSelectedWorkoutSplit(split.id)}
                activeOpacity={0.8}
              >
                <Ionicons 
                  name={split.icon} 
                  size={24} 
                  color={selectedWorkoutSplit === split.id ? '#fff' : split.color} 
                />
                <Text style={[
                  styles.optionText,
                  { color: colors.text },
                  selectedWorkoutSplit === split.id && styles.selectedOptionText
                ]}>
                  {split.name}
                </Text>
                {selectedWorkoutSplit === split.id && (
                  <View style={[styles.checkmark, { backgroundColor: split.color }]}>
                    <Ionicons name="checkmark" size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Continue Button */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            { backgroundColor: colors.primary },
            (!selectedDietPreference || !selectedWorkoutSplit) && styles.disabledButton
          ]}
          onPress={handleContinue}
          disabled={!selectedDietPreference || !selectedWorkoutSplit}
        >
          <Text style={[styles.continueButtonText, { color: colors.textInverse }]}>Get Recommendations</Text>
          <Ionicons name="arrow-forward" size={20} color={colors.textInverse} />
        </TouchableOpacity>

        {/* Bottom spacing */}
        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// Recommended Diet Plan Screen
function RecommendedDietPlanScreen({ route }) {
  const { colors } = useTheme();
  const { dietPreference, workoutSplit } = route.params || {};
  const [activeTab, setActiveTab] = useState('breakfast');
  const [cheatDayUnlocked, setCheatDayUnlocked] = useState(false);

  // Daily nutrition state
  const [userId, setUserId] = useState(null);
  const [targetCalories, setTargetCalories] = useState(1900);
  const [consumedCalories, setConsumedCalories] = useState(0);
  const [loadingDaily, setLoadingDaily] = useState(true);
  const todayIso = localDay(); // the user's local date, not UTC

  // Meal feedback, saved on the device: liked meals go to the top, hidden meals are removed
  const [mealPrefs, setMealPrefs] = useState({ liked: [], hidden: [] });
  useEffect(() => {
    AsyncStorage.getItem('mealPreferences')
      .then((v) => v && setMealPrefs({ liked: [], hidden: [], ...JSON.parse(v) }))
      .catch(() => {});
  }, []);
  const updateMealPrefs = (next) => {
    setMealPrefs(next);
    AsyncStorage.setItem('mealPreferences', JSON.stringify(next)).catch(() => {});
  };

  useEffect(() => {
    const loadDaily = async () => {
      try {
        const id = await getCurrentUserId();
        setUserId(id);
        if (id) {
          try {
            const goal = await getUserGoal(id);
            if (goal && goal.target_calories) setTargetCalories(goal.target_calories);
          } catch {}
          try {
            const daily = await getDailyNutrition(id, todayIso);
            if (daily && typeof daily.consumed_calories === 'number') {
              setConsumedCalories(daily.consumed_calories);
            }
            if (daily && daily.target_calories) setTargetCalories(daily.target_calories);
          } catch {}
        }
      } finally {
        setLoadingDaily(false);
      }
    };
    loadDaily();
  }, []);

  const addCalories = async (amount) => {
    if (!userId) return;
    const next = Math.max(0, consumedCalories + amount);
    setConsumedCalories(next);
    try {
      await saveDailyNutrition({
        user_id: userId,
        date: todayIso,
        target_calories: targetCalories,
        consumed_calories: next,
      });
    } catch (e) {
      // optimistic update; optionally roll back
    }
  };

  // Add default values to prevent undefined errors
  const defaultDietPreference = dietPreference || 'maintenance';
  const defaultWorkoutSplit = workoutSplit || 'push_pull_legs';

  // Helper function to get workout split abbreviation
  const getWorkoutSplitAbbreviation = (split) => {
    switch (split) {
      case 'push_pull_legs':
        return 'PPL';
      case 'upper_lower':
        return 'UL';
      case 'full_body':
        return 'FB';
      case 'bro_split':
        return 'BRO';
      default:
        return 'PPL';
    }
  };

  // Helper function to get workout split display name
  const getWorkoutSplitDisplayName = (split) => {
    switch (split) {
      case 'push_pull_legs':
        return 'Push Pull Legs';
      case 'upper_lower':
        return 'Upper Lower';
      case 'full_body':
        return 'Full Body';
      case 'bro_split':
        return 'Bro Split';
      default:
        return 'Push Pull Legs';
    }
  };

  // Diet recommendations based on preferences
  const getDietRecommendations = () => {
    const recommendations = {
      weight_loss: {
        breakfast: [
          { name: 'Oatmeal with berries', calories: 250, protein: 8, carbs: 45, fat: 5, image: require('../assets/oatmeal.jpg') },
          { name: 'Greek yogurt with nuts', calories: 200, protein: 15, carbs: 20, fat: 8, image: require('../assets/yogurt.jpg') },
          { name: 'Egg white omelette', calories: 180, protein: 20, carbs: 5, fat: 8, image: require('../assets/omelette.jpg') },
        ],
                  lunch: [
            { name: 'Grilled chicken salad', calories: 300, protein: 35, carbs: 15, fat: 12, image: require('../assets/chicken_salad.jpg') },
            { name: 'Tuna with vegetables', calories: 280, protein: 30, carbs: 20, fat: 10, image: require('../assets/tuna.jpg') },
            { name: 'Quinoa bowl', calories: 320, protein: 12, carbs: 55, fat: 8, image: require('../assets/quinoa.jpg') },
          ],
                  dinner: [
            { name: 'Salmon with asparagus', calories: 350, protein: 40, carbs: 10, fat: 18, image: require('../assets/salmon.jpg') },
            { name: 'Turkey with sweet potato', calories: 380, protein: 35, carbs: 45, fat: 12, image: require('../assets/turkey.jpg') },
            { name: 'Lean beef stir-fry', calories: 320, protein: 38, carbs: 25, fat: 10, image: require('../assets/beef_stirfry.jpg') },
          ],
                  snacks: [
            { name: 'Apple with almond butter', calories: 150, protein: 4, carbs: 20, fat: 8, image: require('../assets/apple_almond.jpg') },
            { name: 'Cottage cheese', calories: 120, protein: 14, carbs: 8, fat: 5, image: require('../assets/cottage_cheese.jpg') },
            { name: 'Carrot sticks with hummus', calories: 100, protein: 3, carbs: 15, fat: 4, image: require('../assets/carrots_hummus.jpg') },
          ],
                  cheat_day: [
            { name: 'Pizza slice', calories: 285, protein: 12, carbs: 35, fat: 12, image: require('../assets/pizza.jpg') },
            { name: 'Ice cream cone', calories: 200, protein: 4, carbs: 30, fat: 8, image: require('../assets/ice_cream.jpg') },
            { name: 'Chocolate chip cookie', calories: 150, protein: 2, carbs: 20, fat: 7, image: require('../assets/cookie.jpg') },
          ],
      },
      muscle_gain: {
        breakfast: [
          { name: 'Protein pancakes', calories: 450, protein: 25, carbs: 60, fat: 15, image: require('../assets/protein_pancakes.jpg') },
          { name: 'Eggs with toast', calories: 380, protein: 22, carbs: 45, fat: 18, image: require('../assets/eggs_toast.jpg') },
          { name: 'Protein smoothie bowl', calories: 420, protein: 28, carbs: 55, fat: 12, image: require('../assets/smoothie_bowl.jpg') },
        ],
                  lunch: [
            { name: 'Chicken rice bowl', calories: 550, protein: 45, carbs: 70, fat: 15, image: require('../assets/chicken_rice.jpg') },
            { name: 'Turkey sandwich', calories: 480, protein: 35, carbs: 55, fat: 18, image: require('../assets/turkey_sandwich.jpg') },
            { name: 'Beef stir-fry', calories: 520, protein: 42, carbs: 65, fat: 16, image: require('../assets/beef_stirfry.jpg') },
          ],
          dinner: [
            { name: 'Steak with potatoes', calories: 600, protein: 50, carbs: 55, fat: 25, image: require('../assets/steak_potatoes.jpg') },
            { name: 'Salmon with rice', calories: 580, protein: 45, carbs: 60, fat: 22, image: require('../assets/salmon_rice.jpg') },
            { name: 'Pork chops with pasta', calories: 620, protein: 48, carbs: 70, fat: 20, image: require('../assets/pork_pasta.jpg') },
          ],
          snacks: [
            { name: 'Protein shake', calories: 200, protein: 25, carbs: 15, fat: 5, image: require('../assets/protein_shake.jpg') },
            { name: 'Greek yogurt with granola', calories: 250, protein: 18, carbs: 30, fat: 8, image: require('../assets/yogurt_granola.jpg') },
            { name: 'Peanut butter sandwich', calories: 280, protein: 12, carbs: 35, fat: 12, image: require('../assets/pb_sandwich.jpg') },
          ],
          cheat_day: [
            { name: 'Burger with fries', calories: 800, protein: 35, carbs: 85, fat: 35, image: require('../assets/burger_fries.jpg') },
            { name: 'Milkshake', calories: 400, protein: 8, carbs: 60, fat: 15, image: require('../assets/milkshake.jpg') },
            { name: 'Chocolate cake', calories: 350, protein: 6, carbs: 45, fat: 18, image: require('../assets/chocolate_cake.jpg') },
          ],
      },
      maintenance: {
        breakfast: [
          { name: 'Avocado toast', calories: 320, protein: 12, carbs: 40, fat: 16, image: require('../assets/avocado_toast.jpg') },
          { name: 'Smoothie bowl', calories: 280, protein: 15, carbs: 45, fat: 8, image: require('../assets/smoothie_bowl.jpg') },
          { name: 'Breakfast burrito', calories: 350, protein: 18, carbs: 35, fat: 18, image: require('../assets/breakfast_burrito.jpg') },
        ],
        lunch: [
          { name: 'Mediterranean salad', calories: 380, protein: 20, carbs: 45, fat: 18, image: require('../assets/mediterranean_salad.jpg') },
          { name: 'Soup and sandwich', calories: 420, protein: 25, carbs: 50, fat: 16, image: require('../assets/soup_sandwich.jpg') },
          { name: 'Pasta primavera', calories: 450, protein: 15, carbs: 65, fat: 14, image: require('../assets/pasta_primavera.jpg') },
        ],
        dinner: [
          { name: 'Grilled fish with quinoa', calories: 480, protein: 35, carbs: 55, fat: 18, image: require('../assets/fish_quinoa.jpg') },
          { name: 'Chicken with vegetables', calories: 420, protein: 38, carbs: 40, fat: 16, image: require('../assets/chicken_vegetables.jpg') },
          { name: 'Vegetarian curry', calories: 450, protein: 18, carbs: 60, fat: 16, image: require('../assets/vegetarian_curry.jpg') },
        ],
        snacks: [
          { name: 'Mixed nuts', calories: 180, protein: 6, carbs: 8, fat: 16, image: require('../assets/mixed_nuts.jpg') },
          { name: 'Fruit and yogurt', calories: 150, protein: 8, carbs: 25, fat: 4, image: require('../assets/fruit_yogurt.jpg') },
          { name: 'Dark chocolate', calories: 120, protein: 2, carbs: 15, fat: 8, image: require('../assets/dark_chocolate.jpg') },
        ],
        cheat_day: [
          { name: 'Sushi roll', calories: 250, protein: 8, carbs: 45, fat: 6, image: require('../assets/sushi.jpg') },
          { name: 'Gelato', calories: 180, protein: 4, carbs: 25, fat: 8, image: require('../assets/gelato.jpg') },
          { name: 'Wine and cheese', calories: 200, protein: 6, carbs: 8, fat: 12, image: require('../assets/wine_cheese.jpg') },
        ],
      },
    };

    return recommendations[defaultDietPreference] || recommendations.maintenance;
  };

  const dietData = getDietRecommendations();
  const workoutData = getRecommendedExercises(defaultWorkoutSplit, defaultDietPreference);

  // Thumbs up: mark as a favourite (shown first). Tap again to undo.
  const handleThumbsUp = (meal) => {
    const liked = mealPrefs.liked.includes(meal.name)
      ? mealPrefs.liked.filter((n) => n !== meal.name)
      : [...mealPrefs.liked, meal.name];
    updateMealPrefs({ ...mealPrefs, liked });
  };

  // Thumbs down: hide this meal from your plan
  const handleThumbsDown = (meal) => {
    Alert.alert('Hide this meal?', `${meal.name} won't be shown in your plan. You can bring hidden meals back at any time.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Hide',
        onPress: () => updateMealPrefs({
          liked: mealPrefs.liked.filter((n) => n !== meal.name),
          hidden: [...mealPrefs.hidden, meal.name],
        }),
      },
    ]);
  };

  const mealsFor = (tab) => {
    const meals = (dietData[tab] || []).filter((m) => !mealPrefs.hidden.includes(m.name));
    return meals.sort((a, b) => Number(mealPrefs.liked.includes(b.name)) - Number(mealPrefs.liked.includes(a.name)));
  };
  const hiddenCountFor = (tab) => (dietData[tab] || []).filter((m) => mealPrefs.hidden.includes(m.name)).length;

  const renderMealCard = (meal, index) => (
    <View style={[styles.mealCard, { backgroundColor: colors.surface }]}>
      <Image 
        source={meal.image} 
        style={styles.mealImage}
        resizeMode="cover"
      />
      <View style={styles.mealContent}>
        <Text style={[styles.mealName, { color: colors.text }]}>{meal.name}</Text>
        <View style={styles.mealNutrition}>
          <Text style={[styles.nutritionText, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{meal.calories} cal</Text>
          <Text style={[styles.nutritionText, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{meal.protein}g protein</Text>
          <Text style={[styles.nutritionText, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{meal.carbs}g carbs</Text>
          <Text style={[styles.nutritionText, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{meal.fat}g fat</Text>
        </View>
        <View style={[styles.mealActions, { borderTopColor: colors.borderLight }]}>
          <TouchableOpacity 
            style={[styles.actionButton, { backgroundColor: colors.surfaceSecondary }]}
            onPress={() => handleThumbsUp(meal, index)}
          >
            <Ionicons name={mealPrefs.liked.includes(meal.name) ? 'thumbs-up' : 'thumbs-up-outline'} size={20} color={colors.success} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.actionButton, { backgroundColor: colors.surfaceSecondary }]}
            onPress={() => handleThumbsDown(meal, index)}
          >
            <Ionicons name="thumbs-down-outline" size={20} color={colors.error} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderExerciseCard = (exercise) => (
    <View style={[styles.exerciseCard, { backgroundColor: colors.surface }]}>
      <Text style={[styles.exerciseName, { color: colors.text }]}>{exercise.name}</Text>
      <View style={styles.exerciseDetails}>
        <Text style={[styles.exerciseDetail, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{exercise.sets} sets</Text>
        <Text style={[styles.exerciseDetail, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{exercise.reps}</Text>
        <Text style={[styles.exerciseDetail, { color: colors.textSecondary, backgroundColor: colors.surfaceSecondary }]}>{exercise.rest} rest</Text>
      </View>
      <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(exercise.difficulty) }]}>
        <Text style={[styles.difficultyText, { color: colors.textInverse }]}>{exercise.difficulty}</Text>
      </View>
    </View>
  );

  const getDifficultyColor = (difficulty) => {
    switch (difficulty) {
      case 'beginner': return '#44bd32';
      case 'intermediate': return '#f39c12';
      case 'advanced': return '#E53935';
      default: return '#666';
    }
  };

  const tabs = [
    { id: 'breakfast', name: 'Breakfast', icon: 'sunny-outline' },
    { id: 'lunch', name: 'Lunch', icon: 'restaurant-outline' },
    { id: 'dinner', name: 'Dinner', icon: 'moon-outline' },
    { id: 'snacks', name: 'Snacks', icon: 'nutrition-outline' },
    { id: 'cheat_day', name: 'Cheat Day', icon: 'happy-outline' },
    { id: 'workouts', name: 'Workouts', icon: 'barbell-outline' },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      
      {/* Header */}
      <View style={[styles.planHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.headerContent}>
          <View style={[styles.initialCircle, { backgroundColor: colors.primary }]}>
            <Text style={[styles.initialText, { color: colors.textInverse }]}>
              {getWorkoutSplitAbbreviation(defaultWorkoutSplit)}
            </Text>
          </View>
          <View style={styles.headerTextContainer}>
            <Text style={[styles.planTitle, { color: colors.text }]}>
              {getWorkoutSplitDisplayName(defaultWorkoutSplit)}
            </Text>
            <Text style={[styles.planSubtitle, { color: colors.textSecondary }]}>
              Based on your {defaultDietPreference.replace('_', ' ')} preference
            </Text>
          </View>
        </View>
      </View>

      {/* Daily Summary */}
      <View style={[styles.sectionContainer, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Today</Text>
        {loadingDaily ? (
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>Loading daily nutrition...</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{consumedCalories} / {targetCalories} cal</Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 4 }}>Remaining: {Math.max(0, targetCalories - consumedCalories)} cal</Text>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <TouchableOpacity style={[styles.quickAddButton, { backgroundColor: colors.primary }]} onPress={() => addCalories(100)}>
                <Text style={[styles.quickAddText, { color: colors.textInverse }]}>+100</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.quickAddButton, { backgroundColor: colors.primary }]} onPress={() => addCalories(200)}>
                <Text style={[styles.quickAddText, { color: colors.textInverse }]}>+200</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.quickAddButton, { backgroundColor: colors.primary }]} onPress={() => addCalories(300)}>
                <Text style={[styles.quickAddText, { color: colors.textInverse }]}>+300</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Tab Navigation */}
      <View style={[styles.tabContainer, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {tabs.map((tab) => (
            <TouchableOpacity
              key={tab.id}
              style={[
                styles.tabButton,
                { backgroundColor: activeTab === tab.id ? colors.primary : 'transparent' }
              ]}
              onPress={() => setActiveTab(tab.id)}
            >
              <Ionicons 
                name={tab.icon} 
                size={20} 
                color={activeTab === tab.id ? colors.textInverse : colors.textTertiary} 
              />
              <Text style={[
                styles.tabText,
                { color: activeTab === tab.id ? colors.textInverse : colors.textTertiary }
              ]}>
                {tab.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Content */}
      <ScrollView style={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {activeTab === 'cheat_day' && !cheatDayUnlocked ? (
          <View style={styles.lockedContainer}>
            <Ionicons name="lock-closed" size={64} color={colors.textTertiary} />
            <Text style={[styles.lockedTitle, { color: colors.text }]}>Cheat Day Locked</Text>
            <Text style={[styles.lockedSubtitle, { color: colors.textSecondary }]}>
              Follow your diet consistently for at least 5 days in a row to unlock cheat day recommendations!
            </Text>
            <View style={styles.progressContainer}>
              <Text style={[styles.progressText, { color: colors.textSecondary }]}>Progress: 0/5 days</Text>
              <View style={[styles.progressBar, { backgroundColor: colors.surfaceSecondary }]}>
                <View style={[styles.progressFill, { width: '0%', backgroundColor: colors.primary }]} />
              </View>
            </View>
          </View>
                 ) : activeTab === 'workouts' ? (
           <View style={styles.workoutsContainer}>
             {workoutData.map((day, dayIndex) => (
               <View key={dayIndex} style={styles.workoutDayContainer}>
                 <Text style={[styles.workoutDayTitle, { color: colors.text }]}>{day.day}</Text>
                 <FlatList
                   data={day.exercises}
                   keyExtractor={(item, index) => index.toString()}
                   renderItem={({ item, index }) => (
                     <View style={styles.exerciseCardContainer}>
                       {renderExerciseCard(item)}
                     </View>
                   )}
                   showsVerticalScrollIndicator={false}
                 />
               </View>
             ))}
           </View>
                 ) : (
           <View style={styles.mealsContainer}>
             <FlatList
               data={mealsFor(activeTab)}
               keyExtractor={(item) => item.name}
               scrollEnabled={false}
               renderItem={({ item, index }) => (
                 <View style={styles.mealCardContainer}>
                   {renderMealCard(item, index)}
                 </View>
               )}
               showsVerticalScrollIndicator={false}
             />
             {hiddenCountFor(activeTab) > 0 && (
               <TouchableOpacity
                 style={{ alignItems: 'center', paddingVertical: 12 }}
                 onPress={() => updateMealPrefs({
                   ...mealPrefs,
                   hidden: mealPrefs.hidden.filter((n) => !(dietData[activeTab] || []).some((m) => m.name === n)),
                 })}
               >
                 <Text style={{ color: colors.primary, fontWeight: '600' }}>
                   Show {hiddenCountFor(activeTab)} hidden meal{hiddenCountFor(activeTab) > 1 ? 's' : ''}
                 </Text>
               </TouchableOpacity>
             )}
           </View>
         )}

        <HealthDisclaimer color={colors.textTertiary} style={{ paddingHorizontal: 20 }} />

        {/* Bottom spacing */}
        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// Popular Diet Plans Screen
function PopularDietPlansScreen({ navigation }) {
  const { colors } = useTheme();
  const dietSections = [
    {
      title: 'Weight Loss',
      diets: [
        {
          name: 'Keto Diet',
          description: 'High-fat, moderate-protein, and very-low-carb diet.',
          features: ['Weight Loss', 'Healthy'],
          icon: 'flame',
          color: '#E53935',
        },
        {
          name: 'Atkins Diet',
          description: 'Low-carb diet with a focus on protein and fat.',
          features: ['Protein and fat', 'Low-carb'],
          icon: 'barbell-outline',
          color: '#8e44ad',
        },
        {
          name: 'Intermittent Fasting',
          description: 'Eat in an 8-hour window, fast for 16.',
          features: ['16:8 fasting', 'Flexible meals'],
          icon: 'time-outline',
          color: '#0097e6',
        },
      ],
    },
    {
      title: 'Muscle Gain',
      diets: [
        {
          name: 'High Protein Diet',
          description: 'Boost muscle with extra protein and calories.',
          features: ['2000-2500 kcal', 'High protein'],
          icon: 'barbell-outline',
          color: '#44bd32',
        },
      ],
    },
    {
      title: 'Lifestyle',
      diets: [
        {
          name: 'Mediterranean Diet',
          description: 'Based on traditional foods of Mediterranean countries.',
          features: ['Heart-healthy', 'Anti-inflammatory'],
          icon: 'leaf-outline',
          color: '#27ae60',
        },
        {
          name: 'Vegan Diet',
          description: 'Plant-based: no animal products.',
          features: ['Plant-based', 'Environmentally friendly'],
          icon: 'leaf',
          color: '#16a085',
        },
        {
          name: 'Vegetarian Diet',
          description: 'No meat or fish, but may include dairy and eggs.',
          features: ['Plant-focused', 'Includes dairy and eggs'],
          icon: 'egg-outline',
          color: '#f39c12',
        },
      ],
    },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Diet List Section */}
        <View style={[styles.sectionContainer, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Popular Diet Plans</Text>
          {dietSections.map((section, idx) => (
            <View key={idx} style={{ marginBottom: 18 }}>
              <Text style={{ fontWeight: 'bold', fontSize: 16, marginBottom: 8, color: colors.primary }}>{section.title}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {section.diets.map((diet, dIdx) => (
                  <TouchableOpacity
                    key={dIdx}
                    style={[styles.dietCard, { backgroundColor: colors.surface, borderColor: diet.color }]}
                    onPress={() => {
                      switch (diet.name) {
                        case 'Keto Diet':
                          navigation.navigate('KetoDiet');
                          break;
                        case 'Atkins Diet':
                          navigation.navigate('AtkinsDiet');
                          break;
                        case 'Intermittent Fasting':
                          navigation.navigate('IntermittentFastingDiet');
                          break;
                        case 'High Protein Diet':
                          navigation.navigate('HighProteinDiet');
                          break;
                        case 'Mediterranean Diet':
                          navigation.navigate('MediterraneanDiet');
                          break;
                        case 'Vegan Diet':
                          navigation.navigate('VeganDiet');
                          break;
                        case 'Vegetarian Diet':
                          navigation.navigate('VegetarianDiet');
                          break;
                        default:
                          break;
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons name={diet.icon} size={28} color={diet.color} style={{ marginBottom: 6 }} />
                    <Text style={[styles.dietName, { color: colors.text }]}>{diet.name}</Text>
                    <Text style={[styles.dietDesc, { color: colors.textSecondary }]}>{diet.description}</Text>
                    {diet.features.map((f, i) => (
                      <View key={i} style={styles.dietFeatureRow}>
                        <Ionicons name="checkmark-circle" size={14} color={diet.color} />
                        <Text style={[styles.dietFeatureText, { color: colors.text }]}> {f}</Text>
                      </View>
                    ))}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ))}
        </View>
        
        {/* Bottom spacing */}
        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// Main DietPage Component with Tab Navigator
export default function DietPage({ navigation }) {
  const { colors } = useTheme();
  
  return (
    <Tab.Navigator
      screenOptions={({ route, navigation: nav }) => ({
        headerTitle: route.name === 'PopularDietPlans' ? 'Diet Plans' : route.name === 'RecommendedDietPlan' ? 'Your Plan' : route.name,
        headerRight: () => (
          <TouchableOpacity style={{ paddingHorizontal: 12 }} onPress={() => navigation.navigate('SettingsPage')}>
            <Ionicons name="settings-outline" size={22} color={colors.text} />
          </TouchableOpacity>
        ),
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'PopularDietPlans') {
            iconName = focused ? 'list' : 'list-outline';
          } else if (route.name === 'RecommendedDietPlan') {
            iconName = focused ? 'restaurant' : 'restaurant-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          elevation: 10,
          shadowColor: colors.shadow,
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
          height: 60,
          paddingBottom: 5,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen name="PopularDietPlans" component={PopularDietPlansScreen} options={{ tabBarLabel: 'Diet Plans' }} />
      <Tab.Screen name="RecommendedDietPlan" component={RecommendedDietPlanScreen} options={{ tabBarLabel: 'My Plan' }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    padding: 20,
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#666',
    lineHeight: 22,
  },
  sectionContainer: {
    backgroundColor: '#fff',
    margin: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  quickAddButton: {
    backgroundColor: '#E53935',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 8,
  },
  quickAddText: {
    color: '#fff',
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  optionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  optionCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    alignItems: 'center',
    position: 'relative',
  },
  selectedOptionCard: {
    backgroundColor: '#E53935',
    borderColor: '#E53935',
  },
  optionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
    marginTop: 8,
    textAlign: 'center',
  },
  selectedOptionText: {
    color: '#fff',
  },
  checkmark: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueButton: {
    backgroundColor: '#E53935',
    margin: 16,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#E53935',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  disabledButton: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
    elevation: 0,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 8,
  },
  planHeader: {
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  initialCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  initialText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerTextContainer: {
    flex: 1,
  },
  planTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  planSubtitle: {
    fontSize: 16,
    color: '#666',
  },
  tabContainer: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 4,
    borderRadius: 20,
  },
  activeTabButton: {
    backgroundColor: '#E53935',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginLeft: 6,
  },
  activeTabText: {
    color: '#fff',
  },
  contentContainer: {
    flex: 1,
  },
  lockedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  lockedTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginTop: 20,
    marginBottom: 12,
  },
  lockedSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 30,
  },
  progressContainer: {
    width: '100%',
    alignItems: 'center',
  },
  progressText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 10,
  },
  progressBar: {
    width: '100%',
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#E53935',
    borderRadius: 4,
  },
  mealsContainer: {
    padding: 16,
  },
  mealCardContainer: {
    width: '100%',
    marginBottom: 16,
  },
  mealCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
    overflow: 'hidden',
  },
  mealImage: {
    width: '100%',
    height: 200,
  },
  mealContent: {
    padding: 16,
  },
  mealName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  mealNutrition: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  mealActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  actionButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    minWidth: 60,
    alignItems: 'center',
  },
  nutritionText: {
    fontSize: 12,
    color: '#666',
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 4,
    width: '48%',
    textAlign: 'center',
  },
  workoutsContainer: {
    padding: 16,
  },
  workoutDayContainer: {
    marginBottom: 24,
  },
  workoutDayTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  exerciseCardContainer: {
    width: '100%',
    marginBottom: 16,
  },
  exerciseCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  exerciseDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  exerciseDetail: {
    fontSize: 12,
    color: '#666',
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    textAlign: 'center',
    flex: 1,
    marginHorizontal: 2,
  },
  difficultyBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  difficultyText: {
    fontSize: 10,
    color: '#fff',
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  dietCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 2,
    marginRight: 16,
    padding: 18,
    width: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  dietName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  dietDesc: {
    fontSize: 13,
    color: '#666',
    marginBottom: 8,
  },
  dietFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  dietFeatureText: {
    fontSize: 12,
    color: '#444',
  },
});