const mongoose = require('mongoose');

// One entry per metric per save, so history and "previous" values are kept
const METRICS = ['weight', 'bodyFat', 'muscleMass', 'chest', 'waist', 'hips', 'arms', 'thighs'];

const bodyMeasurementSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  metric: {
    type: String,
    enum: METRICS,
    required: true
  },
  value: {
    type: Number,
    required: true,
    min: 0,
    max: 1000
  },
  measured_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

bodyMeasurementSchema.index({ user_id: 1, metric: 1, measured_at: -1 });

module.exports = mongoose.model('BodyMeasurement', bodyMeasurementSchema);
module.exports.METRICS = METRICS;
