import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, StatusBar, TouchableOpacity, ScrollView, Alert, Image, Modal,
  TextInput, KeyboardAvoidingView, Platform, Pressable, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentUserId } from '../api/auth';
import { getUserProfile, saveUserProfile, localDay } from '../api/profile';
import {
  getUserGoal, saveUserGoal, saveDailyNutrition, getFoodLog, getFoodSummary, getRecentFoods,
  addFoodEntry, deleteFoodEntry,
} from '../api/diet';
import { getRecommendedExercises } from './diets/data/exerciseData';
import { getMealPlan } from './diets/data/mealPlans';
import { useTheme } from '../theme/ThemeContext';
import HealthDisclaimer from '../components/HealthDisclaimer';
import CalorieGauge from '../components/diet/CalorieGauge';
import WeekStrip from '../components/diet/WeekStrip';
import MacroCard from '../components/diet/MacroCard';
import LogFoodSheet from '../components/diet/LogFoodSheet';
import {
  MEALS, MACRO_COLORS, STATUS_COLORS, GOAL_MODES, DIET_STYLES, modeById, modeFromGoalType,
  modeFromPreference, styleFromPreference, preferenceFor, mealPlanKey, suggestedCalories,
  macroTargets, macroShares, calorieStatus, onTargetStreak, shiftDay, dayLabel, shortDate, formatNumber,
} from '../utils/nutrition';

const Tab = createBottomTabNavigator();
const CHEAT_DAY_STREAK = 5;

// ---------------------------------------------------------------------------
// Shared state for both tabs (goal, targets, the selected day's log)
// ---------------------------------------------------------------------------

const DietContext = createContext(null);
const useDiet = () => useContext(DietContext);

