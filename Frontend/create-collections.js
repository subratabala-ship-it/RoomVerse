// This is a Node.js script to ensure specific collections exist in your MongoDB database.
const { MongoClient } = require('mongodb');

// --- CONFIGURATION ---
// For security, it's best to use an environment variable for the URI.
const uri = process.env.MONGO_URI || 'mongodb://localhost:27017';
const databaseName = 'roomverse';
const collectionsToCreate = ['tours', 'bookings', 'properties', 'feedbacks']; // Add any collection names here
// ---------------------

const client = new MongoClient(uri);

async function setupCollections() {
  console.log(`Connecting to MongoDB to set up collections in '${databaseName}'...`);

  try {
    await client.connect();
    console.log('Connected successfully to MongoDB.');

    const db = client.db(databaseName);

    for (const collectionName of collectionsToCreate) {
      const collections = await db.listCollections({ name: collectionName }).toArray();

      if (collections.length > 0) {
        console.log(`- Collection '${collectionName}' already exists. Skipping.`);
      } else {
        await db.createCollection(collectionName);
        console.log(`+ Collection '${collectionName}' was created successfully.`);
      }
    }
  } catch (err) {
    console.error('An error occurred during setup:', err);
  } finally {
    await client.close();
    console.log('Connection closed.');
  }
}

// Run the setup function
setupCollections();