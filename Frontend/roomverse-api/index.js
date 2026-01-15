// --- CONFIGURATION FIRST ---
// This loads environment variables and must be the very first import.
import './config.js';

import express from 'express';
import cors from 'cors';
import multer from 'multer';
import mongoose, { ObjectId } from 'mongoose';
import { GridFSBucket } from 'mongodb';
import { Readable } from 'stream';
import NodeGeocoder from 'node-geocoder';
import path from 'path';

import { sendFeedbackEmail, verifyEmailConnection } from './feedback.js'; // Re-import sendFeedbackEmail
import tourRoutes from './tours.js'; // Correct path to the tours router
import Tour from './Tour.js'; // Correct path after moving the file
import Feedback from './FeedbackModel.js'; // Import the new Feedback model

// Add debug logging
console.log('Environment variables loaded:');
console.log('MONGO_URI exists:', !!process.env.MONGO_URI);
console.log('EMAIL_USER exists:', !!process.env.EMAIL_USER);
console.log('PORT:', process.env.PORT || 5002);

// If MONGO_URI doesn't exist, show error and exit
if (!process.env.MONGO_URI) {
  console.error('❌ MONGO_URI not found in environment variables!');
  console.error('Please create a .env file with MONGO_URI=your_connection_string');
  process.exit(1);
}

const app = express();

// CORS configuration
const corsOptions = {
  origin: ['http://127.0.0.1:5500', 'http://localhost:5500', 'http://127.0.0.1:5501', 'http://localhost:5501'],
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));
app.use(express.json());

// --- Mongoose Database Connection ---
try {
  console.log('🔄 Connecting to MongoDB with Mongoose...');
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: 'roomverse', // Explicitly set the database name
  });
  console.log('✅ Successfully connected to MongoDB via Mongoose');

  // Optional: Ping to confirm connection
  await mongoose.connection.db.admin().command({ ping: 1 });
  console.log('✅ MongoDB ping successful');

} catch (error) {
  console.error('❌ Mongoose connection failed:', error.message);
  console.error('Full error:', error);
  process.exit(1);
}

// Get the Mongoose connection and native db object
const db = mongoose.connection.db;

// Use Mongoose models or native collections as needed
const propertiesCollection = db.collection('properties'); // Native collection for existing logic
const bookingsCollection = db.collection('bookings'); // Native collection for existing logic

// GridFS bucket for photos
const bucket = new GridFSBucket(db, { bucketName: 'photos' });

// Multer setup for file uploads in memory
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Geocoder setup (using OpenStreetMap which is free)
const geocoder = NodeGeocoder({
  provider: 'openstreetmap',
  timeout: 6000, // 6 seconds
});

