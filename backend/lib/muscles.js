// Muscle groups used by the muscle recovery map. The client draws exactly these ids.
const MUSCLE_GROUPS = [
  'chest', 'shoulders', 'traps', 'biceps', 'triceps', 'forearms', 'abs',
  'obliques', 'lats', 'lowerBack', 'glutes', 'quads', 'hamstrings', 'calves'
];
const VALID = new Set(MUSCLE_GROUPS);

const LEGS = ['quads', 'hamstrings', 'glutes', 'calves'];

// Workout / challenge name -> muscle groups. Used when a client doesn't send
// muscle_groups (plan days, challenges, records saved before this feature).
const NAME_RULES = [
  [/chest\s*(and|&)\s*back/, ['chest', 'lats', 'traps']],
  [/push/, ['chest', 'shoulders', 'triceps']],
  [/pull/, ['lats', 'traps', 'biceps', 'forearms', 'lowerBack']],
  [/upper/, ['chest', 'lats', 'shoulders', 'biceps', 'triceps']],
  [/full\s*body/, ['chest', 'lats', 'shoulders', 'abs', ...LEGS]],
  [/swim/, ['lats', 'shoulders', 'triceps', 'chest', 'quads']],
  [/plank|core|\babs\b/, ['abs', 'obliques', 'lowerBack', 'shoulders']],
  [/cycl|bike/, ['quads', 'glutes', 'calves', 'hamstrings']],
  [/sprint|run/, LEGS],
  [/lower|leg|squat/, LEGS],
  [/arm/, ['biceps', 'triceps', 'forearms']],
  [/shoulder/, ['shoulders', 'traps']],
  [/chest/, ['chest', 'triceps']],
  [/back/, ['lats', 'traps', 'lowerBack']]
];

function groupsForName(name) {
  const t = String(name || '').toLowerCase();
  for (const [re, groups] of NAME_RULES) if (re.test(t)) return [...groups];
  return [];
}

// Stand-alone cardio sessions. These count toward the streak on their own.
function isCardio(name) {
  return /\b(swim|sprint|run|jog|cycl|bike|row|cardio)/i.test(String(name || ''));
}

// Keeps valid ids only, deduped. Returns [] for anything that isn't an array.
function cleanGroups(input) {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((g) => typeof g === 'string' && VALID.has(g)))];
}

module.exports = { MUSCLE_GROUPS, groupsForName, cleanGroups, isCardio };
