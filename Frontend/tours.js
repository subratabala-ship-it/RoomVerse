import express from 'express';
import { ObjectId } from 'mongodb';
import Tour from './Tour.js'; // Path is now local
import './Property.js'; // Path is now local

const router = express.Router();
/**
 * @route   POST /api/tours
 * @desc    Create a new tour request
 * @access  Private (user must be logged in)
 */
router.post('/', async (req, res) => {
    try {
        const {
            propertyId,
            ownerId,
            guestId,
            guestName,
            guestEmail,
            guestPhone,
            tourDate,
            comments
        } = req.body;

        // Basic validation
        if (!propertyId || !ownerId || !guestId || !guestName || !guestEmail || !guestPhone || !tourDate) {
            return res.status(400).json({ message: 'Missing required fields for tour request.' });
        }

        const newTour = new Tour({
            propertyId,
            ownerId,
            guestId,
            guestName,
            guestEmail,
            guestPhone,
            tourDate: new Date(tourDate),
            comments,
            status: 'Pending'
        });

        const savedTour = await newTour.save();
        res.status(201).json(savedTour);

    } catch (error) {
        console.error('Error creating tour request:', error);
        res.status(500).json({ message: 'Server error while creating tour request.' });
    }
});

/**
 * @route   GET /api/tours/owner/:userId
 * @desc    Get all tour requests for properties owned by a user
 * @access  Private (owner must be logged in)
 */
router.get('/owner/:userId', async (req, res) => {
    try {
        const ownerId = req.params.userId;

        // We use an aggregation pipeline to join with the properties collection
        // to get property details like title, address, and photos.
        const tours = await Tour.aggregate([
            { $match: { ownerId: ownerId } },
            { $sort: { createdAt: -1 } },
            {
                $lookup: {
                    from: 'properties', // The name of the properties collection
                    localField: 'propertyId',
                    foreignField: '_id',
                    as: 'propertyDetails'
                }
            },
            { $unwind: { path: '$propertyDetails', preserveNullAndEmptyArrays: true } }
        ]);

        res.json(tours);

    } catch (error) {
        console.error('Error fetching owner tour requests:', error);
        res.status(500).json({ message: 'Server error while fetching tour requests.' });
    }
});

/**
 * @route   GET /api/tours/guest/:userId
 * @desc    Get all tour requests made by a specific guest
 * @access  Private (guest must be logged in)
 */
router.get('/guest/:userId', async (req, res) => {
    try {
        const guestId = req.params.userId;

        const tours = await Tour.find({ guestId: guestId })
            .populate('propertyId', 'title address photoIds') // Correctly populate photoIds, not photoURLs
            .sort({ createdAt: -1 });

        res.json(tours);
    } catch (error) {
        console.error('Error fetching guest tour requests:', error);
        res.status(500).json({ message: 'Server error while fetching your tour requests.' });
    }
});

/**
 * @route   PUT /api/tours/:tourId/status
 * @desc    Update the status of a tour request (Confirm/Cancel)
 * @access  Private (owner must be logged in)
 */
router.put('/:tourId/status', async (req, res) => {
    try {
        const { status, reason } = req.body;
        const { tourId } = req.params;

        if (!['Confirmed', 'Cancelled'].includes(status)) {
            return res.status(400).json({ message: 'Invalid status provided.' });
        }

        const updateData = { status, updatedAt: new Date() };
        if (status === 'Cancelled') {
            updateData.cancellationReason = reason || 'No reason provided.';
        }

        const updatedTour = await Tour.findByIdAndUpdate(
            tourId,
            { $set: updateData },
            { new: true } // Return the updated document
        );

        if (!updatedTour) {
            return res.status(404).json({ message: 'Tour request not found.' });
        }

        res.json(updatedTour);

    } catch (error) {
        console.error('Error updating tour status:', error);
        res.status(500).json({ message: 'Server error while updating tour status.' });
    }
});

export default router;