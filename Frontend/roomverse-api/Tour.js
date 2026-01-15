import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const tourSchema = new Schema({
    propertyId: {
        type: Schema.Types.ObjectId,
        ref: 'Property',
        required: true
    },
    ownerId: {
        type: String, // Firebase UID
        required: true
    },
    guestId: {
        type: String, // Firebase UID
        required: true
    },
    guestName: { type: String, required: true },
    guestEmail: { type: String, required: true },
    guestPhone: { type: String, required: true },
    tourDate: { type: Date, required: true },
    comments: { type: String },
    status: {
        type: String,
        enum: ['Pending', 'Confirmed', 'Cancelled'],
        default: 'Pending'
    },
    cancellationReason: { type: String }
}, { timestamps: true }); // Adds createdAt and updatedAt fields automatically

const Tour = model('Tour', tourSchema);

export default Tour;