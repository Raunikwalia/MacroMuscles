import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { getCurrentUserId } from '../api/auth';
import { getBodyMeasurements, saveBodyMeasurement } from '../api/profile';

// Metric id (as stored on the server) -> display info
const METRICS = {
  weight: { title: 'Weight', unit: 'kg', icon: 'scale-outline', color: '#E53935', max: 400 },
  bodyFat: { title: 'Body Fat', unit: '%', icon: 'fitness-outline', color: '#f39c12', max: 70 },
  muscleMass: { title: 'Muscle Mass', unit: 'kg', icon: 'barbell-outline', color: '#44bd32', max: 200 },
  chest: { title: 'Chest', unit: 'cm', icon: 'body-outline', color: '#8e44ad', max: 250 },
  waist: { title: 'Waist', unit: 'cm', icon: 'ellipse-outline', color: '#e67e22', max: 250 },
  hips: { title: 'Hips', unit: 'cm', icon: 'ellipse-outline', color: '#16a085', max: 250 },
  arms: { title: 'Arms', unit: 'cm', icon: 'fitness-outline', color: '#2980b9', max: 100 },
  thighs: { title: 'Thighs', unit: 'cm', icon: 'walk-outline', color: '#27ae60', max: 150 },
};

const getBMICategory = (bmi) => {
  if (bmi < 18.5) return { text: 'Underweight', color: '#f39c12' };
  if (bmi < 25) return { text: 'Normal', color: '#44bd32' };
  if (bmi < 30) return { text: 'Overweight', color: '#f39c12' };
  return { text: 'Obese', color: '#E53935' };
};

const round1 = (n) => Math.round(n * 10) / 10;

