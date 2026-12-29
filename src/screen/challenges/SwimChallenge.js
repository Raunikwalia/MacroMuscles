import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  Animated,
  Dimensions,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { saveChallengeProgress, getChallengeProgress } from '../../api/challenges';
import { getCurrentUserId } from '../../api/auth';

import { useTheme } from '../../theme/ThemeContext';
const { width } = Dimensions.get('window');

function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = (totalSeconds % 60).toString().padStart(2, '0');
  const cs = Math.floor((ms % 1000) / 10).toString().padStart(2, '0');
  return `${m}:${s}.${cs}`;
}

const CHALLENGE_NAME = 'Swim Challenge';

export default function SwimChallenge({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [timer, setTimer] = useState(0); // elapsed milliseconds
  const [isRunning, setIsRunning] = useState(false);
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);
  const intervalRef = useRef(null);
  const startedAtRef = useRef(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Load saved sessions from the server
  useEffect(() => {
    (async () => {
      try {
        const id = await getCurrentUserId();
        if (!id) return;
        const saved = await getChallengeProgress(id, CHALLENGE_NAME);
        setHistory(saved.map((item) => ({ time: Math.round(item.duration * 1000), date: new Date(item.completed_at) })));
      } catch (error) {
        console.warn('Could not load challenge history:', error?.message);
      }
    })();
  }, []);

  // Timing is based on the clock, not on counting interval ticks, so it stays accurate.
  const startTimer = () => {
    if (isRunning) return;
    startedAtRef.current = Date.now() - timer;
    setIsRunning(true);
    intervalRef.current = setInterval(() => {
      setTimer(Date.now() - startedAtRef.current);
    }, 31);
  };

  const stopTimer = async () => {
    if (!isRunning) return;
    clearInterval(intervalRef.current);
    setIsRunning(false);
    const elapsed = Date.now() - startedAtRef.current;
    setTimer(elapsed);
    if (elapsed < 1000) return; // ignore accidental taps

    setHistory((prev) => [{ time: elapsed, date: new Date() }, ...prev]);
    const userId = await getCurrentUserId();
    if (!userId) {
      Alert.alert('Not Logged In', 'Log in to save your progress.');
      return;
    }
    setSaving(true);
    try {
      await saveChallengeProgress({ challenge_name: CHALLENGE_NAME, duration: Math.round(elapsed / 10) / 100 });
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to save your progress.');
    } finally {
      setSaving(false);
    }
  };

  const resetTimer = () => {
    setIsRunning(false);
    clearInterval(intervalRef.current);
    setTimer(0);
  };

  useEffect(() => {
    return () => clearInterval(intervalRef.current);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surfaceSecondary} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Swim Challenge</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
        <View style={styles.challengeCard}>
          <Ionicons name="water" size={48} color="#00bcd4" style={{ marginBottom: 16 }} />
          <Text style={styles.challengeTitle}>Swim and record your time!</Text>
          <Animated.View style={[styles.timerContainer, { opacity: fadeAnim }]}>
            <Text style={styles.timerText}>{formatTime(timer)}</Text>
          </Animated.View>

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.actionButton, isRunning && styles.actionButtonActive]}
              onPress={startTimer}
              disabled={isRunning}
            >
              <Ionicons name="play" size={24} color={isRunning ? '#bbb' : '#fff'} />
              <Text style={styles.actionButtonText}>Start</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, !isRunning && styles.actionButtonDisabled]}
              onPress={stopTimer}
              disabled={!isRunning || saving}
            >
              <Ionicons name="pause" size={24} color={!isRunning ? '#bbb' : '#fff'} />
              <Text style={styles.actionButtonText}>Stop</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={resetTimer}>
              <Ionicons name="refresh" size={24} color="#fff" />
              <Text style={styles.actionButtonText}>Reset</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.historySection}>
          <Text style={styles.historyTitle}>Swim History</Text>
          {history.length === 0 ? (
            <Text style={styles.noHistoryText}>No swims recorded yet.</Text>
          ) : (
            history.map((entry, idx) => (
              <View key={idx} style={styles.historyItem}>
                <Ionicons name="timer-outline" size={20} color="#00bcd4" style={{ marginRight: 10 }} />
                <Text style={styles.historyText}>{formatTime(entry.time)}</Text>
                <Text style={styles.historyDate}>{entry.date.toLocaleString()}</Text>
              </View>
            ))
          )}
        </View>

        <View style={{ height: 80 }} />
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
  scrollView: {
    flex: 1,
  },
  challengeCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 16,
    margin: 16,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  challengeTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  timerContainer: {
    marginVertical: 24,
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(0,188,212,0.08)',
    alignItems: 'center',
    width: width * 0.6,
  },
  timerText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#00bcd4',
    letterSpacing: 2,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    width: '100%',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00bcd4',
    marginHorizontal: 6,
    paddingVertical: 12,
    borderRadius: 8,
    opacity: 1,
  },
  actionButtonActive: {
    backgroundColor: '#bbb',
  },
  actionButtonDisabled: {
    backgroundColor: colors.surfaceTertiary,
    opacity: 0.7,
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 8,
    fontSize: 16,
  },
  historySection: {
    marginHorizontal: 16,
    marginTop: 24,
    backgroundColor: '#181818',
    borderRadius: 12,
    padding: 16,
  },
  historyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  noHistoryText: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginVertical: 16,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  historyText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 12,
  },
  historyDate: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
