require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || '';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── State: tracks if we're using MongoDB or in-memory ──────
let useDB = false;

// ─── In-Memory Fallback Store ───────────────────────────────
const memStore = {
  needs: [],
  verifications: [],
  volunteers: [
    { _id: 'v1', name: 'Aarav Sharma', location: 'Delhi', availability: true, rating: 4.8 },
    { _id: 'v2', name: 'Priya Patel', location: 'Mumbai', availability: true, rating: 4.5 },
    { _id: 'v3', name: 'Rohan Gupta', location: 'Bangalore', availability: true, rating: 4.9 },
    { _id: 'v4', name: 'Sneha Reddy', location: 'Hyderabad', availability: true, rating: 4.7 },
    { _id: 'v5', name: 'Vikram Singh', location: 'Chennai', availability: true, rating: 4.3 },
    { _id: 'v6', name: 'Ananya Iyer', location: 'Pune', availability: true, rating: 4.6 },
  ],
  tasks: [],
};
let needIdCounter = 1;
let taskIdCounter = 1;

// ─── MongoDB Models (loaded only if DB connects) ────────────
let Need, Verification, Volunteer, Task;

// ─── Connect to MongoDB (graceful fallback) ─────────────────
async function connectDB() {
  if (!MONGODB_URI) {
    console.log('  ⚡ No MONGODB_URI — using in-memory storage');
    return;
  }

  try {
    await mongoose.connect(MONGODB_URI, {
      tls: true,
      tlsAllowInvalidCertificates: true,
      serverSelectionTimeoutMS: 5000,
    });
    useDB = true;
    Need = require('./models/Need');
    Verification = require('./models/Verification');
    Volunteer = require('./models/Volunteer');
    Task = require('./models/Task');

    // Seed volunteers if empty
    const count = await Volunteer.countDocuments();
    if (count === 0) {
      await Volunteer.insertMany([
        { name: 'Aarav Sharma', location: 'Delhi', availability: true, rating: 4.8 },
        { name: 'Priya Patel', location: 'Mumbai', availability: true, rating: 4.5 },
        { name: 'Rohan Gupta', location: 'Bangalore', availability: true, rating: 4.9 },
        { name: 'Sneha Reddy', location: 'Hyderabad', availability: true, rating: 4.7 },
        { name: 'Vikram Singh', location: 'Chennai', availability: true, rating: 4.3 },
        { name: 'Ananya Iyer', location: 'Pune', availability: true, rating: 4.6 },
      ]);
      console.log('  📦 Seeded 6 volunteers');
    }

    console.log('  ✅ Connected to MongoDB — data will persist!');
  } catch (err) {
    console.log(`  ⚠️  MongoDB failed: ${err.message}`);
    console.log('  ⚡ Falling back to in-memory storage (app still works!)');
    useDB = false;
  }
}

// ─── Helpers: Confidence + Auto-Assign ──────────────────────
async function processVerification(needId) {
  if (useDB) {
    const need = await Need.findById(needId);
    if (!need) return;
    const verifications = await Verification.find({ needId });
    const total = verifications.length;
    const confirms = verifications.filter(v => v.response === 'confirm').length;
    need.confidenceScore = total > 0 ? Math.round((confirms / total) * 100) : 0;
    if (need.confidenceScore >= 70 && need.status === 'pending') {
      need.status = 'verified';
      await need.save();
      await autoAssignVolunteer(need);
    } else {
      await need.save();
    }
  } else {
    const need = memStore.needs.find(n => n._id === needId);
    if (!need) return;
    const verifications = memStore.verifications.filter(v => v.needId === needId);
    const total = verifications.length;
    const confirms = verifications.filter(v => v.response === 'confirm').length;
    need.confidenceScore = total > 0 ? Math.round((confirms / total) * 100) : 0;
    if (need.confidenceScore >= 70 && need.status === 'pending') {
      need.status = 'verified';
      autoAssignVolunteerMem(need);
    }
  }
}

