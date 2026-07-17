// Tiny backend for the KIU SE GPA Calculator.
// Exposes: GET/POST /api/profile/:profileId  -> load/save a student's saved grade selections.
// Deploy this on Render (or anywhere that runs Node). Configure MONGODB_URI as an env var.

const express = require('express');
const cors = require('cors');
const { MongoClient } = require('mongodb');
require('dotenv').config();

const app = express();
app.use(cors());               // allows the HTML file (opened from anywhere) to call this API
app.use(express.json({ limit: '200kb' }));

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'kiu_gpa';
const COLLECTION_NAME = 'profiles';

if (!MONGODB_URI) {
  console.error('Missing MONGODB_URI environment variable. Set it in Render > Environment.');
  process.exit(1);
}

let client;
let collectionPromise;

async function getCollection() {
  if (!client) {
    client = new MongoClient(MONGODB_URI);
    await client.connect();
    console.log('Connected to MongoDB Atlas');
  }
  return client.db(DB_NAME).collection(COLLECTION_NAME);
}
collectionPromise = getCollection();

// Basic profile id validation: letters, numbers, dots, dashes, underscores, 1-64 chars.
function isValidProfileId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(id);
}

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'kiu-gpa-backend' });
});

// Load a saved profile's grade selections
app.get('/api/profile/:profileId', async (req, res) => {
  const { profileId } = req.params;
  if (!isValidProfileId(profileId)) {
    return res.status(400).json({ error: 'Invalid profile id.' });
  }
  try {
    const col = await collectionPromise;
    const doc = await col.findOne({ _id: profileId });
    if (!doc) return res.status(404).json({ error: 'Profile not found.' });
    res.json({ profileId, data: doc.data, updatedAt: doc.updatedAt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error loading profile.' });
  }
});

// Save (create or overwrite) a profile's grade selections
app.post('/api/profile/:profileId', async (req, res) => {
  const { profileId } = req.params;
  const { data } = req.body || {};
  if (!isValidProfileId(profileId)) {
    return res.status(400).json({ error: 'Invalid profile id.' });
  }
  if (typeof data !== 'object' || data === null) {
    return res.status(400).json({ error: 'Missing or invalid "data" in request body.' });
  }
  try {
    const col = await collectionPromise;
    await col.updateOne(
      { _id: profileId },
      { $set: { data, updatedAt: new Date().toISOString() } },
      { upsert: true }
    );
    res.json({ ok: true, profileId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error saving profile.' });
  }
});

app.listen(PORT, () => {
  console.log(`GPA backend listening on port ${PORT}`);
});