export default function BodyMeasurementsScreen({ navigation }) {
  const { colors } = useTheme();
  const [userId, setUserId] = useState(null);
  const [history, setHistory] = useState({}); // metric -> [{ value, measured_at }] newest first
  const [heightCm, setHeightCm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState(null);
  const [newValue, setNewValue] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const id = userId || (await getCurrentUserId());
      setUserId(id);
      if (!id) return;
      const data = await getBodyMeasurements(id);
      setHistory(data.measurements || {});
      setHeightCm(data.height || null);
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to load measurements.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const closeModal = () => {
    setSelectedMetric(null);
    setNewValue('');
  };

  const handleAddMeasurement = async () => {
    const value = parseFloat(newValue.replace(',', '.'));
    const info = METRICS[selectedMetric];
    if (Number.isNaN(value) || value <= 0 || value > info.max) {
      Alert.alert('Invalid value', `Please enter a number between 0 and ${info.max} ${info.unit}.`);
      return;
    }
    try {
      setSaving(true);
      await saveBodyMeasurement(selectedMetric, value);
      setHistory((prev) => ({
        ...prev,
        [selectedMetric]: [{ value, measured_at: new Date().toISOString() }, ...(prev[selectedMetric] || [])],
      }));
      closeModal();
    } catch (error) {
      Alert.alert('Error', error?.message || 'Failed to save the measurement.');
    } finally {
      setSaving(false);
    }
  };

  const latest = (metric) => history[metric]?.[0]?.value ?? null;
  const previous = (metric) => history[metric]?.[1]?.value ?? null;

  const weight = latest('weight');
  const bmi = weight && heightCm ? round1(weight / Math.pow(heightCm / 100, 2)) : null;
  const bmiCategory = bmi ? getBMICategory(bmi) : null;

  const MeasurementCard = ({ metric }) => {
    const info = METRICS[metric];
    const current = latest(metric);
    const prev = previous(metric);
    const diff = current !== null && prev !== null ? round1(current - prev) : null;
    const lastDate = history[metric]?.[0]?.measured_at;

    return (
      <TouchableOpacity
        style={[styles.measurementCard, { backgroundColor: colors.surface }]}
        onPress={() => setSelectedMetric(metric)}
        accessibilityLabel={`Add ${info.title} measurement`}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.cardIcon, { backgroundColor: info.color }]}>
            <Ionicons name={info.icon} size={18} color="#fff" />
          </View>
          <Ionicons name="add-circle-outline" size={22} color={colors.secondary} />
        </View>
        <Text style={[styles.cardTitle, { color: colors.textSecondary }]}>{info.title}</Text>
        <Text style={[styles.currentValue, { color: colors.text }]}>
          {current !== null ? `${current}${info.unit === '%' ? '%' : ` ${info.unit}`}` : '--'}
        </Text>
        {diff !== null ? (
          <View style={[styles.changeContainer, { backgroundColor: colors.surfaceSecondary }]}>
            <Ionicons name={diff < 0 ? 'trending-down' : diff > 0 ? 'trending-up' : 'remove'} size={12} color={colors.textSecondary} />
            <Text style={[styles.changeText, { color: colors.textSecondary }]}>
              {diff > 0 ? '+' : ''}{diff} since last
            </Text>
          </View>
        ) : (
          <Text style={[styles.previousValue, { color: colors.textTertiary }]}>
            {current !== null ? 'First entry' : 'Tap to add'}
          </Text>
        )}
        {lastDate ? (
          <Text style={[styles.previousValue, { color: colors.textTertiary }]}>{new Date(lastDate).toLocaleDateString()}</Text>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={colors.statusBar} />

      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation?.goBack()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Body Measurements</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} size="large" />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.block}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Key Metrics</Text>
            <View style={styles.grid}>
              {['weight', 'bodyFat', 'muscleMass'].map((m) => <MeasurementCard key={m} metric={m} />)}
            </View>
          </View>

          <View style={[styles.section, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>BMI</Text>
            {bmi ? (
              <View style={styles.bmiContainer}>
                <View style={styles.bmiValue}>
                  <Text style={[styles.bmiNumber, { color: colors.text }]}>{bmi}</Text>
                  <View style={[styles.bmiCategory, { backgroundColor: bmiCategory.color }]}>
                    <Text style={styles.bmiCategoryText}>{bmiCategory.text}</Text>
                  </View>
                </View>
                <View style={styles.bmiScale}>
                  <View style={[styles.bmiBar, { backgroundColor: '#f39c12', width: '25%' }]} />
                  <View style={[styles.bmiBar, { backgroundColor: '#44bd32', width: '25%' }]} />
                  <View style={[styles.bmiBar, { backgroundColor: '#f39c12', width: '25%' }]} />
                  <View style={[styles.bmiBar, { backgroundColor: '#E53935', width: '25%' }]} />
                  <View style={[styles.bmiIndicator, { backgroundColor: colors.text, left: `${Math.min(Math.max((bmi / 40) * 100, 0), 100)}%` }]} />
                </View>
                <View style={styles.bmiLabels}>
                  {['Under', 'Normal', 'Over', 'Obese'].map((l) => (
                    <Text key={l} style={[styles.bmiLabel, { color: colors.textSecondary }]}>{l}</Text>
                  ))}
                </View>
                <Text style={[styles.note, { color: colors.textTertiary }]}>
                  BMI is a rough screening measure and doesn't account for muscle mass.
                </Text>
              </View>
            ) : (
              <Text style={[styles.note, { color: colors.textSecondary }]}>
                {heightCm ? 'Add your weight to see your BMI.' : 'Add your height on your Profile (Edit) and your weight here to see your BMI.'}
              </Text>
            )}
          </View>

          <View style={styles.block}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Body Measurements</Text>
            <View style={styles.grid}>
              {['chest', 'waist', 'hips', 'arms', 'thighs'].map((m) => <MeasurementCard key={m} metric={m} />)}
            </View>
          </View>

          <View style={{ height: 80 }} />
        </ScrollView>
      )}

      <Modal animationType="slide" transparent visible={!!selectedMetric} onRequestClose={closeModal}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {selectedMetric && (
            <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add {METRICS[selectedMetric].title}</Text>
              <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                Value in {METRICS[selectedMetric].unit}
                {latest(selectedMetric) !== null ? ` (last: ${latest(selectedMetric)})` : ''}
              </Text>
              <TextInput
                style={[styles.modalInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
                placeholder="Enter value"
                placeholderTextColor={colors.textTertiary}
                value={newValue}
                onChangeText={setNewValue}
                keyboardType="decimal-pad"
                autoFocus
              />
              <View style={styles.modalButtons}>
                <TouchableOpacity style={[styles.modalButton, { backgroundColor: colors.surfaceSecondary, marginRight: 8 }]} onPress={closeModal}>
                  <Text style={{ color: colors.text }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalButton, { backgroundColor: colors.secondary, marginLeft: 8 }]} onPress={handleAddMeasurement} disabled={saving}>
                  {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '600' }}>Save</Text>}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: 1 },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  block: { paddingHorizontal: 20, paddingTop: 20 },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  measurementCard: { borderRadius: 12, padding: 15, width: '48%', marginBottom: 15 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardIcon: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 14, marginBottom: 6 },
  currentValue: { fontSize: 22, fontWeight: 'bold', marginBottom: 6 },
  changeContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, alignSelf: 'flex-start', marginBottom: 4 },
  changeText: { fontSize: 11, fontWeight: '600', marginLeft: 3 },
  previousValue: { fontSize: 11, marginTop: 2 },
  section: { marginHorizontal: 20, marginTop: 5, borderRadius: 12, padding: 20 },
  bmiContainer: { alignItems: 'center' },
  bmiValue: { alignItems: 'center', marginBottom: 20 },
  bmiNumber: { fontSize: 48, fontWeight: 'bold' },
  bmiCategory: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, marginTop: 8 },
  bmiCategoryText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  bmiScale: { flexDirection: 'row', width: '100%', height: 8, borderRadius: 4, marginBottom: 8, position: 'relative' },
  bmiBar: { height: '100%' },
  bmiIndicator: { position: 'absolute', top: -4, width: 16, height: 16, borderRadius: 8, transform: [{ translateX: -8 }] },
  bmiLabels: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  bmiLabel: { fontSize: 10 },
  note: { fontSize: 12, marginTop: 12, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { borderRadius: 12, padding: 20, width: '85%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 5, textAlign: 'center' },
  modalSubtitle: { fontSize: 14, marginBottom: 20, textAlign: 'center' },
  modalInput: { borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 20, fontSize: 16, textAlign: 'center' },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  modalButton: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
});