async function autoAssignVolunteer(need) {
  const volunteer = await Volunteer.findOne({ availability: true }).sort({ rating: -1 });
  if (volunteer) {
    volunteer.availability = false;
    await volunteer.save();
    const task = new Task({
      needId: need._id,
      volunteerId: volunteer._id,
      volunteerName: volunteer.name,
      status: 'assigned',
      assignedAt: new Date(),
    });
    await task.save();
    need.status = 'assigned';
    need.assignedVolunteer = volunteer.name;
    await need.save();
  }
}

function autoAssignVolunteerMem(need) {
  const volunteer = memStore.volunteers
    .filter(v => v.availability)
    .sort((a, b) => b.rating - a.rating)[0];
  if (volunteer) {
    volunteer.availability = false;
    const task = {
      _id: 't' + taskIdCounter++,
      needId: need._id,
      volunteerId: volunteer._id,
      volunteerName: volunteer.name,
      status: 'assigned',
      assignedAt: new Date().toISOString(),
      completedAt: null,
    };
    memStore.tasks.push(task);
    need.status = 'assigned';
    need.assignedVolunteer = volunteer.name;
  }
}

// ═══════════════════════════════════════════════════════════════
//  API ROUTES
// ═══════════════════════════════════════════════════════════════

// ─── Needs ──────────────────────────────────────────────────
app.get('/api/needs', async (req, res) => {
  try {
    if (useDB) {
      res.json(await Need.find().sort({ createdAt: -1 }));
    } else {
      const sorted = [...memStore.needs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      res.json(sorted);
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/needs/:id', async (req, res) => {
  try {
    if (useDB) {
      const need = await Need.findById(req.params.id);
      if (!need) return res.status(404).json({ error: 'Need not found' });
      res.json(need);
    } else {
      const need = memStore.needs.find(n => n._id === req.params.id);
      if (!need) return res.status(404).json({ error: 'Need not found' });
      res.json(need);
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/needs', async (req, res) => {
  try {
    const { title, description, location } = req.body;
    if (!title || !description || !location)
      return res.status(400).json({ error: 'All fields are required' });

    if (useDB) {
      const need = new Need({ title, description, location });
      await need.save();
      res.status(201).json(need);
    } else {
      const need = {
        _id: 'n' + needIdCounter++,
        title,
        description,
        location,
        status: 'pending',
        confidenceScore: 0,
        assignedVolunteer: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      memStore.needs.push(need);
      res.status(201).json(need);
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Verifications ──────────────────────────────────────────
app.get('/api/needs/:id/verifications', async (req, res) => {
  try {
    if (useDB) {
      res.json(await Verification.find({ needId: req.params.id }));
    } else {
      res.json(memStore.verifications.filter(v => v.needId === req.params.id));
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/needs/:id/verify', async (req, res) => {
  try {
    const { userId, response } = req.body;
    const needId = req.params.id;

    if (useDB) {
      const need = await Need.findById(needId);
      if (!need) return res.status(404).json({ error: 'Need not found' });
      if (need.status !== 'pending')
        return res.status(400).json({ error: 'Need is already ' + need.status });
      const existing = await Verification.findOne({ needId, userId });
      if (existing) return res.status(400).json({ error: 'You have already verified this need' });
      const verification = new Verification({ needId, userId, response });
      await verification.save();
      await processVerification(needId);
      const updatedNeed = await Need.findById(needId);
      res.json({ verification, need: updatedNeed });
    } else {
      const need = memStore.needs.find(n => n._id === needId);
      if (!need) return res.status(404).json({ error: 'Need not found' });
      if (need.status !== 'pending')
        return res.status(400).json({ error: 'Need is already ' + need.status });
      const existing = memStore.verifications.find(v => v.needId === needId && v.userId === userId);
      if (existing) return res.status(400).json({ error: 'You have already verified this need' });
      const verification = { needId, userId, response, createdAt: new Date().toISOString() };
      memStore.verifications.push(verification);
      await processVerification(needId);
      res.json({ verification, need });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Volunteers ─────────────────────────────────────────────
app.get('/api/volunteers', async (req, res) => {
  try {
    res.json(useDB ? await Volunteer.find() : memStore.volunteers);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Tasks ──────────────────────────────────────────────────
app.get('/api/tasks', async (req, res) => {
  try {
    if (useDB) {
      const tasks = await Task.find().populate('needId').populate('volunteerId');
      res.json(tasks.map(t => ({
        id: t._id, _id: t._id,
        needId: t.needId?._id, volunteerId: t.volunteerId?._id,
        volunteerName: t.volunteerName, status: t.status,
        assignedAt: t.assignedAt, completedAt: t.completedAt,
        need: t.needId ? { id: t.needId._id, _id: t.needId._id, title: t.needId.title, description: t.needId.description, location: t.needId.location, status: t.needId.status, confidenceScore: t.needId.confidenceScore } : null,
        volunteer: t.volunteerId ? { id: t.volunteerId._id, _id: t.volunteerId._id, name: t.volunteerId.name, location: t.volunteerId.location, rating: t.volunteerId.rating } : null,
      })));
    } else {
      res.json(memStore.tasks.map(task => {
        const need = memStore.needs.find(n => n._id === task.needId);
        const volunteer = memStore.volunteers.find(v => v._id === task.volunteerId);
        return { ...task, id: task._id, need, volunteer };
      }));
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch('/api/tasks/:id/complete', async (req, res) => {
  try {
    if (useDB) {
      const task = await Task.findById(req.params.id);
      if (!task) return res.status(404).json({ error: 'Task not found' });
      task.status = 'completed';
      task.completedAt = new Date();
      await task.save();
      const need = await Need.findById(task.needId);
      if (need) { need.status = 'completed'; await need.save(); }
      const vol = await Volunteer.findById(task.volunteerId);
      if (vol) { vol.availability = true; await vol.save(); }
      res.json({ task, need });
    } else {
      const task = memStore.tasks.find(t => t._id === req.params.id);
      if (!task) return res.status(404).json({ error: 'Task not found' });
      task.status = 'completed';
      task.completedAt = new Date().toISOString();
      const need = memStore.needs.find(n => n._id === task.needId);
      if (need) need.status = 'completed';
      const vol = memStore.volunteers.find(v => v._id === task.volunteerId);
      if (vol) vol.availability = true;
      res.json({ task, need });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Stats ──────────────────────────────────────────────────
app.get('/api/stats', async (req, res) => {
  try {
    if (useDB) {
      const [totalNeeds, pending, verified, assigned, completed, totalVolunteers, availableVolunteers, totalTasks, completedTasks] = await Promise.all([
        Need.countDocuments(), Need.countDocuments({ status: 'pending' }),
        Need.countDocuments({ status: 'verified' }), Need.countDocuments({ status: 'assigned' }),
        Need.countDocuments({ status: 'completed' }), Volunteer.countDocuments(),
        Volunteer.countDocuments({ availability: true }), Task.countDocuments(),
        Task.countDocuments({ status: 'completed' }),
      ]);
      res.json({ totalNeeds, pending, verified, assigned, completed, totalVolunteers, availableVolunteers, totalTasks, completedTasks });
    } else {
      const n = memStore.needs;
      res.json({
        totalNeeds: n.length,
        pending: n.filter(x => x.status === 'pending').length,
        verified: n.filter(x => x.status === 'verified').length,
        assigned: n.filter(x => x.status === 'assigned').length,
        completed: n.filter(x => x.status === 'completed').length,
        totalVolunteers: memStore.volunteers.length,
        availableVolunteers: memStore.volunteers.filter(v => v.availability).length,
        totalTasks: memStore.tasks.length,
        completedTasks: memStore.tasks.filter(t => t.status === 'completed').length,
      });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── SPA Fallback ───────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start Server ───────────────────────────────────────────
async function start() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`\n  🚀 Smart Volunteer Coordination System`);
    console.log(`  ───────────────────────────────────────`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  Storage: ${useDB ? 'MongoDB ✅' : 'In-Memory ⚡'}`);
    console.log(`  Ready for demo!\n`);
  });
}

start();
