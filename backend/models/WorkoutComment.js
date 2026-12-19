const mongoose = require('mongoose');

const workoutCommentSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  shared_workout_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SharedWorkout',
    required: true
  },
  comment: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  reply_to: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'WorkoutComment',
    default: null
  },
  likes: [{
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    created_at: {
      type: Date,
      default: Date.now
    }
  }],
  hidden: {
    type: Boolean,
    default: false
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for efficient querying
workoutCommentSchema.index({ shared_workout_id: 1, created_at: -1 });

// Method to get comments for a workout
workoutCommentSchema.statics.getCommentsForWorkout = async function(sharedWorkoutId, currentUserId = null, excludeUserIds = []) {
  const comments = await this.find({
    shared_workout_id: sharedWorkoutId,
    hidden: { $ne: true },
    user_id: { $nin: excludeUserIds }
  })
    .populate('user_id', 'name')
    .populate({ path: 'reply_to', select: 'user_id', populate: { path: 'user_id', select: 'name' } })
    .sort({ created_at: 1 }); // oldest first, like a conversation
  
  // Format comments with like information (skip comments whose author no longer exists)
  return comments.filter(comment => comment.user_id).map(comment => ({
    id: comment._id,
    user_id: comment.user_id._id,
    user_name: comment.user_id.name,
    comment: comment.comment,
    reply_to: comment.reply_to ? comment.reply_to._id : null,
    replyTo: comment.reply_to && comment.reply_to.user_id ? { user_name: comment.reply_to.user_id.name } : null,
    likesCount: comment.likes.length,
    isLiked: currentUserId ? comment.likes.some(like => like.user_id && like.user_id.toString() === String(currentUserId)) : false,
    created_at: comment.created_at
  }));
};

module.exports = mongoose.model('WorkoutComment', workoutCommentSchema);

