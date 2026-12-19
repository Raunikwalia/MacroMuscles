import { localDay } from '../api/profile';

export const MUSCLE_GROUPS = [
  'chest', 'shoulders', 'traps', 'biceps', 'triceps', 'forearms', 'abs',
  'obliques', 'lats', 'lowerBack', 'glutes', 'quads', 'hamstrings', 'calves',
];

// Exercise `muscle` tags used in the workout screens -> map groups.
const TAG_TO_GROUPS = {
  chest: ['chest'],
  back: ['lats', 'traps'],
  lats: ['lats'],
  traps: ['traps'],
  shoulders: ['shoulders'],
  biceps: ['biceps', 'forearms'],
  triceps: ['triceps'],
  forearms: ['forearms'],
  abs: ['abs'],
  core: ['abs', 'obliques'],
  obliques: ['obliques'],
  lowerback: ['lowerBack'],
  glutes: ['glutes'],
  quads: ['quads'],
  hamstrings: ['hamstrings'],
  calves: ['calves'],
  legs: ['quads', 'hamstrings', 'glutes', 'calves'],
};

export function groupsFromExercises(exercises = []) {
  const groups = new Set();
  exercises.forEach((ex) => {
    const done = !ex.sets || ex.sets.some((s) => s.completed);
    if (!done) return;
    (TAG_TO_GROUPS[String(ex.muscle || '').toLowerCase()] || []).forEach((g) => groups.add(g));
  });
  return [...groups];
}

// The backend fills in muscle_groups for every session (see backend/lib/muscles.js).
export function groupsForRecord(record) {
  return Array.isArray(record.muscle_groups) ? record.muscle_groups : [];
}

function dayNumber(dayString) {
  const [y, m, d] = dayString.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

// Returns { muscle: daysSinceLastTrained } (0 = today), using the phone's local calendar days.
export function computeRecovery(records = [], now = new Date()) {
  const today = dayNumber(localDay(now));
  const result = {};
  records.forEach((r) => {
    const when = r.completed_at || r.createdAt;
    if (!when) return;
    const days = today - dayNumber(localDay(new Date(when)));
    if (days < 0) return;
    groupsForRecord(r).forEach((g) => {
      if (result[g] === undefined || days < result[g]) result[g] = days;
    });
  });
  return result;
}

export const RECOVERY_OPTIONS = [
  { days: 2, label: 'Fast', description: '2 days' },
  { days: 3, label: 'Standard', description: '3 days' },
  { days: 4, label: 'Slow', description: '4 days' },
];

export const RECOVERY_LEVELS = [
  { key: 'sore', label: 'Sore', color: '#ef4444' },
  { key: 'recovering', label: 'Recovering', color: '#f97316' },
  { key: 'almost', label: 'Almost ready', color: '#facc15' },
];

const [SORE, RECOVERING, ALMOST] = RECOVERY_LEVELS;

// Trained today = sore (red). The last day before full recovery = almost ready (yellow).
// Any days in between = recovering (orange). With the standard 3 days that is
// red -> orange -> yellow -> ready.
export function recoveryLevel(days, recoveryDays = 3) {
  if (days === undefined || days === null || days >= recoveryDays) return null;
  if (days === 0) return SORE;
  if (days === recoveryDays - 1) return ALMOST;
  return RECOVERING;
}

export function describeDays(days) {
  if (days === 0) return 'trained today';
  if (days === 1) return 'trained yesterday';
  return `trained ${days} days ago`;
}
