// Allowed values for fields that used to be enforced by the database schema.

module.exports = {
  METRICS: ['weight', 'bodyFat', 'muscleMass', 'chest', 'waist', 'hips', 'arms', 'thighs'],
  GOAL_TYPES: ['decrease_weight', 'maintain_health', 'increase_muscle'],
  WORKOUT_SPLITS: ['push_pull_legs', 'upper_lower', 'full_body', 'bro_split', 'custom', '', null],
  // The app stores cardio intensity here (light/moderate/intense); older values are kept valid
  CARDIO_TYPES: ['light', 'moderate', 'intense', 'running', 'cycling', 'swimming', 'walking', 'elliptical', 'other', null],
  DIET_PREFERENCES: ['weight_loss', 'muscle_gain', 'maintenance', 'vegan', 'vegetarian', 'keto', '', null],
  REPORT_REASONS: ['spam', 'harassment', 'hate', 'nudity', 'violence', 'self_harm', 'misinformation', 'other'],
  VISIBILITIES: ['public', 'friends', 'private'],
  MEALS: ['breakfast', 'lunch', 'dinner', 'snacks']
};
