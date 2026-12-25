import React, { useEffect, useMemo, useReducer, useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, StatusBar, Alert, Vibration, ActivityIndicator, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { getProgram, buildSteps, caloriesFor } from '../../data/programs';
import { MuscleHighlight } from '../../components/MuscleMap';
import { MUSCLE_LABELS } from '../../components/muscleMapPaths';
import { getCurrentUserId } from '../../api/auth';
import { getUserProfile, updateUserStatistics } from '../../api/profile';
import { saveWorkoutHistory } from '../../api/workouts';

// An exercise counts as done once at least half of its time was spent on it.
const DONE_SHARE = 0.5;

const clock = (secs) => {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function init(steps) {
  return { index: 0, remaining: steps[0].secs, elapsed: 0, paused: false, done: false, spent: {} };
}

function goTo(state, steps, index) {
  if (index >= steps.length) return { ...state, done: true, paused: false };
  return { ...state, index, remaining: steps[index].secs };
}

function nextWorkIndex(steps, from) {
  for (let i = from + 1; i < steps.length; i += 1) if (steps[i].type === 'work') return i;
  return steps.length;
}

function prevWorkIndex(steps, from) {
  for (let i = from - 1; i >= 0; i -= 1) if (steps[i].type === 'work') return i;
  return -1;
}

function reducer(state, action) {
  const { steps } = action;
  if (state.done && action.type !== 'resume') return state;
  switch (action.type) {
    case 'tick': {
      if (state.paused) return state;
      const step = steps[state.index];
      const spent = step.type === 'work'
        ? { ...state.spent, [state.index]: (state.spent[state.index] || 0) + 1 }
        : state.spent;
      const next = {
        ...state,
        spent,
        elapsed: state.elapsed + (step.type === 'ready' ? 0 : 1),
        remaining: state.remaining - 1,
      };
      return next.remaining <= 0 ? goTo(next, steps, state.index + 1) : next;
    }
    case 'next': {
      const step = steps[state.index];
      // From an exercise skip its rest; from rest or get-ready go straight to the exercise.
      const target = step.type === 'work' ? nextWorkIndex(steps, state.index) : state.index + 1;
      return goTo(state, steps, target);
    }
    case 'prev': {
      const step = steps[state.index];
      const restartCurrent = step.type === 'work' && step.secs - state.remaining > 3;
      const target = restartCurrent ? state.index : prevWorkIndex(steps, state.index);
      return target < 0 ? goTo(state, steps, state.index) : goTo(state, steps, target);
    }
    case 'pause':
      return { ...state, paused: !state.paused };
    case 'finish':
      return { ...state, done: true, paused: false };
    default:
      return state;
  }
}

export default function ProgramPlayer({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const program = getProgram(route.params?.programId);
  const steps = useMemo(() => (program ? buildSteps(program) : [{ type: 'ready', secs: 1 }]), [program]);
  const [state, rawDispatch] = useReducer(reducer, steps, init);
  const dispatch = useCallback((type) => rawDispatch({ type, steps }), [steps]);

  const [weightKg, setWeightKg] = useState(null);
  const [save, setSave] = useState({ status: 'idle' }); // idle | saving | saved | error | empty
  const savedRef = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const id = await getCurrentUserId();
        if (!id) return;
        const profile = await getUserProfile(id);
        setWeightKg(Number(profile?.weight) || null);
      } catch {}
    })();
  }, []);

  // One-second clock
  useEffect(() => {
    if (state.done || state.paused) return undefined;
    const t = setInterval(() => dispatch('tick'), 1000);
    return () => clearInterval(t);
  }, [state.done, state.paused, dispatch]);

  // Short buzz when a new interval starts
  const lastIndex = useRef(state.index);
  useEffect(() => {
    if (lastIndex.current !== state.index) {
      Vibration.vibrate(steps[state.index]?.type === 'work' ? 120 : 60);
      lastIndex.current = state.index;
    }
  }, [state.index, steps]);

  const doneSteps = useMemo(
    () => steps.map((s, i) => ({ s, i })).filter(({ s, i }) => s.type === 'work' && (state.spent[i] || 0) >= s.secs * DONE_SHARE),
    [steps, state.spent]
  );
  const doneExercises = useMemo(() => {
    const seen = new Set();
    doneSteps.forEach(({ s }) => seen.add(`${s.round}-${s.exIndex}`));
    return seen.size;
  }, [doneSteps]);
  const workedMuscles = useMemo(() => {
    const set = new Set();
    doneSteps.forEach(({ s }) => s.exercise.muscles.forEach((m) => set.add(m)));
    return [...set];
  }, [doneSteps]);
  const calories = program ? caloriesFor(program.met, weightKg, state.elapsed) : 0;

  const saveSession = useCallback(async () => {
    if (!doneSteps.length) {
      setSave({ status: 'empty' });
      return;
    }
    setSave({ status: 'saving' });
    try {
      const userId = await getCurrentUserId();
      if (!userId) throw new Error('Log in to save your workout.');
      const duration = Math.max(1, Math.round(state.elapsed / 60));
      await saveWorkoutHistory({
        user_id: userId,
        workout_type: program.title,
        muscle_groups: program.recovery === false ? [] : workedMuscles,
        duration,
        calories_burned: calories,
      });
      const stats = await updateUserStatistics({ user_id: userId, workout_duration: duration, calories_burned: calories });
      setSave({ status: 'saved', streak: stats?.current_streak });
    } catch (e) {
      setSave({ status: 'error', message: e?.message || 'Could not save your workout.' });
    }
  }, [doneSteps.length, state.elapsed, program, workedMuscles, calories]);

  useEffect(() => {
    if (state.done && !savedRef.current) {
      savedRef.current = true;
      saveSession();
    }
  }, [state.done, saveSession]);

  const confirmClose = () => {
    if (!doneSteps.length) {
      Alert.alert('Quit workout?', 'Nothing has been completed yet, so nothing will be saved.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Quit', style: 'destructive', onPress: () => navigation.goBack() },
      ]);
      return;
    }
    Alert.alert('End workout?', `You've done ${doneExercises} exercise${doneExercises === 1 ? '' : 's'}.`, [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
      { text: 'Save & finish', onPress: () => dispatch('finish') },
    ]);
  };

  if (!program) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={{ color: colors.text, padding: 20 }}>Workout not found.</Text>
      </SafeAreaView>
    );
  }

  if (state.done) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
        <ScrollView contentContainerStyle={styles.doneContent}>
          <View style={[styles.doneBadge, { backgroundColor: program.color + '22' }]}>
            <Ionicons name="checkmark" size={44} color={program.color} />
          </View>
          <Text style={styles.doneTitle}>{save.status === 'empty' ? 'Workout ended' : 'Workout complete'}</Text>
          <Text style={styles.doneSubtitle}>{program.title}</Text>

          <View style={styles.doneStats}>
            {[
              { value: clock(state.elapsed), label: 'Time' },
              { value: String(calories), label: 'kcal' },
              { value: String(doneExercises), label: 'Exercises' },
            ].map((x) => (
              <View key={x.label} style={styles.doneStat}>
                <Text style={styles.doneStatValue}>{x.value}</Text>
                <Text style={styles.doneStatLabel}>{x.label}</Text>
              </View>
            ))}
          </View>

          {program.recovery !== false && workedMuscles.length > 0 && (
            <View style={styles.doneCard}>
              <Text style={styles.doneCardTitle}>Muscles worked</Text>
              <MuscleHighlight groups={workedMuscles} color={program.color} height={160} />
              <Text style={styles.doneMuscles}>{workedMuscles.map((m) => MUSCLE_LABELS[m]).join(' \u00b7 ')}</Text>
            </View>
          )}

          <View style={styles.saveRow}>
            {save.status === 'saving' && <ActivityIndicator color={colors.textSecondary} />}
            {save.status === 'saving' && <Text style={styles.saveText}>Saving your workout…</Text>}
            {save.status === 'saved' && (
              <>
                <Ionicons name="flame" size={18} color={colors.primary} />
                <Text style={styles.saveText}>
                  Saved{save.streak ? ` \u00b7 ${save.streak}-day streak` : ''}. Your body map is updated.
                </Text>
              </>
            )}
            {save.status === 'empty' && (
              <Text style={styles.saveText}>No exercises were completed, so nothing was saved.</Text>
            )}
            {save.status === 'error' && (
              <View style={{ alignItems: 'center', gap: 10 }}>
                <Text style={[styles.saveText, { color: colors.error }]}>{save.message}</Text>
                <TouchableOpacity style={styles.retry} onPress={saveSession}>
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.doneButton, { backgroundColor: colors.primary, opacity: save.status === 'saving' ? 0.5 : 1 }]}
            disabled={save.status === 'saving'}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.doneButtonText}>Done</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const step = steps[state.index];
  const upcomingIndex = step.type === 'work' ? nextWorkIndex(steps, state.index) : state.index + 1;
  const upcoming = steps[upcomingIndex];
  const focus = step.type === 'work' ? step : upcoming; // what the big panel shows
  const roundWork = steps
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.type === 'work' && s.round === (focus?.round || 1));
  const heading = step.type === 'ready' ? 'Get ready' : step.type === 'rest' ? 'Rest' : step.exercise.name;
  const progress = 1 - state.remaining / step.secs;

  return (
    <View style={styles.container}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      <SafeAreaView edges={['top']} style={[styles.hero, { backgroundColor: program.color + (step.type === 'work' ? '26' : '14') }]}>
        <View style={styles.heroTop}>
          <Text style={[styles.round, { color: program.color }]}>
            {program.rounds > 1 ? `ROUND ${focus?.round || 1} OF ${program.rounds}` : program.title.toUpperCase()}
          </Text>
          <TouchableOpacity style={styles.close} onPress={confirmClose} accessibilityLabel="End workout">
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <Text style={styles.heading} numberOfLines={2}>{heading}</Text>
        {step.type === 'work' && step.side && <Text style={[styles.side, { color: program.color }]}>{step.side} side</Text>}
        {step.type !== 'work' && focus && (
          <Text style={styles.upNextInline}>
            Up next: {focus.exercise.name}{focus.side ? ` (${focus.side.toLowerCase()})` : ''}
          </Text>
        )}

        {focus && (
          <>
            <View style={styles.heroMap}>
              <MuscleHighlight groups={focus.exercise.muscles} color={program.color} height={150} showLabels={false} />
            </View>
            <Text style={styles.cue} numberOfLines={3}>{focus.exercise.cue}</Text>
          </>
        )}
      </SafeAreaView>

      <View style={styles.panel}>
        <View style={styles.segments}>
          {roundWork.map(({ i }) => {
            const fill = i < state.index ? 1 : i === state.index ? progress : 0;
            return (
              <View key={i} style={styles.segment}>
                <View style={[styles.segmentFill, { width: `${Math.round(fill * 100)}%`, backgroundColor: program.color }]} />
              </View>
            );
          })}
        </View>

        <View style={styles.timerRow}>
          <View style={styles.timerSide}>
            <Text style={styles.timerSmall}>{clock(state.elapsed)}</Text>
            <Text style={styles.timerLabel}>ELAPSED</Text>
          </View>
          <View style={styles.timerDivider} />
          <Text style={styles.timerBig} accessibilityLabel={`${state.remaining} seconds left`}>{clock(state.remaining)}</Text>
          <View style={styles.timerDivider} />
          <View style={[styles.timerSide, { alignItems: 'flex-end' }]}>
            <Text style={styles.timerSmall}>{calories}</Text>
            <Text style={styles.timerLabel}>KCAL</Text>
          </View>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity style={styles.control} onPress={() => dispatch('prev')} accessibilityLabel="Previous exercise">
            <Ionicons name="play-skip-back" size={20} color={colors.text} />
            <Text style={styles.controlText}>PREV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.playButton, { backgroundColor: colors.primary }]}
            onPress={() => dispatch('pause')}
            accessibilityLabel={state.paused ? 'Resume' : 'Pause'}
          >
            <Ionicons name={state.paused ? 'play' : 'pause'} size={28} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.control} onPress={() => dispatch('next')} accessibilityLabel="Next exercise">
            <Text style={styles.controlText}>NEXT</Text>
            <Ionicons name="play-skip-forward" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        <SafeAreaView edges={['bottom']}>
          {step.type === 'work' && upcoming ? (
            <View style={styles.nextCard}>
              <View style={[styles.nextIcon, { backgroundColor: program.color + '22' }]}>
                <Ionicons name={program.icon} size={22} color={program.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.nextLabel}>UP NEXT</Text>
                <Text style={styles.nextName} numberOfLines={1}>
                  {upcoming.exercise.name}{upcoming.side ? ` \u00b7 ${upcoming.side}` : ''}
                </Text>
              </View>
              <Text style={styles.nextTime}>{clock(upcoming.secs)}</Text>
            </View>
          ) : step.type === 'work' ? (
            <View style={styles.nextCard}>
              <Ionicons name="flag" size={20} color={program.color} />
              <Text style={[styles.nextName, { marginLeft: 10 }]}>Last exercise. Finish strong!</Text>
            </View>
          ) : (
            <View style={styles.nextCard}>
              <Ionicons name="water-outline" size={20} color={program.color} />
              <Text style={[styles.nextName, { marginLeft: 10, flex: 1 }]}>
                {step.type === 'ready' ? 'Get into position' : 'Breathe and shake it out'}
              </Text>
              <TouchableOpacity onPress={() => dispatch('next')}>
                <Text style={[styles.skip, { color: program.color }]}>Skip</Text>
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  hero: { flex: 1, paddingHorizontal: 22, paddingBottom: 36 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  round: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  close: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  heading: { color: colors.text, fontSize: 30, fontWeight: '800', marginTop: 14 },
  side: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  upNextInline: { color: colors.textSecondary, fontSize: 16, fontWeight: '600', marginTop: 4 },
  heroMap: { flex: 1, justifyContent: 'center', minHeight: 120 },
  cue: { color: colors.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  panel: {
    backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 20, paddingTop: 18, marginTop: -20,
  },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceTertiary, overflow: 'hidden' },
  segmentFill: { height: '100%', borderRadius: 3 },
  timerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  timerSide: { flex: 1 },
  timerSmall: { color: colors.text, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timerLabel: { color: colors.textTertiary, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
  timerDivider: { width: StyleSheet.hairlineWidth, height: 36, backgroundColor: colors.border },
  timerBig: {
    color: colors.text, fontSize: 52, fontWeight: '800', paddingHorizontal: 18,
    fontVariant: ['tabular-nums'], minWidth: 150, textAlign: 'center',
  },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  control: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 26, backgroundColor: colors.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  controlText: { color: colors.text, fontWeight: '800', letterSpacing: 1 },
  playButton: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  nextCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surfaceSecondary,
    borderRadius: 18, padding: 12, marginTop: 16, marginBottom: 12,
  },
  nextIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  nextLabel: { color: colors.textTertiary, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  nextName: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 2 },
  nextTime: { color: colors.textSecondary, fontWeight: '700', fontVariant: ['tabular-nums'] },
  skip: { fontWeight: '800', fontSize: 15 },
  doneContent: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 40, paddingBottom: 40 },
  doneBadge: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 18 },
  doneSubtitle: { color: colors.textSecondary, fontSize: 16, marginTop: 4, fontWeight: '600' },
  doneStats: { flexDirection: 'row', gap: 10, marginTop: 24, alignSelf: 'stretch' },
  doneStat: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  doneStatValue: { color: colors.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  doneStatLabel: { color: colors.textSecondary, fontSize: 12, marginTop: 2, fontWeight: '600' },
  doneCard: { alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: 20, padding: 16, marginTop: 14 },
  doneCardTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 10 },
  doneMuscles: { color: colors.textSecondary, textAlign: 'center', marginTop: 10, fontWeight: '600' },
  saveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, minHeight: 24 },
  saveText: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', flexShrink: 1 },
  retry: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 16, backgroundColor: colors.surfaceSecondary },
  retryText: { color: colors.text, fontWeight: '700' },
  doneButton: { alignSelf: 'stretch', borderRadius: 28, paddingVertical: 16, alignItems: 'center', marginTop: 24 },
  doneButtonText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
