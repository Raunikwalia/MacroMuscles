const mongoose = require('mongoose');
const { MUSCLE_GROUPS } = require('../lib/muscles');

const challengeProgressSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  challenge_name: {
    type: String,
    required: true
  },
  duration: {
    type: Number,
    required: true
  },
  distance: {
    type: Number
  },
  speed: {
    type: Number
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

challengeProgressSchema.index({ user_id: 1, completed_at: -1 });
challengeProgressSchema.index({ user_id: 1, challenge_name: 1, completed_at: -1 });

module.exports = mongoose.model('ChallengeProgress', challengeProgressSchema); 