const mongoose = require('mongoose');
const { MUSCLE_GROUPS } = require('../lib/muscles');

const workoutHistorySchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  workout_type: {
    type: String,
    required: true
  },
  duration: {
    type: Number,
    required: true
  },
  calories_burned: {
    type: Number,
    default: 0
  },
  muscle_groups: {
    type: [{ type: String, enum: MUSCLE_GROUPS }],
    default: []
  },
  completed_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

workoutHistorySchema.index({ user_id: 1, completed_at: -1 });

module.exports = mongoose.model('WorkoutHistory', workoutHistorySchema); 