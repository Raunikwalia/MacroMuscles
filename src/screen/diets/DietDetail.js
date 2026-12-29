import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import HealthDisclaimer from '../../components/HealthDisclaimer';
import { useTheme } from '../../theme/ThemeContext';

const MEAL_ICONS = { Breakfast: 'sunny-outline', Lunch: 'restaurant-outline', Dinner: 'moon-outline', Snacks: 'nutrition-outline' };

export default function DietDetail({ route }) {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { diet } = route.params;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.background} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.back, { backgroundColor: colors.surfaceSecondary }]}
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>

        <View style={[styles.hero, { backgroundColor: diet.color + '1f', borderColor: diet.color + '55' }]}>
          <View style={[styles.heroIcon, { backgroundColor: diet.color }]}>
            <Ionicons name={diet.icon} size={28} color="#fff" />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>{diet.name}</Text>
          <Text style={[styles.description, { color: colors.textSecondary }]}>{diet.description}</Text>
          <View style={styles.tags}>
            {diet.features.map((f) => (
              <View key={f} style={[styles.tag, { backgroundColor: colors.surface }]}>
                <Ionicons name="checkmark-circle" size={14} color={diet.color} />
                <Text style={[styles.tagText, { color: colors.text }]}>{f}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>A day on this plan</Text>
        {Object.entries(diet.meals).map(([meal, items]) => (
          <View key={meal} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.mealHeader}>
              <View style={[styles.mealIcon, { backgroundColor: colors.surfaceSecondary }]}>
                <Ionicons name={MEAL_ICONS[meal] || 'restaurant-outline'} size={18} color={diet.color} />
              </View>
              <Text style={[styles.mealTitle, { color: colors.text }]}>{meal}</Text>
            </View>
            {items.map((food, i) => (
              <View key={food} style={[styles.foodRow, { borderTopColor: colors.border }, i === 0 && styles.firstFood]}>
                <View style={[styles.bullet, { backgroundColor: diet.color }]} />
                <Text style={[styles.foodText, { color: colors.text }]}>{food}</Text>
              </View>
            ))}
          </View>
        ))}

        <HealthDisclaimer color={colors.textTertiary} style={{ marginTop: 8 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 40 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  hero: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, padding: 22 },
  heroIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  description: { fontSize: 15, marginTop: 6, lineHeight: 21 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  tag: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  tagText: { fontSize: 12, fontWeight: '700', marginLeft: 5 },
  sectionTitle: { fontSize: 19, fontWeight: '800', marginTop: 26, marginBottom: 12 },
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 16, marginBottom: 12 },
  mealHeader: { flexDirection: 'row', alignItems: 'center' },
  mealIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  mealTitle: { fontSize: 16, fontWeight: '800' },
  foodRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  firstFood: { marginTop: 10 },
  bullet: { width: 6, height: 6, borderRadius: 3, marginRight: 12 },
  foodText: { fontSize: 15, flex: 1 },
});