// POST /api/properties
app.post('/api/properties', upload.array('photos', 5), async (req, res) => {
  try {
    console.log('📝 New property submission received');
    const photoIds = [];

    // 1. Handle File Uploads to GridFS
    if (req.files) {
      console.log(`📁 Processing ${req.files.length} files`);
      for (const file of req.files) {
        const readableStream = new Readable();
        readableStream.push(file.buffer);
        readableStream.push(null);

        const uploadStream = bucket.openUploadStream(file.originalname, {
          contentType: file.mimetype
        });
        const fileId = uploadStream.id;
        readableStream.pipe(uploadStream);

        await new Promise((resolve, reject) => {
          uploadStream.on('finish', resolve);
          uploadStream.on('error', reject);
        });

        photoIds.push(fileId);
      }
    }

    // 2. Prepare the document for the 'properties' collection
    const { owner_name, title, address, bhk, area, price, furnishing, description, userId } = req.body;

    // --- CRITICAL SECURITY CHECK ---
    if (!userId) {
      return res.status(400).json({ message: 'User ID is missing. You must be logged in to post a property.' });
    }

    let locationData = {};

    // Geocode the address to get coordinates and structured data
    if (address) {
      try {
        const geoResult = await geocoder.geocode(address);
        if (geoResult && geoResult.length > 0) {
          const [firstResult] = geoResult;
          locationData = {
            latitude: firstResult.latitude,
            longitude: firstResult.longitude,
            city: firstResult.city,
            country: firstResult.countryCode,
          };
          console.log('🌍 Geocoded address successfully:', locationData.city);
        }
      } catch (geoError) {
        console.warn(`⚠️ Geocoding failed for address "${address}":`, geoError.message);
      }
    }

    const doc = {
      owner_name: owner_name, // Keep owner name separate
      userId: userId, // Use 'userId' to match the delete check
      title, // This is the address string from the form
      address,
      bhk,
      area: area ? +area : null,
      price: +price,
      furnishing,
      ...locationData, // Add latitude, longitude, city etc.
      description,
      restrictions: {
        smoking: req.body.smoking === '1',
        pets: req.body.pets === '1',
        veg: req.body.food === 'veg'
      },
      photoIds: photoIds,
      created: new Date()
    };

    console.log('💾 Inserting property into database...');
    
    // 3. Insert the property document
    const result = await propertiesCollection.insertOne(doc);
    console.log('✅ Property inserted successfully:', result.insertedId);
    
    res.status(201).json({ 
      message: 'Property published successfully!', 
      id: result.insertedId 
    });

  } catch (err) {
    console.error('❌ Error publishing property:', err);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/properties
app.get('/api/properties', async (req, res) => {
  try {
    const { city, ownerId } = req.query;
    let dbQuery = {};

    if (ownerId) {
      // If ownerId is provided, fetch properties for that specific user to his dashboard
      dbQuery = { userId: ownerId };
      console.log(`📋 Fetching properties for ownerId: "${ownerId}"`);
    } else if (city && city.trim()) {
      // Otherwise, perform a city search
      const trimmedCity = city.trim();
      // Escape special regex characters to ensure the query is treated as a literal string
      const escapedCity = trimmedCity.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const searchRegex = new RegExp(escapedCity, 'i');
      
      // Search by title, geocoded city, OR a partial match in the full address string
      dbQuery = { $or: [{ title: searchRegex }, { city: searchRegex }, { address: searchRegex }] };
      console.log(`📋 Fetching properties for query: "${trimmedCity}"`);
    } else {
      console.log('📋 Fetching all properties from database...');
    }

    const rows = await propertiesCollection.find(dbQuery).sort({ created: -1 }).toArray();
    console.log(`✅ Found ${rows.length} properties`);
    
    // Map photoIds to actual URLs
    const propertiesWithPhotoUrls = rows.map(p => {
        const photoURLs = p.photoIds ? p.photoIds.map(id => `/api/photos/${id.toString()}`) : [];
        return { ...p, photoURLs };
    });
    
    res.json(propertiesWithPhotoUrls);
  } catch (error) {
    console.error('❌ Error fetching properties:', error);
    res.status(500).json({ message: error.message });
  }
});

// GET /api/photos/:id
app.get('/api/photos/:id', async (req, res) => {
    try {
        const photoId = new mongoose.Types.ObjectId(req.params.id);
        const downloadStream = bucket.openDownloadStream(photoId);

        downloadStream.on('error', () => {
            res.status(404).send('Photo not found');
        });

        downloadStream.pipe(res);
    } catch (error) {
        res.status(400).send('Invalid Photo ID');
    }
});

// DELETE /api/properties/:id
app.delete('/api/properties/:id', async (req, res) => {
  try {
    const { id } = req.params;
    // The user's ID should be sent in the request body for verification
    const { userId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid property ID format.' });
    }

    const propertyId = new mongoose.Types.ObjectId(id);
    const property = await propertiesCollection.findOne({ _id: propertyId });

    if (!property) {
      return res.status(404).json({ message: 'Property not found.' });
    }

    // Security Check: Ensure the user deleting the property is the one who owns it.
    if (property.userId.toString() !== userId) {
      return res.status(403).json({ message: 'Forbidden: You do not have permission to delete this property.' });
    }

    // Delete associated photos from GridFS if they exist
    if (property.photoIds && property.photoIds.length > 0) {
      console.log(`🗑️ Deleting ${property.photoIds.length} associated photos...`);
      for (const photoId of property.photoIds) {
        // Wrap each deletion in a try-catch to prevent one failure from crashing the route.
        try {
          await bucket.delete(photoId);
        } catch (err) {
          console.error(`⚠️ Failed to delete photo ${photoId}, but continuing...`, err.message);
        }
      }
    }

    await propertiesCollection.deleteOne({ _id: propertyId });
    console.log(`✅ Successfully deleted property ${id}`);
    res.status(200).json({ message: 'Property deleted successfully.' });
  } catch (error) {
    console.error('❌ Error deleting property:', error);
    res.status(500).json({ message: 'An error occurred while deleting the property.' });
  }
});

// GET /api/test
app.get('/api/test', async (_req, res) => {
  try {
    // Test database connection
    await client.db('admin').command({ ping: 1 });
    res.json({ 
      message: 'API is running and connected!',
      database: 'Connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ 
      message: 'API is running but database connection failed',
      error: error.message
    });
  }
});

// --- START: BOOKING ROUTES ---

// GET Bookings made by a specific guest ---
// Handles GET /api/bookings/guest/:userId
app.get('/api/bookings/guest/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        const bookings = await bookingsCollection.aggregate([
            { $match: { guestId: userId } },
            { $sort: { bookingDate: -1 } },
            {
                $lookup: {
                    from: 'properties',
                    localField: 'propertyId',
                    foreignField: '_id',
                    as: 'propertyDetails'
                }
            },
            { $unwind: '$propertyDetails' } // Deconstruct the propertyDetails array
        ]).toArray();

        if (!bookings || bookings.length === 0) {
            return res.json([]); // Return empty array if no bookings
        }

        // Map the data to the desired response structure
        const responseData = bookings.map(booking => ({
            _id: booking._id,
            propertyId: booking.propertyDetails._id,
            propertyTitle: booking.propertyDetails.title,
            propertyAddress: booking.propertyDetails.address,
            // Create photo URL on the fly
            propertyImage: booking.propertyDetails.photoIds && booking.propertyDetails.photoIds.length > 0
                ? `/api/photos/${booking.propertyDetails.photoIds[0].toString()}`
                : null,
            ownerName: booking.propertyDetails.owner_name,
            ownerEmail: booking.propertyDetails.owner_email, // Assuming this field exists on property
            checkIn: booking.checkIn,
            bookingDate: booking.bookingDate,
            amountPaid: booking.amountPaid,
            status: booking.status,
        }));

        res.json(responseData);
    } catch (error) {
        console.error('Error fetching guest bookings:', error);
        res.status(500).json({ message: 'Server error while fetching guest bookings.' });
    }
});

