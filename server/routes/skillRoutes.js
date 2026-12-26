const express = require('express');
const router = express.Router();
const db = require('../config/db').promise();
const { verifyToken, checkRole } = require('../middleware/authMiddleware');

const studentOnly = [verifyToken, checkRole(['student'])];

// GET /api/skills
router.get('/', studentOnly, async (req, res) => {
    try {
        const [rows] = await db.query('SELECT skills FROM students WHERE user_id = ?', [req.user.id]);
        res.json({ skills: rows[0]?.skills || '' });
    } catch (err) {
        console.error('Get skills error:', err);
        res.status(500).json({ message: 'Failed to load skills.' });
    }
});

// PUT /api/skills
router.put('/', studentOnly, async (req, res) => {
    try {
        const skills = String(req.body.skills || '').trim().slice(0, 500);
        await db.query(
            `INSERT INTO students (user_id, skills) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE skills = ?`,
            [req.user.id, skills, skills]
        );
        res.json({ skills });
    } catch (err) {
        console.error('Save skills error:', err);
        res.status(500).json({ message: 'Failed to save skills.' });
    }
});

module.exports = router;