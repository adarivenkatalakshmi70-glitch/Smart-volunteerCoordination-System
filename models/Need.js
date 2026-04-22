const mongoose = require('mongoose');

const needSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  location: { type: String, required: true, trim: true },
  status: {
    type: String,
    enum: ['pending', 'verified', 'assigned', 'completed'],
    default: 'pending',
  },
  confidenceScore: { type: Number, default: 0 },
  assignedVolunteer: { type: String, default: null },
}, {
  timestamps: true,
});

module.exports = mongoose.model('Need', needSchema);