function DietProvider({ children }) {
  const today = localDay();
  const [userId, setUserId] = useState(null);
  const [weightKg, setWeightKg] = useState(null);
  const [mode, setModeState] = useState('maintain');
  const [style, setStyleState] = useState('standard');
  const [goalTarget, setGoalTarget] = useState(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [weekEnd, setWeekEnd] = useState(today);
  const [log, setLog] = useState({ entries: [], totals: { calories: 0, protein: 0, carbs: 0, fat: 0 }, target_calories: null });
  const [week, setWeek] = useState([]);
  const [streak, setStreak] = useState(0);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Profile + goal: work out cut/maintain/bulk, diet style and the calorie target
  const loadSettings = useCallback(async () => {
    const id = await getCurrentUserId();
    setUserId(id);
    if (!id) return null;
    let profile = {};
    try { profile = await getUserProfile(id); } catch {}
    const weight = Number(profile.weight) || null;
    setWeightKg(weight);
    const nextStyle = styleFromPreference(profile.diet_preference);
    setStyleState(nextStyle);

    let goal = null;
    try { goal = await getUserGoal(id); } catch {}
    let nextMode = goal?._id ? modeFromGoalType(goal.goal_type) : modeFromPreference(profile.diet_preference);
    let target = goal?._id ? goal.target_calories : null;
    if (!target) {
      // First visit: save a starting target from body weight so every screen agrees
      target = suggestedCalories(weight, nextMode);
      try { await saveUserGoal({ goal_type: modeById(nextMode).goalType, target_calories: target }); } catch {}
    }
    setModeState(nextMode);
    setGoalTarget(target);
    return id;
  }, []);

  const loadDay = useCallback(async (id, date) => {
    if (!id) return;
    try { setLog(await getFoodLog(id, date)); } catch {}
  }, []);

  const loadWeek = useCallback(async (id, end) => {
    if (!id) return;
    try {
      const [{ days }, history] = await Promise.all([
        getFoodSummary(id, end, 7),
        getFoodSummary(id, today, 14),
      ]);
      setWeek(days);
      setStreak(onTargetStreak(history.days, today));
    } catch {}
  }, [today]);

  // Latest selected day/week without changing reload's identity (screens reload on focus)
  const current = useRef({ selectedDate, weekEnd });
  current.current = { selectedDate, weekEnd };

  const reload = useCallback(async ({ silent } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const id = await loadSettings();
      await Promise.all([
        loadDay(id, current.current.selectedDate),
        loadWeek(id, current.current.weekEnd),
        getRecentFoods().then(setRecent).catch(() => {}),
      ]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadSettings, loadDay, loadWeek]);

  useEffect(() => { loadDay(userId, selectedDate); }, [userId, selectedDate, loadDay]);
  useEffect(() => { loadWeek(userId, weekEnd); }, [userId, weekEnd, loadWeek]);

  const selectDate = (date) => {
    if (date > today) return;
    setSelectedDate(date);
  };

  const shiftWeek = (delta) => {
    const next = shiftDay(weekEnd, delta * 7);
    const end = next > today ? today : next;
    setWeekEnd(end);
    setSelectedDate(end);
  };

  const addFood = async (entry, date = selectedDate) => {
    await addFoodEntry({ ...entry, date });
    await Promise.all([
      loadDay(userId, selectedDate),
      loadWeek(userId, weekEnd),
      getRecentFoods().then(setRecent).catch(() => {}),
    ]);
  };

  const removeFood = async (id) => {
    await deleteFoodEntry(id);
    await Promise.all([loadDay(userId, selectedDate), loadWeek(userId, weekEnd)]);
  };

  // Save a new calorie target (and goal type), and apply it to today
  const saveTarget = async (target, nextMode = mode) => {
    const value = Math.round(target);
    setGoalTarget(value);
    await saveUserGoal({ goal_type: modeById(nextMode).goalType, target_calories: value });
    const todayLog = selectedDate === today ? log : await getFoodLog(userId, today).catch(() => null);
    await saveDailyNutrition({ date: today, target_calories: value, consumed_calories: todayLog?.totals?.calories || 0 }).catch(() => {});
    await Promise.all([loadDay(userId, selectedDate), loadWeek(userId, weekEnd)]);
  };

  // Switching cut/maintain/bulk moves the target to the new suggestion
  const setMode = async (nextMode) => {
    setModeState(nextMode);
    try {
      await saveUserProfile({ diet_preference: preferenceFor(style, nextMode) });
      await saveTarget(suggestedCalories(weightKg, nextMode), nextMode);
    } catch {
      Alert.alert('Could not save', 'Check your connection and try again.');
    }
  };

  const setStyle = async (nextStyle) => {
    setStyleState(nextStyle);
    try { await saveUserProfile({ diet_preference: preferenceFor(nextStyle, mode) }); } catch {
      Alert.alert('Could not save', 'Check your connection and try again.');
    }
  };

  const dayTarget = log.target_calories || goalTarget || 2000;
  const targetFor = (calories) => macroTargets(calories, { weightKg, mode, style });

  const value = {
    today, userId, weightKg, mode, style, goalTarget, selectedDate, weekEnd, log, week, streak, recent,
    loading, refreshing, dayTarget, targetFor, mealPlan: getMealPlan(mealPlanKey(style, mode)),
    reload, selectDate, shiftWeek, addFood, removeFood, saveTarget, setMode, setStyle,
  };
  return <DietContext.Provider value={value}>{children}</DietContext.Provider>;
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function Card({ children, style }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {children}
    </View>
  );
}

function SectionTitle({ title, action, onAction }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: colors.primary }]}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function ScreenHeader({ title, subtitle, onSettings }) {
  const { colors } = useTheme();
  return (
    <View style={styles.screenHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.screenTitle, { color: colors.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.screenSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
      </View>
      <TouchableOpacity
        onPress={onSettings}
        style={[styles.iconButton, { backgroundColor: colors.surfaceSecondary }]}
        accessibilityLabel="Settings"
      >
        <Ionicons name="settings-outline" size={20} color={colors.text} />
      </TouchableOpacity>
    </View>
  );
}

function encouragement(status, hasEntries) {
  if (!hasEntries) return 'Log your first meal to see how your day is going.';
  if (status === 'good') return 'Great work, you are right on target.';
  if (status === 'over') return 'A little over today. Tomorrow is a fresh start.';
  return 'Good start, keep going.';
}

// ---------------------------------------------------------------------------
// Today: calorie gauge, week, macros and the food log
// ---------------------------------------------------------------------------

const POPULAR_DIETS = [
  { name: 'Keto', route: 'KetoDiet', description: 'Very low carb, high fat', icon: 'flame', color: '#E53935', tag: 'Weight loss' },
  { name: 'Intermittent Fasting', route: 'IntermittentFastingDiet', description: 'Eat in an 8-hour window', icon: 'time-outline', color: '#0097e6', tag: 'Weight loss' },
  { name: 'Atkins', route: 'AtkinsDiet', description: 'Low carb, protein first', icon: 'barbell-outline', color: '#8e44ad', tag: 'Weight loss' },
  { name: 'High Protein', route: 'HighProteinDiet', description: 'More protein for muscle', icon: 'barbell', color: '#44bd32', tag: 'Muscle gain' },
  { name: 'Mediterranean', route: 'MediterraneanDiet', description: 'Heart-healthy whole foods', icon: 'leaf-outline', color: '#27ae60', tag: 'Lifestyle' },
  { name: 'Vegan', route: 'VeganDiet', description: 'Fully plant-based', icon: 'leaf', color: '#16a085', tag: 'Lifestyle' },
  { name: 'Vegetarian', route: 'VegetarianDiet', description: 'No meat, eggs and dairy ok', icon: 'egg-outline', color: '#f39c12', tag: 'Lifestyle' },
];

function TodayScreen({ navigation }) {
  const { colors } = useTheme();
  const diet = useDiet();
  const [sheet, setSheet] = useState(null); // meal id when open

  useFocusEffect(useCallback(() => { diet.reload({ silent: true }); }, [diet.reload]));

  const { log, dayTarget, selectedDate, today } = diet;
  const targets = diet.targetFor(dayTarget);
  const status = calorieStatus(log.totals.calories, dayTarget);
  const weekStart = shiftDay(diet.weekEnd, -6);

  const confirmRemove = (entry) => {
    Alert.alert('Remove food?', `${entry.name} (${Math.round(entry.calories)} kcal)`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => diet.removeFood(entry._id).catch(() => Alert.alert('Could not remove', 'Try again.')) },
    ]);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={diet.refreshing} onRefresh={() => diet.reload()} tintColor={colors.textSecondary} />}
      >
        <ScreenHeader title="Diet" subtitle={dayLabel(selectedDate, today)} onSettings={() => navigation.navigate('SettingsPage')} />

        {/* Calories + week */}
        <Card>
          <View style={styles.weekNav}>
            <TouchableOpacity onPress={() => diet.shiftWeek(-1)} style={[styles.navButton, { backgroundColor: colors.surfaceSecondary }]} accessibilityLabel="Previous week">
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </TouchableOpacity>
            <View style={[styles.rangePill, { backgroundColor: colors.surfaceSecondary }]}>
              <Text style={[styles.rangeText, { color: colors.text }]}>
                {shortDate(weekStart)} – {diet.weekEnd === today ? 'Today' : shortDate(diet.weekEnd)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => diet.shiftWeek(1)}
              disabled={diet.weekEnd >= today}
              style={[styles.navButton, { backgroundColor: colors.surfaceSecondary, opacity: diet.weekEnd >= today ? 0.35 : 1 }]}
              accessibilityLabel="Next week"
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.cardEyebrow, { color: colors.textSecondary }]}>Calories</Text>
          <CalorieGauge consumed={log.totals.calories} target={dayTarget} colors={colors} />

          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <WeekStrip days={diet.week} selectedDate={selectedDate} today={today} onSelect={diet.selectDate} colors={colors} />
          <Text style={[styles.weekHint, { color: colors.textTertiary }]}>% of daily target · tap a day to see it</Text>
        </Card>

        <Text style={[styles.encouragement, { color: colors.text }]}>{encouragement(status, log.entries.length > 0)}</Text>

        {/* Macros */}
        <SectionTitle title="Macros" action="Targets" onAction={() => navigation.navigate('RecommendedDietPlan')} />
        <View style={styles.macroRow}>
          <MacroCard macroKey="protein" label="Protein" intake={log.totals.protein} target={targets.protein} color={MACRO_COLORS.protein} colors={colors} />
          <MacroCard macroKey="carbs" label="Carbs" intake={log.totals.carbs} target={targets.carbs} color={MACRO_COLORS.carbs} colors={colors} />
          <MacroCard macroKey="fat" label="Fat" intake={log.totals.fat} target={targets.fat} color={MACRO_COLORS.fat} colors={colors} />
        </View>

        {/* Food log */}
        <SectionTitle title="Food log" />
        <TouchableOpacity style={[styles.logButton, { backgroundColor: colors.primary }]} onPress={() => setSheet('breakfast')} activeOpacity={0.85}>
          <Ionicons name="add" size={22} color="#fff" />
          <Text style={styles.logButtonText}>Log food</Text>
        </TouchableOpacity>

        {MEALS.map((meal) => {
          const entries = log.entries.filter((e) => e.meal === meal.id);
          const kcal = entries.reduce((sum, e) => sum + (e.calories || 0), 0);
          return (
            <Card key={meal.id} style={styles.mealCard}>
              <View style={styles.mealHeader}>
                <View style={[styles.mealIcon, { backgroundColor: colors.surfaceSecondary }]}>
                  <Ionicons name={meal.icon} size={18} color={colors.text} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.mealName, { color: colors.text }]}>{meal.name}</Text>
                  <Text style={[styles.mealMeta, { color: colors.textSecondary }]}>
                    {entries.length ? `${formatNumber(kcal)} kcal · ${entries.length} item${entries.length > 1 ? 's' : ''}` : 'Nothing yet'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSheet(meal.id)}
                  style={[styles.addCircle, { backgroundColor: colors.surfaceSecondary }]}
                  accessibilityLabel={`Add to ${meal.name}`}
                >
                  <Ionicons name="add" size={20} color={colors.primary} />
                </TouchableOpacity>
              </View>
              {entries.map((entry) => (
                <View key={entry._id} style={[styles.entryRow, { borderTopColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.entryName, { color: colors.text }]} numberOfLines={1}>{entry.name}</Text>
                    <Text style={[styles.entryMacros, { color: colors.textSecondary }]}>
                      P {Math.round(entry.protein)}g · C {Math.round(entry.carbs)}g · F {Math.round(entry.fat)}g
                    </Text>
                  </View>
                  <Text style={[styles.entryKcal, { color: colors.text }]}>{formatNumber(entry.calories)}</Text>
                  <TouchableOpacity onPress={() => confirmRemove(entry)} hitSlop={10} style={{ marginLeft: 10 }} accessibilityLabel={`Remove ${entry.name}`}>
                    <Ionicons name="close-circle" size={20} color={colors.textTertiary} />
                  </TouchableOpacity>
                </View>
              ))}
            </Card>
          );
        })}

        {/* Diet plans */}
        <SectionTitle title="Explore diet plans" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 20 }} style={{ marginHorizontal: -20, paddingLeft: 20 }}>
          {POPULAR_DIETS.map((d) => (
            <TouchableOpacity
              key={d.route}
              style={[styles.dietCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => navigation.navigate(d.route)}
              activeOpacity={0.85}
            >
              <View style={[styles.dietIcon, { backgroundColor: d.color + '22' }]}>
                <Ionicons name={d.icon} size={22} color={d.color} />
              </View>
              <Text style={[styles.dietName, { color: colors.text }]}>{d.name}</Text>
              <Text style={[styles.dietDesc, { color: colors.textSecondary }]} numberOfLines={2}>{d.description}</Text>
              <View style={[styles.dietTag, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.dietTagText, { color: colors.textSecondary }]}>{d.tag}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <HealthDisclaimer color={colors.textTertiary} style={{ marginTop: 12 }} />
      </ScrollView>

      <LogFoodSheet
        visible={sheet !== null}
        initialMeal={sheet || 'breakfast'}
        onClose={() => setSheet(null)}
        onSubmit={(entry) => diet.addFood(entry)}
        recent={diet.recent}
        suggestions={diet.mealPlan}
        dateLabel={dayLabel(selectedDate, today)}
        colors={colors}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// My Plan: goal, targets, recommended meals, cheat day and training
// ---------------------------------------------------------------------------

const PLAN_TABS = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snacks', name: 'Snacks' },
  { id: 'cheat_day', name: 'Cheat day' },
  { id: 'workouts', name: 'Training' },
];

const DIFFICULTY_COLORS = { beginner: '#44bd32', intermediate: '#f6b93b', advanced: '#E53935' };

function TargetEditor({ visible, initial, suggested, onClose, onSave }) {
  const { colors } = useTheme();
  const [value, setValue] = useState(String(initial || ''));
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (visible) setValue(String(initial || '')); }, [visible, initial]);
  const number = parseInt(value, 10);
  const valid = number >= 1000 && number <= 6000;

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try { await onSave(number); onClose(); } catch {
      Alert.alert('Could not save', 'Check your connection and try again.');
    } finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalWrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} />
        <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
          <Text style={[styles.modalTitle, { color: colors.text }]}>Daily calorie target</Text>
          <Text style={[styles.modalText, { color: colors.textSecondary }]}>
            Your macros adjust to match. Suggested for you: {formatNumber(suggested)} kcal.
          </Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            keyboardType="number-pad"
            maxLength={4}
            autoFocus
            style={[styles.modalInput, { color: colors.text, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
          />
          {!valid && value ? <Text style={{ color: colors.error, fontSize: 12, marginBottom: 8 }}>Enter between 1,000 and 6,000 kcal.</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity style={[styles.modalButton, { backgroundColor: colors.surfaceSecondary }]} onPress={() => setValue(String(suggested))}>
              <Text style={[styles.modalButtonText, { color: colors.text }]}>Use suggested</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary, opacity: valid && !saving ? 1 : 0.5 }]}
              onPress={save}
              disabled={!valid || saving}
            >
              <Text style={[styles.modalButtonText, { color: '#fff' }]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MyPlanScreen({ navigation }) {
  const { colors } = useTheme();
  const diet = useDiet();
  const [activeTab, setActiveTab] = useState('breakfast');
  const [editingTarget, setEditingTarget] = useState(false);
  const [workoutSplit, setWorkoutSplit] = useState('push_pull_legs');

  useFocusEffect(useCallback(() => {
    diet.reload({ silent: true });
    getCurrentUserId()
      .then((id) => (id ? getUserProfile(id) : null))
      .then((p) => p?.workout_split && setWorkoutSplit(p.workout_split))
      .catch(() => {});
  }, [diet.reload]));

  // Meal feedback, saved on the device: liked meals go first, hidden meals are removed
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

  const target = diet.goalTarget || 2000;
  const suggested = suggestedCalories(diet.weightKg, diet.mode);
  const targets = diet.targetFor(target);
  const shares = macroShares(targets);
  const mode = modeById(diet.mode);
  const cheatUnlocked = diet.streak >= CHEAT_DAY_STREAK;

  const mealsFor = (tab) => (diet.mealPlan[tab] || [])
    .filter((m) => !mealPrefs.hidden.includes(m.name))
    .sort((a, b) => Number(mealPrefs.liked.includes(b.name)) - Number(mealPrefs.liked.includes(a.name)));
  const hiddenCount = (diet.mealPlan[activeTab] || []).filter((m) => mealPrefs.hidden.includes(m.name)).length;

  const toggleLike = (meal) => updateMealPrefs({
    ...mealPrefs,
    liked: mealPrefs.liked.includes(meal.name)
      ? mealPrefs.liked.filter((n) => n !== meal.name)
      : [...mealPrefs.liked, meal.name],
  });

  const hideMeal = (meal) => Alert.alert('Hide this meal?', `${meal.name} won't show in your plan. You can bring hidden meals back any time.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Hide', onPress: () => updateMealPrefs({ liked: mealPrefs.liked.filter((n) => n !== meal.name), hidden: [...mealPrefs.hidden, meal.name] }) },
  ]);

  const logMeal = async (meal) => {
    const mealType = activeTab === 'cheat_day' ? 'snacks' : activeTab;
    try {
      await diet.addFood({ meal: mealType, name: meal.name, calories: meal.calories, protein: meal.protein, carbs: meal.carbs, fat: meal.fat }, diet.today);
      Alert.alert('Logged', `${meal.name} was added to today's ${MEALS.find((m) => m.id === mealType)?.name.toLowerCase()}.`);
    } catch {
      Alert.alert('Could not log', 'Check your connection and try again.');
    }
  };

  const workoutData = getRecommendedExercises(workoutSplit, diet.mode === 'cut' ? 'weight_loss' : diet.mode === 'bulk' ? 'muscle_gain' : 'maintenance');

  const renderMeal = (meal) => {
    const liked = mealPrefs.liked.includes(meal.name);
    return (
      <View key={meal.name} style={[styles.planMeal, { borderTopColor: colors.border }]}>
        <Image source={meal.image} style={styles.planMealImage} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[styles.planMealName, { color: colors.text }]} numberOfLines={1}>{meal.name}</Text>
            {liked ? <Ionicons name="heart" size={13} color={colors.primary} style={{ marginLeft: 4 }} /> : null}
          </View>
          <Text style={[styles.planMealKcal, { color: colors.textSecondary }]}>{meal.calories} kcal</Text>
          <View style={styles.macroPills}>
            {[['protein', 'P'], ['carbs', 'C'], ['fat', 'F']].map(([key, letter]) => (
              <View key={key} style={[styles.macroPill, { backgroundColor: MACRO_COLORS[key] + '22' }]}>
                <Text style={[styles.macroPillText, { color: MACRO_COLORS[key] }]}>{letter} {meal[key]}g</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.planMealActions}>
          <TouchableOpacity onPress={() => logMeal(meal)} style={[styles.logMini, { backgroundColor: colors.primary }]} accessibilityLabel={`Log ${meal.name}`}>
            <Ionicons name="add" size={18} color="#fff" />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', marginTop: 8 }}>
            <TouchableOpacity onPress={() => toggleLike(meal)} hitSlop={8} accessibilityLabel={liked ? 'Unlike' : 'Like'}>
              <Ionicons name={liked ? 'heart' : 'heart-outline'} size={19} color={liked ? colors.primary : colors.textTertiary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => hideMeal(meal)} hitSlop={8} style={{ marginLeft: 12 }} accessibilityLabel="Hide meal">
              <Ionicons name="eye-off-outline" size={19} color={colors.textTertiary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={diet.refreshing} onRefresh={() => diet.reload()} tintColor={colors.textSecondary} />}
      >
        <ScreenHeader title="My Plan" subtitle={`${mode.name} · ${DIET_STYLES.find((s) => s.id === diet.style)?.name}`} onSettings={() => navigation.navigate('SettingsPage')} />

        {/* Goal */}
        <SectionTitle title="Your goal" />
        <View style={styles.modeRow}>
          {GOAL_MODES.map((m) => {
            const active = m.id === diet.mode;
            return (
              <TouchableOpacity
                key={m.id}
                onPress={() => !active && diet.setMode(m.id)}
                activeOpacity={0.85}
                style={[styles.modeTile, {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                }]}
              >
                <Ionicons name={m.icon} size={22} color={active ? '#fff' : colors.text} />
                <Text style={[styles.modeName, { color: active ? '#fff' : colors.text }]}>{m.name}</Text>
                <Text style={[styles.modeBlurb, { color: active ? 'rgba(255,255,255,0.85)' : colors.textSecondary }]}>{m.blurb}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {DIET_STYLES.map((s) => {
            const active = s.id === diet.style;
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => !active && diet.setStyle(s.id)}
                style={[styles.styleChip, {
                  backgroundColor: active ? colors.text : colors.surface,
                  borderColor: active ? colors.text : colors.border,
                }]}
              >
                <Ionicons name={s.icon} size={15} color={active ? colors.background : colors.textSecondary} />
                <Text style={[styles.styleChipText, { color: active ? colors.background : colors.text }]}>{s.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Targets */}
        <Card style={{ marginTop: 16 }}>
          <View style={styles.targetTop}>
            <View>
              <Text style={[styles.cardEyebrow, { color: colors.textSecondary, marginBottom: 2 }]}>Daily target</Text>
              <Text style={[styles.targetValue, { color: colors.text }]}>
                {formatNumber(target)}<Text style={[styles.targetUnit, { color: colors.textSecondary }]}> kcal</Text>
              </Text>
            </View>
            <TouchableOpacity onPress={() => setEditingTarget(true)} style={[styles.editButton, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name="create-outline" size={16} color={colors.text} />
              <Text style={[styles.editText, { color: colors.text }]}>Edit</Text>
            </TouchableOpacity>
          </View>

          {diet.weightKg ? (
            <Text style={[styles.targetNote, { color: colors.textSecondary }]}>
              Based on {Math.round(diet.weightKg)} kg and your {mode.name.toLowerCase()} goal
              {target !== suggested ? ` · suggested ${formatNumber(suggested)} kcal` : ''}
            </Text>
          ) : (
            <TouchableOpacity onPress={() => navigation.navigate('BodyMeasurementsScreen')} style={[styles.weightPrompt, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name="scale-outline" size={18} color={colors.primary} />
              <Text style={[styles.weightPromptText, { color: colors.text }]}>Add your weight for personal calorie and protein targets</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          )}

          <View style={styles.splitBar}>
            {['protein', 'carbs', 'fat'].map((key) => (
              <View key={key} style={{ flex: Math.max(shares[key], 0.02), backgroundColor: MACRO_COLORS[key] }} />
            ))}
          </View>
          <View style={styles.targetMacros}>
            {[['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']].map(([key, label]) => (
              <View key={key} style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.legendDot, { backgroundColor: MACRO_COLORS[key] }]} />
                  <Text style={[styles.legendLabel, { color: colors.textSecondary }]}>{label}</Text>
                </View>
                <Text style={[styles.legendValue, { color: colors.text }]}>{targets[key]}g</Text>
                <Text style={[styles.legendShare, { color: colors.textTertiary }]}>{Math.round(shares[key] * 100)}%</Text>
              </View>
            ))}
          </View>
          {diet.weightKg ? (
            <Text style={[styles.targetFootnote, { color: colors.textTertiary }]}>
              Protein: {(targets.protein / diet.weightKg).toFixed(1)} g per kg of body weight
            </Text>
          ) : null}
        </Card>

        {/* Recommended meals / training */}
        <SectionTitle title="Recommended for you" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {PLAN_TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.segment, { backgroundColor: active ? colors.primary : colors.surfaceSecondary }]}
              >
                {tab.id === 'cheat_day' && !cheatUnlocked ? (
                  <Ionicons name="lock-closed" size={12} color={active ? '#fff' : colors.textSecondary} style={{ marginRight: 4 }} />
                ) : null}
                <Text style={[styles.segmentText, { color: active ? '#fff' : colors.textSecondary }]}>{tab.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {activeTab === 'cheat_day' && !cheatUnlocked ? (
          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <View style={[styles.lockCircle, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name="lock-closed" size={28} color={colors.primary} />
            </View>
            <Text style={[styles.lockTitle, { color: colors.text }]}>Cheat day locked</Text>
            <Text style={[styles.lockText, { color: colors.textSecondary }]}>
              Hit your calorie target {CHEAT_DAY_STREAK} days in a row to unlock a treat.
            </Text>
            <View style={styles.streakDots}>
              {Array.from({ length: CHEAT_DAY_STREAK }).map((_, i) => (
                <View key={i} style={[styles.streakDot, { backgroundColor: i < diet.streak ? STATUS_COLORS.good : colors.surfaceTertiary }]} />
              ))}
            </View>
            <Text style={[styles.lockProgress, { color: colors.textSecondary }]}>{diet.streak} of {CHEAT_DAY_STREAK} days</Text>
          </Card>
        ) : activeTab === 'workouts' ? (
          workoutData.map((day) => (
            <Card key={day.day} style={{ marginBottom: 12 }}>
              <View style={styles.workoutHeader}>
                <Text style={[styles.workoutDay, { color: colors.text }]}>{day.day}</Text>
                <Text style={[styles.workoutCount, { color: colors.textSecondary }]}>{day.exercises.length} exercises</Text>
              </View>
              {day.exercises.map((ex, i) => (
                <View key={`${ex.name}-${i}`} style={[styles.exerciseRow, { borderTopColor: colors.border }]}>
                  <View style={[styles.difficultyDot, { backgroundColor: DIFFICULTY_COLORS[ex.difficulty] || colors.textTertiary }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.exerciseName, { color: colors.text }]}>{ex.name}</Text>
                    <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>{ex.sets} × {ex.reps} · rest {ex.rest}</Text>
                  </View>
                </View>
              ))}
            </Card>
          ))
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {mealsFor(activeTab).map(renderMeal)}
            {mealsFor(activeTab).length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>All meals here are hidden.</Text>
            ) : null}
            {hiddenCount > 0 ? (
              <TouchableOpacity
                style={[styles.showHidden, { borderTopColor: colors.border }]}
                onPress={() => updateMealPrefs({ ...mealPrefs, hidden: mealPrefs.hidden.filter((n) => !(diet.mealPlan[activeTab] || []).some((m) => m.name === n)) })}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Show {hiddenCount} hidden meal{hiddenCount > 1 ? 's' : ''}</Text>
              </TouchableOpacity>
            ) : null}
          </Card>
        )}

        <HealthDisclaimer color={colors.textTertiary} style={{ marginTop: 12 }} />
      </ScrollView>

      <TargetEditor
        visible={editingTarget}
        initial={target}
        suggested={suggested}
        onClose={() => setEditingTarget(false)}
        onSave={(value) => diet.saveTarget(value)}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Diet tab: Today + My Plan
// ---------------------------------------------------------------------------

export default function DietPage() {
  const { colors } = useTheme();
  return (
    <DietProvider>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarIcon: ({ focused, color, size }) => {
            const icon = route.name === 'PopularDietPlans'
              ? (focused ? 'pie-chart' : 'pie-chart-outline')
              : (focused ? 'restaurant' : 'restaurant-outline');
            return <Ionicons name={icon} size={size} color={color} />;
          },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textTertiary,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: StyleSheet.hairlineWidth,
            elevation: 0,
            height: 60,
            paddingBottom: 6,
          },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        })}
      >
        <Tab.Screen name="PopularDietPlans" component={TodayScreen} options={{ tabBarLabel: 'Today' }} />
        <Tab.Screen name="RecommendedDietPlan" component={MyPlanScreen} options={{ tabBarLabel: 'My Plan' }} />
      </Tab.Navigator>
    </DietProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },
  screenHeader: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingBottom: 16 },
  screenTitle: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  screenSubtitle: { fontSize: 14, marginTop: 2 },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  cardEyebrow: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 12 },
  sectionTitle: { fontSize: 19, fontWeight: '800' },
  sectionAction: { fontSize: 14, fontWeight: '700' },
  weekNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  navButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rangePill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16 },
  rangeText: { fontSize: 13, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 16 },
  weekHint: { fontSize: 11, textAlign: 'center', marginTop: 10 },
  encouragement: { fontSize: 16, fontWeight: '700', marginTop: 18 },
  macroRow: { flexDirection: 'row', gap: 10 },
  logButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 18, paddingVertical: 14, marginBottom: 12 },
  logButtonText: { color: '#fff', fontSize: 16, fontWeight: '800', marginLeft: 6 },
  mealCard: { marginBottom: 10, paddingVertical: 14 },
  mealHeader: { flexDirection: 'row', alignItems: 'center' },
  mealIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  mealName: { fontSize: 16, fontWeight: '800' },
  mealMeta: { fontSize: 12, marginTop: 2 },
  addCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  entryRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 12, paddingTop: 12 },
  entryName: { fontSize: 14, fontWeight: '700' },
  entryMacros: { fontSize: 12, marginTop: 2 },
  entryKcal: { fontSize: 14, fontWeight: '800' },
  dietCard: { width: 168, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 16, marginRight: 12 },
  dietIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  dietName: { fontSize: 16, fontWeight: '800' },
  dietDesc: { fontSize: 13, marginTop: 4, minHeight: 36 },
  dietTag: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, marginTop: 10 },
  dietTagText: { fontSize: 11, fontWeight: '700' },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeTile: { flex: 1, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  modeName: { fontSize: 16, fontWeight: '800', marginTop: 10 },
  modeBlurb: { fontSize: 11, marginTop: 3, lineHeight: 15 },
  styleChip: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8 },
  styleChipText: { fontSize: 13, fontWeight: '700', marginLeft: 6 },
  targetTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  targetValue: { fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  targetUnit: { fontSize: 16, fontWeight: '600', letterSpacing: 0 },
  editButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, marginBottom: 6 },
  editText: { fontSize: 13, fontWeight: '700', marginLeft: 4 },
  targetNote: { fontSize: 13, marginTop: 6 },
  weightPrompt: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 12, marginTop: 12 },
  weightPromptText: { flex: 1, fontSize: 13, fontWeight: '600', marginHorizontal: 10 },
  splitBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 18, gap: 3 },
  targetMacros: { flexDirection: 'row', marginTop: 14 },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  legendLabel: { fontSize: 12, fontWeight: '700' },
  legendValue: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  legendShare: { fontSize: 12, marginTop: 1 },
  targetFootnote: { fontSize: 12, marginTop: 12 },
  segment: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 18, marginRight: 8 },
  segmentText: { fontSize: 13, fontWeight: '700' },
  planMeal: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  planMealImage: { width: 64, height: 64, borderRadius: 32, marginRight: 14 },
  planMealName: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  planMealKcal: { fontSize: 12, marginTop: 2 },
  macroPills: { flexDirection: 'row', gap: 6, marginTop: 6 },
  macroPill: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 },
  macroPillText: { fontSize: 11, fontWeight: '800' },
  planMealActions: { alignItems: 'flex-end', marginLeft: 8 },
  logMini: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  emptyText: { textAlign: 'center', paddingVertical: 20 },
  showHidden: { alignItems: 'center', paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  lockCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  lockTitle: { fontSize: 18, fontWeight: '800', marginTop: 14 },
  lockText: { fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20, paddingHorizontal: 10 },
  streakDots: { flexDirection: 'row', gap: 8, marginTop: 18 },
  streakDot: { width: 28, height: 8, borderRadius: 4 },
  lockProgress: { fontSize: 12, fontWeight: '700', marginTop: 8 },
  workoutHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  workoutDay: { fontSize: 16, fontWeight: '800', flex: 1 },
  workoutCount: { fontSize: 12 },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8 },
  difficultyDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  exerciseName: { fontSize: 14, fontWeight: '700' },
  exerciseMeta: { fontSize: 12, marginTop: 2 },
  modalWrap: { flex: 1, justifyContent: 'center', padding: 24 },
  modalCard: { borderRadius: 24, padding: 22 },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  modalText: { fontSize: 14, marginTop: 6, marginBottom: 14, lineHeight: 20 },
  modalInput: { fontSize: 28, fontWeight: '800', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 12, textAlign: 'center' },
  modalButton: { flex: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  modalButtonText: { fontSize: 15, fontWeight: '800' },
});
