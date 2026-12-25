// Guided follow-along workouts ("Explore workouts" on the Workout tab).
//
// Each exercise is a timed interval. `muscles` lists the primary muscle groups it works,
// using the same ids as the muscle recovery map (see utils/muscleRecovery MUSCLE_GROUPS).
// When a session is finished, the muscles of the exercises the user actually did are saved
// with the workout, so the body map and the streak update like any other workout.
//
// perSide: true runs the exercise once for each side (sideSecs each).
// met: rough MET value (Compendium of Physical Activities) used for the calorie estimate.
// recovery: false means the session still counts toward the streak but doesn't mark
// muscles as worked (stretching shouldn't show muscles as "sore").

export const PROGRAM_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'pilates', label: 'Pilates' },
  { id: 'strength', label: 'Strength' },
  { id: 'hiit', label: 'HIIT' },
  { id: 'core', label: 'Core' },
  { id: 'mobility', label: 'Yoga & Mobility' },
];

export const PROGRAMS = [
  {
    id: 'mat_pilates',
    title: 'Mat Pilates',
    category: 'pilates',
    icon: 'body-outline',
    color: '#ec4899',
    level: 'Beginner',
    equipment: 'Mat',
    met: 3.0,
    rounds: 1,
    work: 45,
    rest: 15,
    summary: 'The classic Pilates mat sequence. Slow, controlled moves for a strong core, a mobile spine and better posture.',
    exercises: [
      { name: 'The Hundred', secs: 60, muscles: ['abs'], cue: 'Head and shoulders up, legs in tabletop. Pump straight arms: breathe in for 5 pumps, out for 5.' },
      { name: 'Roll-Up', muscles: ['abs'], cue: 'Peel up one vertebra at a time, reach past your toes, then roll back down slowly.' },
      { name: 'Single-Leg Circles', perSide: true, sideSecs: 30, muscles: ['abs', 'quads'], cue: 'One leg to the ceiling. Draw small circles from the hip while your pelvis stays still.' },
      { name: 'Rolling Like a Ball', muscles: ['abs'], cue: 'Hug your shins, round your back and roll to your shoulder blades and back up. Balance at the top.' },
      { name: 'Single-Leg Stretch', muscles: ['abs', 'obliques'], cue: 'Head up. Pull one knee in while the other leg extends, then switch in rhythm.' },
      { name: 'Double-Leg Stretch', muscles: ['abs'], cue: 'Reach arms and legs out long together, then circle the arms and hug the knees back in.' },
      { name: 'Criss-Cross', muscles: ['obliques', 'abs'], cue: 'Hands behind your head. Rotate your ribs toward the bent knee as the other leg extends.' },
      { name: 'Spine Stretch Forward', muscles: [], cue: 'Sit tall, legs wide. Round forward from the top of the head, then stack back up.' },
      { name: 'Swan', muscles: ['lowerBack', 'glutes'], cue: 'Lie face down, hands under shoulders. Lift your chest by lengthening the spine, not pushing.' },
      { name: 'Side Kick Series', perSide: true, sideSecs: 40, muscles: ['glutes', 'obliques'], cue: 'Lie on your side. Kick the top leg forward twice, then sweep it back. Keep the waist lifted.' },
      { name: 'Swimming', muscles: ['lowerBack', 'glutes', 'shoulders'], cue: 'Face down, arms and legs long and lifted. Flutter opposite arm and leg quickly.' },
      { name: 'Teaser', muscles: ['abs'], cue: 'Roll up to a V-sit with arms reaching toward your toes. Hold, then roll down with control.' },
    ],
  },
  {
    id: 'wall_pilates',
    title: 'Wall Pilates',
    category: 'pilates',
    icon: 'albums-outline',
    color: '#a855f7',
    level: 'Beginner',
    equipment: 'Wall + mat',
    met: 3.0,
    rounds: 1,
    work: 45,
    rest: 15,
    summary: 'Pilates using a wall for support and resistance. Great for glutes, legs and core with low impact on the joints.',
    exercises: [
      { name: 'Wall Roll-Down', muscles: ['abs'], cue: 'Back against the wall. Nod your chin and peel off the wall one vertebra at a time, then restack.' },
      { name: 'Wall Sit with Arm Reach', muscles: ['quads', 'glutes'], cue: 'Slide down until knees are at 90°. Reach arms overhead and keep your low back on the wall.' },
      { name: 'Wall Bridge', muscles: ['glutes', 'hamstrings'], cue: 'Lie down with feet flat on the wall, knees at 90°. Press through your heels to lift your hips.' },
      { name: 'Wall Bridge Marches', muscles: ['glutes', 'hamstrings', 'abs'], cue: 'Hold the bridge and lift one foot off the wall at a time without dropping your hips.' },
      { name: 'Wall Push-Up', muscles: ['chest', 'triceps', 'shoulders'], cue: 'Hands on the wall at shoulder height. Lower your chest to the wall with elbows at 45°, press away.' },
      { name: 'Wall Dead Bug', muscles: ['abs'], cue: 'Lie with your head near the wall and press both hands into it. Lower opposite legs slowly.' },
      { name: 'Side-Lying Leg Lifts', perSide: true, sideSecs: 30, muscles: ['glutes', 'obliques'], cue: 'Lie on your side with your back to the wall. Slide the top heel up the wall and lower it slowly.' },
      { name: 'Standing Glute Kickback', perSide: true, sideSecs: 30, muscles: ['glutes', 'hamstrings'], cue: 'Hands on the wall, slight hinge. Kick one leg straight back and squeeze the glute at the top.' },
      { name: 'Elevated Wall Plank', secs: 30, muscles: ['abs', 'shoulders'], cue: 'Hands on the floor, feet up on the wall. Hold a straight line from head to heels.' },
      { name: 'Wall Calf Raises', muscles: ['calves'], cue: 'Fingertips on the wall. Rise onto the balls of your feet, pause, lower slowly.' },
    ],
  },
  {
    id: 'calisthenics',
    title: 'Calisthenics Basics',
    category: 'strength',
    icon: 'barbell-outline',
    color: '#E53935',
    level: 'Beginner',
    equipment: 'Bodyweight + chair',
    met: 5.0,
    rounds: 2,
    work: 40,
    rest: 20,
    summary: 'The foundational bodyweight moves: push, squat, lunge, dip and hold. A full-body strength circuit, done twice.',
    exercises: [
      { name: 'Push-Ups', muscles: ['chest', 'triceps', 'shoulders'], cue: 'Hands under shoulders, body in one line. Lower until your chest is just above the floor. Drop to knees if needed.' },
      { name: 'Bodyweight Squats', muscles: ['quads', 'glutes'], cue: 'Feet shoulder-width. Sit back and down until thighs are parallel, chest up, knees tracking over toes.' },
      { name: 'Chair Dips', muscles: ['triceps', 'chest'], cue: 'Hands on the edge of a sturdy chair. Bend elbows straight back to 90°, then press up.' },
      { name: 'Reverse Lunges', muscles: ['quads', 'glutes', 'hamstrings'], cue: 'Step back and lower until both knees are at 90°. Drive through the front heel. Alternate legs.' },
      { name: 'Pike Push-Ups', muscles: ['shoulders', 'triceps'], cue: 'Hips high in an upside-down V. Bend elbows to bring the top of your head toward the floor.' },
      { name: 'Superman Hold', muscles: ['lowerBack', 'glutes'], cue: 'Face down. Lift arms, chest and legs off the floor and hold. Look down to keep your neck long.' },
      { name: 'Forearm Plank', muscles: ['abs', 'shoulders'], cue: 'Elbows under shoulders. Squeeze glutes and brace your abs. Don\u2019t let your hips sag.' },
      { name: 'Glute Bridge', muscles: ['glutes', 'hamstrings'], cue: 'Lie down, feet flat. Drive hips up until knees, hips and shoulders line up. Squeeze at the top.' },
    ],
  },
  {
    id: 'upper_home',
    title: 'Upper Body at Home',
    category: 'strength',
    icon: 'fitness-outline',
    color: '#3b82f6',
    level: 'Intermediate',
    equipment: 'Bodyweight + chair',
    met: 5.0,
    rounds: 2,
    work: 40,
    rest: 20,
    summary: 'Push-up variations, dips and back work for chest, shoulders, arms and upper back. No weights needed.',
    exercises: [
      { name: 'Inchworms', muscles: ['shoulders', 'hamstrings', 'abs'], cue: 'Fold forward, walk your hands out to a plank, then walk them back in and stand up.' },
      { name: 'Push-Ups', muscles: ['chest', 'triceps', 'shoulders'], cue: 'Body in one line, elbows at about 45°. Full range: chest close to the floor.' },
      { name: 'Wide Push-Ups', muscles: ['chest', 'shoulders'], cue: 'Hands wider than shoulders. Lower slowly to stretch the chest, press back up.' },
      { name: 'Diamond Push-Ups', muscles: ['triceps', 'chest'], cue: 'Index fingers and thumbs touching under your chest. Keep elbows close to your sides.' },
      { name: 'Pike Push-Ups', muscles: ['shoulders', 'triceps'], cue: 'Hips high. Lower the top of your head toward the floor between your hands.' },
      { name: 'Chair Dips', muscles: ['triceps'], cue: 'Shoulders down and back. Lower to 90° at the elbows, press up without locking out hard.' },
      { name: 'Plank Shoulder Taps', muscles: ['abs', 'shoulders'], cue: 'High plank, feet wide. Tap the opposite shoulder while keeping your hips still.' },
      { name: 'Prone Y-T Raises', muscles: ['traps', 'shoulders'], cue: 'Face down. Lift straight arms into a Y, lower, then into a T. Squeeze your shoulder blades.' },
      { name: 'Superman Pulls', muscles: ['lats', 'lowerBack'], cue: 'Face down, arms overhead. Lift your chest and pull your elbows down to your ribs, then reach out again.' },
    ],
  },
  {
    id: 'glutes_legs',
    title: 'Glutes & Legs',
    category: 'strength',
    icon: 'walk-outline',
    color: '#10b981',
    level: 'Beginner',
    equipment: 'Bodyweight',
    met: 5.0,
    rounds: 2,
    work: 45,
    rest: 15,
    summary: 'A lower-body burner built around bridges, squats and lunges to build glutes, quads and hamstrings.',
    exercises: [
      { name: 'Glute Bridge', muscles: ['glutes', 'hamstrings'], cue: 'Drive through your heels, ribs down. Pause and squeeze for a second at the top.' },
      { name: 'Sumo Squats', muscles: ['quads', 'glutes'], cue: 'Wide stance, toes turned out. Sit straight down and push your knees out.' },
      { name: 'Reverse Lunges', muscles: ['quads', 'glutes', 'hamstrings'], cue: 'Step back, lower with control, drive up through the front heel. Alternate legs.' },
      { name: 'Donkey Kicks', perSide: true, sideSecs: 30, muscles: ['glutes'], cue: 'On all fours. Keep the knee bent and press the foot up toward the ceiling. No arching.' },
      { name: 'Fire Hydrants', perSide: true, sideSecs: 30, muscles: ['glutes'], cue: 'On all fours. Lift a bent knee out to the side to hip height, keeping the hips level.' },
      { name: 'Curtsy Lunges', muscles: ['glutes', 'quads'], cue: 'Step one leg behind and across, lower, then return. Alternate sides.' },
      { name: 'Single-Leg Glute Bridge', perSide: true, sideSecs: 30, muscles: ['glutes', 'hamstrings'], cue: 'One foot down, other leg straight. Lift your hips without letting them tilt.' },
      { name: 'Wall Sit', muscles: ['quads'], cue: 'Back on a wall, knees at 90° over your ankles. Hold and breathe.' },
      { name: 'Calf Raises', muscles: ['calves'], cue: 'Rise high onto the balls of your feet, pause, and lower slowly.' },
    ],
  },
  {
    id: 'hiit_burn',
    title: 'HIIT Cardio Burn',
    category: 'hiit',
    icon: 'flame-outline',
    color: '#f97316',
    level: 'Intermediate',
    equipment: 'No equipment',
    met: 8.0,
    rounds: 3,
    work: 40,
    rest: 20,
    summary: 'High-intensity intervals: 40 seconds hard, 20 seconds rest, three rounds. Gets your heart rate up fast.',
    exercises: [
      { name: 'Jumping Jacks', muscles: ['calves', 'shoulders'], cue: 'Jump feet wide while arms go overhead, then back together. Stay light on your toes.' },
      { name: 'High Knees', muscles: ['quads', 'calves', 'abs'], cue: 'Run in place, driving knees to hip height. Pump your arms.' },
      { name: 'Squat Jumps', muscles: ['quads', 'glutes', 'calves'], cue: 'Squat down, then explode up. Land softly and sink straight into the next rep.' },
      { name: 'Mountain Climbers', muscles: ['abs', 'shoulders', 'quads'], cue: 'High plank. Drive knees toward your chest one at a time, fast, hips low.' },
      { name: 'Burpees', muscles: ['chest', 'quads', 'shoulders'], cue: 'Squat, hands down, jump feet back to a plank, jump them in, jump up. Step instead of jumping to make it easier.' },
      { name: 'Skater Hops', muscles: ['glutes', 'quads'], cue: 'Leap side to side, landing on one leg with the other sweeping behind you.' },
    ],
  },
  {
    id: 'core_crusher',
    title: 'Core Crusher',
    category: 'core',
    icon: 'radio-button-on-outline',
    color: '#eab308',
    level: 'Beginner',
    equipment: 'Mat',
    met: 3.8,
    rounds: 2,
    work: 40,
    rest: 15,
    summary: 'Abs, obliques and lower back: anti-extension, rotation and holds for a stronger, more stable midsection.',
    exercises: [
      { name: 'Dead Bug', muscles: ['abs'], cue: 'Low back pressed down. Lower opposite arm and leg slowly, then switch.' },
      { name: 'Bicycle Crunches', muscles: ['abs', 'obliques'], cue: 'Bring one elbow toward the opposite knee as the other leg extends. Slow and controlled.' },
      { name: 'Forearm Plank', muscles: ['abs', 'shoulders'], cue: 'Straight line from head to heels. Brace as if about to be poked in the stomach.' },
      { name: 'Side Plank', perSide: true, sideSecs: 30, muscles: ['obliques'], cue: 'Elbow under shoulder, hips stacked and lifted. Drop the bottom knee to make it easier.' },
      { name: 'Russian Twists', muscles: ['obliques'], cue: 'Lean back slightly with your chest up. Rotate your ribs side to side, not just your arms.' },
      { name: 'Lying Leg Raises', muscles: ['abs'], cue: 'Hands under your hips. Lower straight legs slowly without your back arching.' },
      { name: 'Bird Dog', muscles: ['lowerBack', 'glutes'], cue: 'On all fours. Reach opposite arm and leg long, pause, return. Keep your hips square.' },
      { name: 'Hollow Body Hold', secs: 30, muscles: ['abs'], cue: 'Arms overhead, legs low, low back glued to the floor. Bend your knees to make it easier.' },
    ],
  },
  {
    id: 'yoga_flow',
    title: 'Yoga Flow',
    category: 'mobility',
    icon: 'leaf-outline',
    color: '#14b8a6',
    level: 'Beginner',
    equipment: 'Mat',
    met: 2.5,
    rounds: 1,
    work: 45,
    rest: 5,
    summary: 'A gentle flow of standing and floor poses that builds strength and balance while opening the hips and spine.',
    exercises: [
      { name: 'Child\u2019s Pose', muscles: [], cue: 'Knees wide, big toes together. Sink your hips back and reach your arms forward. Breathe slowly.' },
      { name: 'Cat-Cow', muscles: [], cue: 'On all fours. Breathe in to arch and look up, breathe out to round your spine.' },
      { name: 'Downward Dog', muscles: ['shoulders', 'hamstrings'], cue: 'Hips high, press the floor away. Pedal your heels to loosen the calves.' },
      { name: 'Low Lunge', perSide: true, sideSecs: 30, muscles: ['quads', 'glutes'], cue: 'Back knee down, front knee over the ankle. Sink your hips forward and lift your arms.' },
      { name: 'Warrior II', perSide: true, sideSecs: 30, muscles: ['quads', 'glutes', 'shoulders'], cue: 'Wide stance, front knee bent over the ankle, arms long. Gaze over your front hand.' },
      { name: 'Triangle Pose', perSide: true, sideSecs: 30, muscles: ['obliques', 'hamstrings'], cue: 'Straight front leg. Reach forward, then tip your hand down to your shin with the top arm up.' },
      { name: 'Chair Pose', muscles: ['quads', 'glutes'], cue: 'Sit back as if into a chair, arms overhead, weight in your heels.' },
      { name: 'Plank to Cobra', muscles: ['abs', 'lowerBack'], cue: 'Hold a plank, lower down with control, then press your chest up into cobra.' },
      { name: 'Bridge Pose', muscles: ['glutes', 'hamstrings'], cue: 'Feet hip-width. Lift your hips and roll your shoulders under. Breathe into your chest.' },
      { name: 'Supine Twist', perSide: true, sideSecs: 30, muscles: [], cue: 'On your back, drop both knees to one side, arms out wide. Let your shoulders stay heavy.' },
      { name: 'Savasana', secs: 60, muscles: [], cue: 'Lie still, palms up. Let your breath return to normal and relax every muscle.' },
    ],
  },
  {
    id: 'mobility',
    title: 'Mobility & Stretch',
    category: 'mobility',
    icon: 'sync-outline',
    color: '#64748b',
    level: 'All levels',
    equipment: 'Mat',
    met: 2.3,
    rounds: 1,
    work: 40,
    rest: 5,
    recovery: false,
    summary: 'A full-body stretch for rest days or after training. Counts toward your streak but doesn\u2019t mark muscles as worked.',
    exercises: [
      { name: 'Neck Rolls', muscles: ['traps'], cue: 'Slowly roll your head in half circles, ear to chest to ear. No full circles backward.' },
      { name: 'Arm Circles', muscles: ['shoulders'], cue: 'Arms out to the sides. Small circles growing bigger, then reverse.' },
      { name: 'Cat-Cow', muscles: ['lowerBack'], cue: 'Move with your breath: arch on the inhale, round on the exhale.' },
      { name: 'World\u2019s Greatest Stretch', perSide: true, sideSecs: 40, muscles: ['quads', 'hamstrings'], cue: 'Lunge forward, place the inside hand down, rotate and reach the other arm to the ceiling.' },
      { name: 'Hip Flexor Stretch', perSide: true, sideSecs: 30, muscles: ['quads'], cue: 'Half-kneel. Tuck your pelvis and shift forward until you feel the front of your hip stretch.' },
      { name: 'Hamstring Stretch', perSide: true, sideSecs: 30, muscles: ['hamstrings'], cue: 'Lie down and loop your hands behind one thigh. Straighten the leg gently toward you.' },
      { name: 'Pigeon Pose', perSide: true, sideSecs: 40, muscles: ['glutes'], cue: 'Front shin angled across the mat, back leg long. Fold forward if it feels good.' },
      { name: 'Thread the Needle', perSide: true, sideSecs: 30, muscles: ['shoulders'], cue: 'On all fours, slide one arm under your body and rest your shoulder and head down.' },
      { name: 'Figure-4 Stretch', perSide: true, sideSecs: 30, muscles: ['glutes'], cue: 'On your back, cross an ankle over the opposite knee and pull the legs toward you.' },
      { name: 'Child\u2019s Pose', muscles: ['lats'], cue: 'Sink your hips back and walk your hands forward. Breathe into your back.' },
    ],
  },
];

