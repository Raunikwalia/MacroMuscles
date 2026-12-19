const mongoose = require('mongoose');

const userProfileSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  display_name: {
    type: String,
    trim: true
  },
  avatar_initial: {
    type: String,
    maxlength: 1
  },
  height: {
    type: Number
  },
  weight: {
    type: Number
  },
  age: {
    type: Number
  },
  workout_split: {
    type: String,
    enum: ['push_pull_legs', 'upper_lower', 'full_body', 'bro_split', 'custom', '', null]
  },
  include_cardio: {
    type: Boolean,
    default: false
  },
  // The app stores cardio intensity here (light/moderate/intense); older values are kept valid
  cardio_type: {
    type: String,
    enum: ['light', 'moderate', 'intense', 'running', 'cycling', 'swimming', 'walking', 'elliptical', 'other', null]
  },
  // How many days a muscle takes to show as fully recovered on the muscle map
  recovery_days: {
    type: Number,
    enum: [2, 3, 4],
    default: 3
  },
  diet_preference: {
    type: String,
    enum: ['weight_loss', 'muscle_gain', 'maintenance', 'vegan', 'vegetarian', 'keto', '', null]
  },
  bio: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ''
  },
  // Stored as a base64 data URI (kept small by the client: ~512px JPEG)
  profile_picture: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('UserProfile', userProfileSchema); 