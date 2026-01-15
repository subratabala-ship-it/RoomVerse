const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

// Import route handlers
const propertyRoutes = require('./routes/properties');
const apiRoutes = require('./Frontend/server'); 

const app = express();
const PORT = process.env.PORT || 5002;

app.use(cors());


app.use(express.json());


app.use('/uploads', express.static('uploads'));


const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/roomverse';

mongoose.connect(MONGO_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
})
.then(() => console.log('MongoDB connected successfully.'))
.catch(err => console.error('MongoDB connection error:', err));


app.use('/api/properties', propertyRoutes);


app.use('/api', apiRoutes);


app.get('/', (req, res) => {
    res.send('RoomVerse API is running!');
});


app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).send('Something broke!');
});


app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});