export const getProgram = (id) => PROGRAMS.find((p) => p.id === id);

// The session as a list of timed steps: get ready, then work and rest intervals.
// Work steps carry the exercise, the round and (for one-sided moves) the side.
export function buildSteps(program) {
  const steps = [{ type: 'ready', secs: 10 }];
  for (let round = 1; round <= program.rounds; round += 1) {
    program.exercises.forEach((ex, exIndex) => {
      const sides = ex.perSide ? ['Left', 'Right'] : [null];
      sides.forEach((side) => {
        steps.push({
          type: 'work',
          exercise: ex,
          exIndex,
          round,
          side,
          secs: ex.perSide ? ex.sideSecs || 30 : ex.secs || program.work,
        });
        steps.push({ type: 'rest', secs: program.rest, round });
      });
    });
  }
  steps.pop(); // no rest after the last exercise
  return steps;
}

export function programStats(program) {
  const steps = buildSteps(program);
  const seconds = steps.reduce((sum, s) => sum + (s.type === 'ready' ? 0 : s.secs), 0);
  return {
    minutes: Math.max(1, Math.round(seconds / 60)),
    exerciseCount: program.exercises.length,
    muscles: musclesFor(program.exercises),
  };
}

// Unique muscle groups, most-used first.
export function musclesFor(exercises) {
  const counts = {};
  exercises.forEach((ex) => (ex.muscles || []).forEach((m) => { counts[m] = (counts[m] || 0) + 1; }));
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
}

// kcal = MET x 3.5 x kg / 200 per minute
export function caloriesFor(met, weightKg, seconds) {
  return Math.round((met * 3.5 * (weightKg || 70)) / 200 * (seconds / 60));
}
