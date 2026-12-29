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

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function PlankChallenge({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [timer, setTimer] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [history, setHistory] = useState([]);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Get user ID and load history on component mount
  useEffect(() => {
    const loadUserAndHistory = async () => {
      try {
        const id = await getCurrentUserId();
        setUserId(id);
        
        if (id) {
          const progressHistory = await getChallengeProgress(id, 'Plank Challenge');
          
          // Transform backend data to match local format
          const formattedHistory = progressHistory.map(item => ({
            time: item.duration,
            date: new Date(item.completed_at)
          }));
          
          setHistory(formattedHistory);
        }
      } catch (error) {
        console.error('Error loading plank history:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadUserAndHistory();
  }, []);

  const startTimer = () => {
    if (!isRunning) {
      setIsRunning(true);
      intervalRef.current = setInterval(() => {
        setTimer(prev => prev + 1);
      }, 1000);
    }
  };

  const stopTimer = async () => {
    if (isRunning) {
      setIsRunning(false);
      clearInterval(intervalRef.current);
      
      // Add to local history
      const newSession = { time: timer, date: new Date() };
      setHistory([newSession, ...history]);
      
      // Save to backend if user is logged in
      if (userId) {
        try {
          await saveChallengeProgress({
            user_id: userId,
            challenge_name: 'Plank Challenge',
            duration: timer
          });
        } catch (error) {
          console.error('Error saving plank progress:', error);
          Alert.alert('Error', 'Failed to save your progress to the server.');
        }
      } else {
        Alert.alert('Not Logged In', 'Log in to save your progress to the server.');
      }
    }
  };

  const resetTimer = () => {
    setIsRunning(false);
    clearInterval(intervalRef.current);
    setTimer(0);
  };

  React.useEffect(() => {
    return () => clearInterval(intervalRef.current);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.surfaceSecondary} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Plank Challenge</Text>
        <View style={{ width: 32 }} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
        <View style={styles.challengeCard}>
          <Ionicons name="flame" size={48} color="#e91e63" style={{ marginBottom: 16 }} />
          <Text style={styles.challengeTitle}>Hold your plank as long as you can!</Text>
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
              style={[styles.actionButton, !isRunning && timer === 0 && styles.actionButtonDisabled]}
              onPress={stopTimer}
              disabled={!isRunning && timer === 0}
            >
              <Ionicons name="pause" size={24} color={!isRunning && timer === 0 ? '#bbb' : '#fff'} />
              <Text style={styles.actionButtonText}>Stop</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={resetTimer}
            >
              <Ionicons name="refresh" size={24} color="#fff" />
              <Text style={styles.actionButtonText}>Reset</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.historySection}>
          <Text style={styles.historyTitle}>History</Text>
          {loading ? (
            <Text style={styles.noHistoryText}>Loading history...</Text>
          ) : history.length === 0 ? (
            <Text style={styles.noHistoryText}>No plank sessions yet.</Text>
          ) : (
            history.map((entry, idx) => (
              <View key={idx} style={styles.historyItem}>
                <Ionicons name="time-outline" size={20} color="#e91e63" style={{ marginRight: 10 }} />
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
      backgroundColor: 'rgba(233,30,99,0.08)',
      alignItems: 'center',
      width: width * 0.6,
    },
    timerText: {
      fontSize: 48,
      fontWeight: 'bold',
      color: '#e91e63',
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
      backgroundColor: '#E53935',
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
      color: colors.text,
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