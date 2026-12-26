const nodemailer = require('nodemailer');
const db = require('../config/db');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
});

// Email fail bhaye pani main kaam rokidaina
const sendEmail = async (to, subject, text) => {
    try {
        await transporter.sendMail({
            from: `"Internship Portal" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text
        });
        return true;
    } catch (err) {
        console.error('Email error:', err.message);
        return false;
    }
};

const sendEmailToUser = async (userId, subject, text) => {
    try {
        const [rows] = await db.promise().query('SELECT email FROM users WHERE id = ?', [userId]);
        if (rows[0]?.email) await sendEmail(rows[0].email, subject, text);
    } catch (err) {
        console.error('Email lookup error:', err.message);
    }
};

module.exports = { sendEmail, sendEmailToUser };