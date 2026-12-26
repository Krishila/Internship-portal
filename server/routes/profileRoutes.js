const express = require('express');
const router = express.Router();
const db = require('../config/db').promise();
const { verifyToken, checkRole } = require('../middleware/authMiddleware');

const studentOnly = [verifyToken, checkRole(['student'])];

// GET /api/student-profile
router.get('/', studentOnly, async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT u.name, u.email, s.phone, s.address, s.college, s.course, s.semester, s.skills
             FROM users u LEFT JOIN students s ON s.user_id = u.id
             WHERE u.id = ?`,
            [req.user.id]
        );
        res.json(rows[0] || {});
    } catch (err) {
        console.error('Get profile error:', err);
        res.status(500).json({ message: 'Failed to load profile.' });
    }
});

// PUT /api/student-profile
router.put('/', studentOnly, async (req, res) => {
    const text = (value, max) => String(value || '').trim().slice(0, max) || null;
    const semester = Number(req.body.semester) || null;

    if (semester && (!Number.isInteger(semester) || semester < 1 || semester > 8)) {
        return res.status(400).json({ message: 'Semester must be between 1 and 8.' });
    }

    const values = [
        text(req.body.phone, 50),
        text(req.body.address, 255),
        text(req.body.college, 255),
        text(req.body.course, 150),
        semester,
        text(req.body.skills, 500)
    ];

    try {
        await db.query(
            `INSERT INTO students (user_id, phone, address, college, course, semester, skills)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE phone = ?, address = ?, college = ?,
                 course = ?, semester = ?, skills = ?`,
            [req.user.id, ...values, ...values]
        );
        res.json({ message: 'Profile saved.' });
    } catch (err) {
        console.error('Save profile error:', err);
        res.status(500).json({ message: 'Failed to save profile.' });
    }
});

module.exports = router;
