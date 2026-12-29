import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { getProgram, programStats } from '../../data/programs';
import { MuscleHighlight } from '../../components/MuscleMap';
import { MUSCLE_LABELS } from '../../components/muscleMapPaths';

function formatSecs(secs) {
  return secs >= 60 && secs % 60 === 0 ? `${secs / 60} min` : `${secs}s`;
}

export default function ProgramDetail({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const program = getProgram(route.params?.programId);
  const stats = useMemo(() => (program ? programStats(program) : null), [program]);

  if (!program) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={[styles.summary, { padding: 20 }]}>Workout not found.</Text>
      </SafeAreaView>
    );
  }

  const facts = [
    { icon: 'time-outline', label: `${stats.minutes} min` },
    { icon: 'list-outline', label: `${stats.exerciseCount} moves` },
    { icon: 'repeat-outline', label: program.rounds > 1 ? `${program.rounds} rounds` : '1 round' },
    { icon: 'speedometer-outline', label: program.level },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.iconButton} onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={[styles.heroIcon, { backgroundColor: program.color + '22' }]}>
            <Ionicons name={program.icon} size={34} color={program.color} />
          </View>
          <Text style={styles.title}>{program.title}</Text>
          <Text style={styles.equipment}>{program.equipment}</Text>
          <Text style={styles.summary}>{program.summary}</Text>
        </View>

        <View style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} style={styles.fact}>
              <Ionicons name={f.icon} size={18} color={program.color} />
              <Text style={styles.factText}>{f.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Muscles worked</Text>
          <MuscleHighlight groups={stats.muscles} color={program.color} height={170} />
          <View style={styles.chips}>
            {stats.muscles.map((m) => (
              <View key={m} style={[styles.chip, { backgroundColor: program.color + '1f' }]}>
                <Text style={[styles.chipText, { color: program.color }]}>{MUSCLE_LABELS[m]}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.note}>
            {program.recovery === false
              ? 'Counts toward your streak. Stretching doesn\u2019t mark muscles as worked on your body map.'
              : 'Finishing updates your streak and colours these muscles on your body map.'}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>
          Exercises{program.rounds > 1 ? ` \u00b7 repeat ${program.rounds}\u00d7` : ''}
        </Text>
        {program.exercises.map((ex, i) => {
          const secs = ex.perSide ? ex.sideSecs || 30 : ex.secs || program.work;
          return (
            <View key={`${ex.name}-${i}`} style={styles.exercise}>
              <View style={[styles.number, { backgroundColor: program.color + '22' }]}>
                <Text style={[styles.numberText, { color: program.color }]}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.exerciseHead}>
                  <Text style={styles.exerciseName}>{ex.name}</Text>
                  <Text style={styles.exerciseTime}>
                    {formatSecs(secs)}{ex.perSide ? ' / side' : ''}
                  </Text>
                </View>
                <Text style={styles.cue}>{ex.cue}</Text>
                {ex.muscles.length > 0 && (
                  <Text style={styles.exerciseMuscles}>
                    {ex.muscles.map((m) => MUSCLE_LABELS[m]).join(' \u00b7 ')}
                  </Text>
                )}
              </View>
            </View>
          );
        })}
        <Text style={styles.restNote}>
          {program.rest}s rest between exercises. Stop if anything hurts, and scale moves to your level.
        </Text>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <TouchableOpacity
          style={[styles.startButton, { backgroundColor: colors.primary }]}
          onPress={() => navigation.navigate('ProgramPlayer', { programId: program.id })}
          activeOpacity={0.85}
        >
          <Ionicons name="play" size={20} color="#fff" />
          <Text style={styles.startText}>Start workout</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: { paddingHorizontal: 16, paddingVertical: 6 },
  iconButton: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  content: { paddingHorizontal: 20, paddingBottom: 120 },
  hero: { alignItems: 'center', marginTop: 4 },
  heroIcon: { width: 76, height: 76, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  equipment: { color: colors.textSecondary, fontSize: 14, marginTop: 4, fontWeight: '600' },
  summary: { color: colors.textSecondary, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10 },
  facts: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, gap: 8 },
  fact: {
    flex: 1, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14,
    paddingVertical: 12, gap: 4,
  },
  factText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, marginTop: 16 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  chipText: { fontSize: 12, fontWeight: '700' },
  note: { color: colors.textTertiary, fontSize: 12, lineHeight: 17, marginTop: 10 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 24, marginBottom: 8 },
  exercise: {
    flexDirection: 'row', gap: 14, paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  number: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontWeight: '800', fontSize: 14 },
  exerciseHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  exerciseName: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
  exerciseTime: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  cue: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 4 },
  exerciseMuscles: { color: colors.textTertiary, fontSize: 12, marginTop: 6, fontWeight: '600' },
  restNote: { color: colors.textTertiary, fontSize: 12, lineHeight: 17, marginTop: 14 },
  footer: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.background, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  startButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 28, paddingVertical: 16, marginBottom: 8,
  },
  startText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
