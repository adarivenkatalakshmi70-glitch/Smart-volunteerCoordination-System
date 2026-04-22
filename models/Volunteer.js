const mongoose = require('mongoose');

const volunteerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  location: { type: String, required: true, trim: true },
  availability: { type: Boolean, default: true },
  rating: { type: Number, default: 4.0, min: 0, max: 5 },
}, {
  timestamps: true,
});

module.exports = mongoose.model('Volunteer', volunteerSchema);