// GET Bookings for properties owned by a specific user ---
// Handles GET /api/bookings/owner/:userId
app.get('/api/bookings/owner/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        const bookings = await bookingsCollection.aggregate([
            { $match: { ownerId: userId } },
            { $sort: { bookingDate: -1 } },
            {
                $lookup: {
                    from: 'properties',
                    localField: 'propertyId',
                    foreignField: '_id',
                    as: 'propertyDetails'
                }
            },
            { $unwind: '$propertyDetails' }
        ]).toArray();

        if (!bookings || bookings.length === 0) {
            return res.json([]); // Return empty array if no bookings
        }

        // Map the data to the desired response structure
        const responseData = bookings.map(booking => ({
            _id: booking._id,
            propertyId: booking.propertyDetails._id,
            propertyTitle: booking.propertyDetails.title,
            propertyAddress: booking.propertyDetails.address,
            // Create photo URL on the fly
            propertyImage: booking.propertyDetails.photoIds && booking.propertyDetails.photoIds.length > 0
                ? `/api/photos/${booking.propertyDetails.photoIds[0].toString()}`
                : null,
            guestName: booking.guestName,
            guestEmail: booking.guestEmail,
            guestPhone: booking.guestPhone,
            checkIn: booking.checkIn,
            bookingDate: booking.bookingDate,
            amountPaid: booking.amountPaid,
            status: booking.status,
        }));

        res.json(responseData);
    } catch (error) {
        console.error('Error fetching owner bookings:', error);
        res.status(500).json({ message: 'Server error while fetching owner bookings.' });
    }
});

// Create a new booking ---
// This handles the POST request from payment.html
app.post('/api/bookings', async (req, res) => {
    try {
        const {
            propertyId, guestId, guestName, guestEmail, guestPhone,
            checkIn, amountPaid, paymentMethod, transactionId, orderId
        } = req.body;

        const property = await propertiesCollection.findOne({ _id: new mongoose.Types.ObjectId(propertyId) });
        if (!property) {
            return res.status(404).json({ message: 'Property not found.' });
        }

        const newBookingDoc = {
            propertyId: new mongoose.Types.ObjectId(propertyId),
            ownerId: property.userId, // Use 'userId' from the property collection
            guestId, guestName, guestEmail, guestPhone, checkIn,
            amountPaid, paymentMethod, transactionId, orderId,
            status: 'Booked',
            bookingDate: new Date()
        };

        const result = await bookingsCollection.insertOne(newBookingDoc);

        // Update the property's status to 'Booked'
        await propertiesCollection.updateOne(
            { _id: new mongoose.Types.ObjectId(propertyId) },
            { $set: { status: 'Booked' } }
        );

        res.status(201).json({ message: 'Booking created successfully!', bookingId: result.insertedId });

    } catch (error) {
        console.error('Error creating booking:', error);
        res.status(500).json({ message: 'Server error while creating booking.' });
    }
});

