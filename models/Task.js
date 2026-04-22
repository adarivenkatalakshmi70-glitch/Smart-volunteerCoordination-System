const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  needId: { type: mongoose.Schema.Types.ObjectId, ref: 'Need', required: true },
  volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Volunteer', required: true },
  volunteerName: { type: String, required: true },
  status: {
    type: String,
    enum: ['assigned', 'completed'],
    default: 'assigned',
  },
  assignedAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
}, {
  timestamps: true,
});

module.exports = mongoose.model('Task', taskSchema);
