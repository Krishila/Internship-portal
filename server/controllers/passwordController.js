const bcrypt = require('bcrypt');
const crypto = require('crypto');
const db = require('../config/db');
const { sendEmail } = require('../utils/sendEmail');

const hash = (code) => crypto.createHash('sha256').update(code).digest('hex');

exports.forgotPassword = async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required.' });

    try {
        const code = String(crypto.randomInt(100000, 1000000));

        // 1 minute bhitra naya code pathaudaina
        const [result] = await db.promise().query(
            `UPDATE users
             SET reset_code = ?, reset_expires = DATE_ADD(NOW(), INTERVAL 15 MINUTE), reset_attempts = 0
             WHERE email = ?
               AND (reset_expires IS NULL OR reset_expires < DATE_ADD(NOW(), INTERVAL 14 MINUTE))`,
            [hash(code), email]
        );

        if (result.affectedRows) {
            sendEmail(email, 'Password reset code',
                `Your password reset code is ${code}. It expires in 15 minutes.`);
        }

        // Email registered cha ki chaina bhanne nadekhaune
        res.json({ message: 'If this email is registered, a code has been sent.' });
    } catch (err) {
        console.error('Forgot password error:', err);
        res.status(500).json({ message: 'Something went wrong.' });
    }
};

exports.resetPassword = async (req, res) => {
    const { email, code, password } = req.body;
    if (!email || !code || !password || password.length < 6) {
        return res.status(400).json({ message: 'Email, code and a password of 6+ characters are required.' });
    }

    const invalid = () => res.status(400).json({ message: 'Invalid or expired code.' });

    try {
        // Dherai choti guess garna nadine (max 5)
        const [attempt] = await db.promise().query(
            `UPDATE users SET reset_attempts = reset_attempts + 1
             WHERE email = ? AND reset_expires > NOW() AND reset_attempts < 5`,
            [email]
        );
        if (!attempt.affectedRows) return invalid();

        const [rows] = await db.promise().query('SELECT id, reset_code FROM users WHERE email = ?', [email]);
        if (rows[0].reset_code !== hash(String(code).trim())) return invalid();

        await db.promise().query(
            `UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires = NULL, reset_attempts = 0
             WHERE id = ?`,
            [await bcrypt.hash(password, 10), rows[0].id]
        );
        res.json({ message: 'Password changed. You can log in now.' });
    } catch (err) {
        console.error('Reset password error:', err);
        res.status(500).json({ message: 'Something went wrong.' });
    }
};