// Cancel a booking ---
// Handles PUT /api/bookings/:id/cancel
app.put('/api/bookings/:id/cancel', async (req, res) => {
    try {
        const bookingId = req.params.id;
        // Get the ID of the user making the request for verification.
        const { userId, cancelledBy } = req.body;

        if (!userId) {
            return res.status(401).json({ message: 'Authentication error: User ID is missing.' });
        }

        const booking = await bookingsCollection.findOne({ _id: new mongoose.Types.ObjectId(bookingId) });
        if (!booking) {
            return res.status(404).json({ message: 'Booking not found.' });
        }

        // --- SECURITY CHECK: Only the property owner can cancel a booking. ---
        if (booking.ownerId.toString() !== userId) {
            return res.status(403).json({ message: 'Forbidden: You do not have permission to cancel this booking.' });
        }

        if (booking.status === 'Cancelled') {
            return res.status(400).json({ message: 'This booking has already been cancelled.'});
        }

        await bookingsCollection.updateOne(
            { _id: new mongoose.Types.ObjectId(bookingId) },
            { $set: { status: 'Cancelled' } }
        );

        // Update the associated property's status back to 'Available'
        await propertiesCollection.updateOne(
            { _id: booking.propertyId },
            { $set: { status: 'Available' } }
        );

        console.log(`Property ${booking.propertyId} status updated to Available.`);
        res.status(200).json({ message: `Booking cancelled successfully by ${cancelledBy}.` });

    } catch (error) {
        console.error('Error cancelling booking:', error);
        res.status(500).json({ message: 'Server error while cancelling booking.' });
    }
});

// --- END: BOOKING ROUTES ---

// --- START: FEEDBACK ROUTE ---
app.post('/api/feedback', async (req, res) => {
    const { feedback } = req.body;
    if (!feedback) {
        return res.status(400).json({ message: 'Feedback content is missing.' });
    }
    try {
        // Step 1: Save the feedback to the database (this is the reliable part).
        const newFeedback = new Feedback({ feedback: feedback });
        await newFeedback.save();
        console.log('✅ Feedback saved to database successfully.');

        // Step 2: Try to send an email notification.
        // This is wrapped in its own try/catch so that if email fails, the request still succeeds.
        try {
            await sendFeedbackEmail(feedback);
            console.log('✅ Feedback email notification sent successfully.');
        } catch (emailError) {
            // This is a non-critical warning. The main operation (saving to DB) succeeded.
            console.warn('-------------------------------------------------------------------------');
            console.warn('⚠️  EMAIL WARNING: The feedback was saved, but the email notification failed.');
            console.warn(`   This is due to a network issue: ${emailError.message}`);
            console.warn('   To fix this, check your firewall or network for blocks on port 587.');
            console.warn('-------------------------------------------------------------------------');
        }

        res.status(200).json({ message: 'Feedback sent successfully!' });
    } catch (error) {
        console.error('❌ Failed to save feedback to database:', error.message);
        res.status(500).json({ message: 'Failed to save feedback due to a server error.' });
    }
});
// --- END: FEEDBACK ROUTE ---

// --- MOUNT ALL API ROUTERS ---
// The booking routes are defined directly in this file for now.
app.use('/api/tours', tourRoutes);

// The routes from the old server.js are now integrated or handled here.
// --- END MOUNTING ---

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('🔄 Shutting down gracefully...');
  await mongoose.connection.close();
  console.log('✅ Database connection closed');
  process.exit(0);
});

// Start server
const PORT = process.env.PORT || 5002;
app.listen(PORT, () => {
  console.log(`🚀 API running on http://localhost:${PORT}`);
  console.log(`🔗 Test endpoint: http://localhost:${PORT}/api/test`);

  // After the server starts, try to verify the email connection.
  // This gives us immediate feedback on whether the email service is reachable.
  verifyEmailConnection();
});