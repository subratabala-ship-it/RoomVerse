import nodemailer from 'nodemailer';

// --- Startup Check for Email Credentials ---
if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn('⚠️  Warning: EMAIL_USER or EMAIL_PASS not found in .env file.');
    console.warn('📧  Feedback email functionality will not work until they are set.');
}


function getTransporter() {
    // --- CRITICAL RUNTIME CHECK ---
    // This is the most important check. If this fails, the email cannot be sent.
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.error('🔴 FATAL: Nodemailer is missing credentials. Check your .env file.');
        throw new Error('Server is not configured for sending emails. EMAIL_USER or EMAIL_PASS is missing.');
    }
    
    // Create a new transporter for every call to ensure settings are fresh.
    // This is crucial for debugging.
    return nodemailer.createTransport({
            host: 'smtp.gmail.com', // More reliable than using 'service'
            port: 587,
            secure: false, // Use 'true' for port 465, 'false' for other ports like 587
            // --- FIX FOR ENETUNREACH ---
            // Force the connection to use IPv4. This is a common solution when
            // the server environment has issues resolving or routing IPv6 addresses.
            family: 4,
            // --- ADD DETAILED LOGGING ---
            // These options will print a detailed connection log to the terminal,
            // which will help us diagnose the exact point of failure.
            logger: true,
            debug: true,
            auth: {
                user: process.env.EMAIL_USER, // Your Gmail address from .env
                pass: process.env.EMAIL_PASS, // Your App Password from .env
            },
    });
}

/**
 * Verifies the connection to the SMTP server.
 * This should be called once at server startup to check credentials and connectivity.
 */
export async function verifyEmailConnection() {
    try {
        // This will throw an error if credentials are not set, which is caught below.
        const emailTransporter = getTransporter();
        await emailTransporter.verify();
        console.log('✅ SMTP connection verified successfully. Ready to send emails.');
    } catch (error) {
        // The error from getTransporter() or verify() will be caught here.
        console.error('❌ SMTP connection failed. Emails will not be sent.');
        console.error(`   Reason: ${error.message}`);
        console.error('   Check your network connection, firewall, or .env file for correct EMAIL_USER and EMAIL_PASS.');
    }
}

/**
 * Sends a feedback email.
 * @param {string} feedbackMessage - The feedback content from the user.
 */
export async function sendFeedbackEmail(feedbackMessage) {
    const mailOptions = {
        from: `"RoomVerse Feedback" <${process.env.EMAIL_USER}>`, // Sender address
        to: 'subratabala137@gmail.com', // Your personal email where you want to receive feedback
        subject: 'New Feedback from RoomVerse Website', // Subject line
        text: `You have received new feedback:\n\n"${feedbackMessage}"`, // Plain text body
        html: `<p>You have received new feedback:</p><blockquote><i>“${feedbackMessage}”</i></blockquote>`, // HTML body
    };

    try {
        const emailTransporter = getTransporter();
        await emailTransporter.sendMail(mailOptions);
        console.log('Feedback email sent successfully.');
    } catch (error) {
        console.error('Error sending feedback email:', error);
        throw new Error('Could not send feedback email.');
    }
}