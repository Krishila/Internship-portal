const express = require('express');
const router = express.Router();

const Internship = require('../models/Internship');

const {
    verifyToken,
    checkRole
} = require('../middleware/authMiddleware');

const db = require('../config/db');
const promiseDb = db.promise();


// ======================================================
// HELPER: NOTIFY ONE USER
// ======================================================

const notifyUser = async (userId, title, message, type) => {
    if (!userId) return;

    await promiseDb.query(
        `
        INSERT INTO notifications
        (user_id, title, message, type, is_read, created_at)
        VALUES (?, ?, ?, ?, 0, NOW())
        `,
        [userId, title, message, type]
    );
};


// ======================================================
// HELPER: NOTIFY ALL USERS OF A ROLE
// ======================================================

const notifyRole = async (role, title, message, type) => {
    const [result] = await promiseDb.query(
        `
        INSERT INTO notifications
        (user_id, title, message, type, is_read, created_at)
        SELECT id, ?, ?, ?, 0, NOW()
        FROM users
        WHERE LOWER(TRIM(COALESCE(role, ''))) = ?
        `,
        [title, message, type, role]
    );

    return result.affectedRows || 0;
};


// ======================================================
// GET INTERNSHIPS
// ======================================================

router.get('/', verifyToken, async (req, res) => {

    try {

        const internships =
            await Internship.getForUser(
                req.user.id,
                req.user.role
            );

        return res.json(internships);

    } catch (err) {

        console.error('Get internships error:', err);

        return res.status(500).json({
            message: 'Error fetching internships',
            error: err.message
        });
    }
});


// ======================================================
// CREATE INTERNSHIP
// EMPLOYER / ADMIN
// Employer post garda -> ADMIN lai notification
// ======================================================

router.post(
    '/',
    verifyToken,
    checkRole(['employer', 'admin']),
    async (req, res) => {

        try {

            const {
                title,
                company,
                location,
                stipend,
                description,
                deadline,
                education_requirement,
                required_skills,
                minimum_gpa,
                experience_requirement
            } = req.body;

            if (!title || !company || !location || !description) {

                return res.status(400).json({
                    message:
                        'Title, company, location and description are required.'
                });
            }

            const newId =
                await Internship.create({
                    title,
                    company,
                    location,
                    stipend,
                    description,
                    deadline,
                    education_requirement,
                    required_skills,
                    minimum_gpa,
                    experience_requirement,
                    posted_by: req.user.id
                });

            const posterRole =
                String(req.user.role || '')
                    .trim()
                    .toLowerCase();

            // Employer le post gare matra admin lai notification
            if (posterRole === 'employer') {

                try {

                    await notifyRole(
                        'admin',
                        'New Internship Pending',
                        `A new internship "${title}" at "${company}" has been posted and is waiting for admin approval.`,
                        'internship_verification'
                    );

                } catch (adminNotificationError) {

                    console.error(
                        'ADMIN NOTIFICATION ERROR:',
                        adminNotificationError
                    );
                }
            }

            return res.status(201).json({
                success: true,
                message:
                    'Internship posted successfully. It is waiting for admin verification.',
                internshipId: newId,
                verification_status: 'Pending',
                is_approved: 0
            });

        } catch (err) {

            console.error('Create internship error:', err);

            return res.status(500).json({
                success: false,
                message: 'Failed to create internship',
                error: err.message
            });
        }
    }
);


// ======================================================
// ADMIN GET PENDING INTERNSHIPS
// ======================================================

router.get(
    '/admin/pending',
    verifyToken,
    checkRole(['admin']),
    async (req, res) => {

        try {

            const internships = await Internship.getAll();

            const pending =
                internships.filter(item => {

                    const status =
                        String(item.verification_status || '')
                            .trim()
                            .toLowerCase();

                    return status === 'pending';
                });

            return res.json(pending);

        } catch (err) {

            console.error('Get pending internships error:', err);

            return res.status(500).json({
                message: 'Failed to load pending internships',
                error: err.message
            });
        }
    }
);


// ======================================================
// ADMIN VERIFY / REJECT INTERNSHIP
// Approve -> EMPLOYER + ALL STUDENTS
// Reject  -> EMPLOYER
// ======================================================

router.put(
    '/admin/:id/verify',
    verifyToken,
    checkRole(['admin']),
    async (req, res) => {

        try {

            const { id } = req.params;

            const rawStatus =
                String(req.body.status || '')
                    .trim()
                    .toLowerCase();

            let status;

            if (rawStatus === 'verified' || rawStatus === 'approved') {
                status = 'Verified';
            } else if (rawStatus === 'rejected') {
                status = 'Rejected';
            } else {
                return res.status(400).json({
                    message: 'Status must be Verified or Rejected.'
                });
            }

            const internship = await Internship.getById(id);

            if (!internship) {
                return res.status(404).json({
                    message: 'Internship not found.'
                });
            }

            await Internship.updateVerification(id, status);


            // ==================================================
            // VERIFIED
            // ==================================================

            if (status === 'Verified') {

                let studentsNotified = 0;

                // 1. Employer lai
                try {

                    await notifyUser(
                        internship.posted_by,
                        'Internship Approved',
                        `Your internship "${internship.title}" at "${internship.company}" has been approved and is now live.`,
                        'internship_verification'
                    );

                } catch (employerNotificationError) {

                    console.error(
                        'APPROVAL EMPLOYER NOTIFICATION ERROR:',
                        employerNotificationError
                    );
                }

                // 2. Sabai students lai
                try {

                    studentsNotified = await notifyRole(
                        'student',
                        'New Internship Available',
                        `A new internship "${internship.title}" at "${internship.company}" is now available. You can apply from the internships page.`,
                        'internship'
                    );

                } catch (studentNotificationError) {

                    console.error(
                        'APPROVAL STUDENT NOTIFICATION ERROR:',
                        studentNotificationError
                    );
                }

                return res.json({
                    success: true,
                    message:
                        'Internship verified successfully. Employer and students have been notified.',
                    internshipId: id,
                    verification_status: 'Verified',
                    is_approved: 1,
                    notificationsCreated: studentsNotified
                });
            }


            // ==================================================
            // REJECTED
            // ==================================================

            try {

                await notifyUser(
                    internship.posted_by,
                    'Internship Rejected',
                    `Your internship "${internship.title}" at "${internship.company}" has been rejected by the admin.`,
                    'internship_verification'
                );

            } catch (employerNotificationError) {

                console.error(
                    'REJECTION EMPLOYER NOTIFICATION ERROR:',
                    employerNotificationError
                );
            }

            return res.json({
                success: true,
                message:
                    'Internship rejected successfully and employer has been notified.',
                internshipId: id,
                verification_status: 'Rejected',
                is_approved: 0
            });

        } catch (err) {

            console.error('Verify internship error:', err);

            return res.status(500).json({
                message: 'Failed to update internship verification',
                error: err.message
            });
        }
    }
);


module.exports = router;