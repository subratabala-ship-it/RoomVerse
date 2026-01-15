const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');
const Property = require('../models/Property');

/**
 * @route   GET /api/bookings/guest/:userId
 * @desc    Get all bookings made by a specific guest
 * @access  Private
 */
router.get('/guest/:userId', async (req, res) => {
    try {
        const bookings = await Booking.find({ guestId: req.params.userId })
            .populate('propertyId')
            .sort({ bookingDate: -1 });

        if (!bookings) {
            return res.status(404).json({ message: 'No bookings found for this guest.' });
        }

        const responseData = bookings.map(booking => ({
            _id: booking._id,
            propertyId: booking.propertyId._id,
            propertyTitle: booking.propertyId.title,
            propertyAddress: booking.propertyId.address,
            propertyImage: booking.propertyId.photoURLs ? booking.propertyId.photoURLs[0] : null,
            ownerName: booking.propertyId.owner_name,
            ownerEmail: booking.propertyId.owner_email,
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

/**
 * @route   GET /api/bookings/owner/:userId
 * @desc    Get all bookings for properties owned by a user
 * @access  Private
 */
router.get('/owner/:userId', async (req, res) => {
    try {
        const properties = await Property.find({ ownerId: req.params.userId });
        const propertyIds = properties.map(p => p._id);

        const bookings = await Booking.find({ propertyId: { $in: propertyIds } })
            .populate('propertyId')
            .sort({ bookingDate: -1 });

        if (!bookings) {
            return res.status(404).json({ message: 'No bookings found for this owner.' });
        }

        const responseData = bookings.map(booking => ({
            _id: booking._id,
            propertyId: booking.propertyId._id,
            propertyTitle: booking.propertyId.title,
            propertyAddress: booking.propertyId.address,
            propertyImage: booking.propertyId.photoURLs ? booking.propertyId.photoURLs[0] : null,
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

/**
 * @route   POST /api/bookings
 * @desc    Create a new booking
 * @access  Private
 */
router.post('/', async (req, res) => {
    try {
        const {
            propertyId, guestId, guestName, guestEmail, guestPhone,
            checkIn, amountPaid, paymentMethod, transactionId, orderId
        } = req.body;

        const property = await Property.findById(propertyId);
        if (!property) {
            return res.status(404).json({ message: 'Property not found.' });
        }

        const newBooking = new Booking({
            propertyId,
            ownerId: property.ownerId,
            guestId, guestName, guestEmail, guestPhone,
            checkIn, amountPaid, paymentMethod, transactionId, orderId,
            status: 'Booked'
        });

        await newBooking.save();

        property.status = 'Booked';
        await property.save();

        res.status(201).json({ message: 'Booking created successfully!', booking: newBooking });

    } catch (error) {
        console.error('Error creating booking:', error);
        res.status(500).json({ message: 'Server error while creating booking.' });
    }
});

/**
 * @route   PUT /api/bookings/:id/cancel
 * @desc    Cancel a booking
 * @access  Private
 */
router.put('/:id/cancel', async (req, res) => {
    try {
        const bookingId = req.params.id;
        const { cancelledBy } = req.body;

        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return res.status(404).json({ message: 'Booking not found.' });
        }

        if (booking.status === 'Cancelled') {
            return res.status(400).json({ message: 'This booking has already been cancelled.' });
        }

        booking.status = 'Cancelled';
        await booking.save();

        const property = await Property.findById(booking.propertyId);
        if (property) {
            property.status = 'Available';
            await property.save();
            console.log(`Property ${property._id} status updated to Available.`);
        }

        res.status(200).json({ message: `Booking cancelled successfully by ${cancelledBy}.` });

    } catch (error) {
        console.error('Error cancelling booking:', error);
        res.status(500).json({ message: 'Server error while cancelling booking.' });
    }
});

module.exports = router;