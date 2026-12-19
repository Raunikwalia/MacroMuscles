const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  reporter_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  target_type: {
    type: String,
    enum: ['post', 'comment', 'user'],
    required: true
  },
  target_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  // Owner of the reported content (or the reported user)
  target_user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reason: {
    type: String,
    enum: ['spam', 'harassment', 'hate', 'nudity', 'violence', 'self_harm', 'misinformation', 'other'],
    default: 'other'
  },
  details: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },
  status: {
    type: String,
    enum: ['open', 'actioned', 'dismissed'],
    default: 'open'
  }
}, {
  timestamps: true
});

// One report per user per item
reportSchema.index({ reporter_id: 1, target_type: 1, target_id: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Report', reportSchema);
