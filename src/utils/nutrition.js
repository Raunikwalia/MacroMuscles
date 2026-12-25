// Shared nutrition math for the Diet tab.

export const MEALS = [
  { id: 'breakfast', name: 'Breakfast', icon: 'sunny-outline' },
  { id: 'lunch', name: 'Lunch', icon: 'restaurant-outline' },
  { id: 'dinner', name: 'Dinner', icon: 'moon-outline' },
  { id: 'snacks', name: 'Snacks', icon: 'nutrition-outline' },
];

export const MACRO_COLORS = {
  protein: '#ff6b6b',
  carbs: '#f6b93b',
  fat: '#4dabf7',
};

export const STATUS_COLORS = {
  none: '#777777',
  under: '#f6b93b',
  good: '#44bd32',
  over: '#E53935',
};

// What the user wants to do with their weight. Stored as the active goal's goal_type.
export const GOAL_MODES = [
  { id: 'cut', name: 'Cut', icon: 'trending-down', goalType: 'decrease_weight', blurb: 'Lose fat, keep muscle' },
  { id: 'maintain', name: 'Maintain', icon: 'swap-horizontal', goalType: 'maintain_health', blurb: 'Stay where you are' },
  { id: 'bulk', name: 'Bulk', icon: 'trending-up', goalType: 'increase_muscle', blurb: 'Build muscle' },
];

// How the user eats. Stored in the profile's diet_preference (standard is saved as the
// matching legacy value: weight_loss / maintenance / muscle_gain).
export const DIET_STYLES = [
  { id: 'standard', name: 'Standard', icon: 'restaurant-outline' },
  { id: 'vegetarian', name: 'Vegetarian', icon: 'egg-outline' },
  { id: 'vegan', name: 'Vegan', icon: 'leaf-outline' },
  { id: 'keto', name: 'Keto', icon: 'flame-outline' },
];

export const modeById = (id) => GOAL_MODES.find((m) => m.id === id) || GOAL_MODES[1];

export function modeFromGoalType(goalType) {
  return (GOAL_MODES.find((m) => m.goalType === goalType) || GOAL_MODES[1]).id;
}

// Older accounts saved only a diet_preference such as 'weight_loss'
export function modeFromPreference(pref) {
  if (pref === 'weight_loss') return 'cut';
  if (pref === 'muscle_gain') return 'bulk';
  return 'maintain';
}

export function styleFromPreference(pref) {
  return ['vegan', 'vegetarian', 'keto'].includes(pref) ? pref : 'standard';
}

export function preferenceFor(style, mode) {
  if (style !== 'standard') return style;
  return { cut: 'weight_loss', maintain: 'maintenance', bulk: 'muscle_gain' }[mode] || 'maintenance';
}

// Which set of recommended meals to show
export function mealPlanKey(style, mode) {
  if (style !== 'standard') return style;
  return { cut: 'weight_loss', maintain: 'maintenance', bulk: 'muscle_gain' }[mode] || 'maintenance';
}

const PROTEIN_PER_KG = { cut: 2.2, maintain: 1.8, bulk: 2.0 };

// Daily calories from body weight: about 33 kcal per kg to maintain (moderately active),
// 500 less to cut, 300 more to bulk. Without a weight, a general 1900/2100/2500.
export function suggestedCalories(weightKg, mode) {
  const kg = Number(weightKg);
  if (!kg || kg < 30) return { cut: 1900, maintain: 2100, bulk: 2500 }[mode] || 2100;
  const maintenance = kg * 33;
  const value = mode === 'cut' ? maintenance - 500 : mode === 'bulk' ? maintenance + 300 : maintenance;
  return Math.max(1200, Math.round(value / 50) * 50);
}

// Grams per day. Protein comes from body weight (capped at 40% of calories),
// fat is 25% of calories (70% on keto) and carbs fill the rest (about 5% on keto).
export function macroTargets(calories, { weightKg, mode = 'maintain', style = 'standard' } = {}) {
  const kcal = Number(calories) || 2000;
  const kg = Number(weightKg);
  const proteinFromWeight = kg && kg >= 30 ? kg * (PROTEIN_PER_KG[mode] || 1.8) : (kcal * 0.25) / 4;
  const protein = Math.min(proteinFromWeight, (kcal * 0.4) / 4);
  if (style === 'keto') {
    const carbs = (kcal * 0.05) / 4;
    const fat = Math.max(0, (kcal - protein * 4 - carbs * 4) / 9);
    return { protein: Math.round(protein), carbs: Math.round(carbs), fat: Math.round(fat) };
  }
  const fat = (kcal * 0.25) / 9;
  const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
  return { protein: Math.round(protein), carbs: Math.round(carbs), fat: Math.round(fat) };
}

// Share of calories from each macro, for the split bar
export function macroShares(targets) {
  const kcal = targets.protein * 4 + targets.carbs * 4 + targets.fat * 9 || 1;
  return {
    protein: (targets.protein * 4) / kcal,
    carbs: (targets.carbs * 4) / kcal,
    fat: (targets.fat * 9) / kcal,
  };
}

// How a day's calories compare with the target
export function calorieStatus(consumed, target) {
  if (!consumed || !target) return 'none';
  const ratio = consumed / target;
  if (ratio < 0.9) return 'under';
  if (ratio <= 1.1) return 'good';
  return 'over';
}

export const STATUS_LABELS = {
  none: 'Nothing logged',
  under: 'Keep going',
  good: 'On target',
  over: 'Over target',
};

// Protein: more is fine. Carbs and fat: aim to land close to the target.
export function macroStatus(key, intake, target) {
  if (!intake || !target) return 'none';
  const ratio = intake / target;
  if (key === 'protein') return ratio >= 0.9 ? 'good' : 'under';
  if (ratio < 0.8) return 'under';
  if (ratio <= 1.1) return 'good';
  return 'over';
}

// Days in a row on target, counting back from today (today only counts once it's on target)
export function onTargetStreak(days, today) {
  const sorted = [...days].sort((a, b) => (a.date < b.date ? 1 : -1));
  let streak = 0;
  for (const day of sorted) {
    if (day.date > today) continue;
    const good = calorieStatus(day.calories, day.target) === 'good';
    if (day.date === today && !good) continue;
    if (!good) break;
    streak += 1;
  }
  return streak;
}

// 'YYYY-MM-DD' helpers that work on local calendar days
export function shiftDay(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export function dayLabel(day, today) {
  if (day === today) return 'Today';
  if (day === shiftDay(today, -1)) return 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function shortDate(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function weekdayLetter(day) {
  const [y, m, d] = day.split('-').map(Number);
  return ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(y, m - 1, d).getDay()];
}

export const formatNumber = (n) => Math.round(Number(n) || 0).toLocaleString();
