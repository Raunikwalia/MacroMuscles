import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, ScrollView, Image, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MEALS, MACRO_COLORS } from '../../utils/nutrition';

const EMPTY = { name: '', calories: '', protein: '', carbs: '', fat: '' };

const toNum = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

// Bottom sheet for logging a food: name, calories and (optional) protein / carbs / fat.
// Calories fill in from the macros when left empty. Recent foods and plan meals fill the form in one tap.
export default function LogFoodSheet({ visible, onClose, onSubmit, initialMeal = 'breakfast', recent = [], suggestions = {}, dateLabel, colors }) {
  const [meal, setMeal] = useState(initialMeal);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setMeal(initialMeal);
      setForm(EMPTY);
      setError('');
    }
  }, [visible, initialMeal]);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const fill = (food) => setForm({
    name: food.name,
    calories: String(food.calories ?? ''),
    protein: food.protein ? String(food.protein) : '',
    carbs: food.carbs ? String(food.carbs) : '',
    fat: food.fat ? String(food.fat) : '',
  });

  const protein = toNum(form.protein) || 0;
  const carbs = toNum(form.carbs) || 0;
  const fat = toNum(form.fat) || 0;
  const fromMacros = Math.round(protein * 4 + carbs * 4 + fat * 9);
  const calories = form.calories.trim() ? toNum(form.calories) : fromMacros || null;

  const submit = async () => {
    if (!form.name.trim()) return setError('Add a name for this food.');
    if (calories === null) return setError('Add the calories, or the protein, carbs and fat.');
    if ([form.protein, form.carbs, form.fat].some((v) => v.trim() && toNum(v) === null)) {
      return setError('Protein, carbs and fat must be numbers.');
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({ meal, name: form.name.trim(), calories, protein, carbs, fat });
      onClose();
    } catch (e) {
      setError(e?.message || 'Could not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const planMeals = suggestions[meal] || [];
  const inputStyle = [styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text, borderColor: colors.border }];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.grabber, { backgroundColor: colors.surfaceTertiary }]} />
          <View style={styles.titleRow}>
            <View>
              <Text style={[styles.title, { color: colors.text }]}>Log food</Text>
              {dateLabel ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{dateLabel}</Text> : null}
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.mealRow}>
              {MEALS.map((m) => {
                const active = m.id === meal;
                return (
                  <TouchableOpacity
                    key={m.id}
                    onPress={() => setMeal(m.id)}
                    style={[styles.mealChip, { backgroundColor: active ? colors.primary : colors.surfaceSecondary }]}
                  >
                    <Text style={[styles.mealChipText, { color: active ? '#fff' : colors.textSecondary }]}>{m.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Food</Text>
            <TextInput
              value={form.name}
              onChangeText={set('name')}
              placeholder="e.g. Chicken breast with rice"
              placeholderTextColor={colors.inputPlaceholder}
              style={inputStyle}
              maxLength={100}
              returnKeyType="next"
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>Calories</Text>
            <TextInput
              value={form.calories}
              onChangeText={set('calories')}
              placeholder={fromMacros ? `${fromMacros} (from macros)` : 'kcal'}
              placeholderTextColor={colors.inputPlaceholder}
              style={inputStyle}
              keyboardType="decimal-pad"
              maxLength={6}
            />

            <View style={styles.macroRow}>
              {[['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']].map(([key, label]) => (
                <View key={key} style={{ flex: 1 }}>
                  <View style={styles.macroLabelRow}>
                    <View style={[styles.macroDot, { backgroundColor: MACRO_COLORS[key] }]} />
                    <Text style={[styles.label, styles.macroLabel, { color: colors.textSecondary }]}>{label} (g)</Text>
                  </View>
                  <TextInput
                    value={form[key]}
                    onChangeText={set(key)}
                    placeholder="0"
                    placeholderTextColor={colors.inputPlaceholder}
                    style={inputStyle}
                    keyboardType="decimal-pad"
                    maxLength={5}
                  />
                </View>
              ))}
            </View>

            {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.submit, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
              onPress={submit}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#fff" /> : (
                <Text style={styles.submitText}>
                  Add to {MEALS.find((m) => m.id === meal)?.name}{calories ? ` · ${Math.round(calories)} kcal` : ''}
                </Text>
              )}
            </TouchableOpacity>

            {recent.length > 0 && (
              <>
                <Text style={[styles.section, { color: colors.text }]}>Recent</Text>
                <View style={styles.chipWrap}>
                  {recent.map((food) => (
                    <TouchableOpacity
                      key={food.name}
                      onPress={() => fill(food)}
                      style={[styles.recentChip, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
                    >
                      <Text style={[styles.recentName, { color: colors.text }]} numberOfLines={1}>{food.name}</Text>
                      <Text style={[styles.recentKcal, { color: colors.textSecondary }]}>{Math.round(food.calories)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {planMeals.length > 0 && (
              <>
                <Text style={[styles.section, { color: colors.text }]}>From your plan</Text>
                {planMeals.map((food) => (
                  <TouchableOpacity key={food.name} onPress={() => fill(food)} style={styles.planRow}>
                    <Image source={food.image} style={styles.planImage} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.planName, { color: colors.text }]} numberOfLines={1}>{food.name}</Text>
                      <Text style={[styles.planMacros, { color: colors.textSecondary }]}>
                        P {food.protein}g · C {food.carbs}g · F {food.fat}g
                      </Text>
                    </View>
                    <Text style={[styles.planKcal, { color: colors.text }]}>{food.calories}</Text>
                  </TouchableOpacity>
                ))}
              </>
            )}
            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, maxHeight: '90%' },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 2 },
  mealRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  mealChip: { flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center' },
  mealChipText: { fontSize: 13, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 10 },
  macroRow: { flexDirection: 'row', gap: 10 },
  macroLabelRow: { flexDirection: 'row', alignItems: 'center' },
  macroDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5, marginBottom: 2 },
  macroLabel: { textTransform: 'none' },
  error: { fontSize: 13, marginBottom: 8 },
  submit: { borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginTop: 22, marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recentChip: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 7, maxWidth: '100%' },
  recentName: { fontSize: 13, fontWeight: '600', maxWidth: 180 },
  recentKcal: { fontSize: 12, marginLeft: 6 },
  planRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  planImage: { width: 48, height: 48, borderRadius: 24, marginRight: 12 },
  planName: { fontSize: 14, fontWeight: '700' },
  planMacros: { fontSize: 12, marginTop: 2 },
  planKcal: { fontSize: 14, fontWeight: '700', marginLeft: 8 },
});
