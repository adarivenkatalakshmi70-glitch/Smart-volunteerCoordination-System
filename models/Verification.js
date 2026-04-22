const mongoose = require('mongoose');

const verificationSchema = new mongoose.Schema({
  needId: { type: mongoose.Schema.Types.ObjectId, ref: 'Need', required: true },
  userId: { type: String, required: true },
  response: {
    type: String,
    enum: ['confirm', 'reject'],
    required: true,
  },
}, {
  timestamps: true,
});

// Prevent duplicate verification from same user on same need
verificationSchema.index({ needId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('Verification', verificationSchema);
