const mongoose = require('mongoose');

// blocker_id has blocked blocked_id. Blocks hide content in both directions.
const blockSchema = new mongoose.Schema({
  blocker_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  blocked_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

blockSchema.index({ blocker_id: 1, blocked_id: 1 }, { unique: true });
blockSchema.index({ blocked_id: 1 });

// IDs of every user that `userId` has blocked or been blocked by
blockSchema.statics.getHiddenUserIds = async function(userId) {
  const blocks = await this.find({
    $or: [{ blocker_id: userId }, { blocked_id: userId }]
  }).lean();
  return blocks.map(b => (String(b.blocker_id) === String(userId) ? b.blocked_id : b.blocker_id));
};

blockSchema.statics.isBlockedEitherWay = async function(userId1, userId2) {
  const block = await this.findOne({
    $or: [
      { blocker_id: userId1, blocked_id: userId2 },
      { blocker_id: userId2, blocked_id: userId1 }
    ]
  }).lean();
  return !!block;
};

module.exports = mongoose.model('Block', blockSchema);
