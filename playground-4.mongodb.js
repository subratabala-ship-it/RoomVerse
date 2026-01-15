// This is a Node.js script to create a MongoDB collection.
// It uses the official MongoDB driver.

const { MongoClient } = require('mongodb');

// --- CONFIGURATION ---
// Replace with your MongoDB connection string if it's not localhost.
// For security, it's best to use an environment variable.
const uri = process.env.MONGO_URI || 'mongodb://localhost:27017';
const databaseName = 'roomverse';
const collectionName = 'bookings';
// ---------------------

const client = new MongoClient(uri);

async function createCollection() {
  console.log(`Attempting to create collection '${collectionName}' in database '${databaseName}'...`);

  try {
    // Connect to the MongoDB server
    await client.connect();
    console.log('Connected successfully to MongoDB.');

    const db = client.db(databaseName);

    // Check if the collection already exists
    const collections = await db.listCollections({ name: collectionName }).toArray();

    if (collections.length > 0) {
      console.log(` Collection '${collectionName}' already exists. No action taken.`);
    } else {
      // Create the collection
      await db.createCollection(collectionName);
      console.log(`Collection '${collectionName}' was created successfully.`);
    }
  } catch (err) {
    console.error(' An error occurred:', err);
  } finally {
    // Ensure the client is closed when the script finishes
    await client.close();
    console.log(' Connection closed.');
  }
}

// Run the function
createCollection();
