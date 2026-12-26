const express = require('express');
const router = express.Router();
const db = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');

// =====================================================
// GET EMPLOYER APPLICATIONS
// =====================================================

router.get('/applications', authMiddleware, (req, res) => {

    const employerId = req.user.id;

    const query = `
        SELECT
            a.id AS app_id,
            a.student_id,
            a.user_id,
            u.name AS student_name,
            u.email AS student_email,
            i.title AS internship_title,
            a.applied_date,
            a.status
        FROM applications a

        LEFT JOIN users u
            ON a.user_id = u.id

        JOIN internships i
            ON a.internship_id = i.id

        WHERE i.posted_by = ?

        ORDER BY a.id DESC
    `;

    db.query(query, [employerId], (err, results) => {

        if (err) {

            console.error(
                "GET EMPLOYER APPLICATIONS ERROR:",
                err
            );

            return res.status(500).json({
                error: err.message
            });
        }

        res.json(results);
    });
});


// =====================================================
// UPDATE APPLICATION STATUS
// =====================================================

router.put(
    '/applications/:id/status',
    authMiddleware,
    (req, res) => {

        const appId = req.params.id;
        const { status } = req.body;


        // =================================================
        // ALLOWED STATUSES
        // =================================================

        const allowedStatuses = [
            "Pending",
            "Submitted",
            "Shortlisted",
            "Accepted",
            "Rejected"
        ];


        // =================================================
        // VALIDATE STATUS
        // =================================================

        if (!allowedStatuses.includes(status)) {

            return res.status(400).json({
                message: "Invalid application status."
            });
        }


        // =================================================
        // FIRST CHECK APPLICATION
        // =================================================

        const getApplicationQuery = `
            SELECT
                a.id,
                a.student_id,
                a.user_id,
                a.full_name,
                i.title AS internship_title,
                i.posted_by
            FROM applications a
            JOIN internships i
                ON a.internship_id = i.id
            WHERE a.id = ?
              AND i.posted_by = ?
        `;


        db.query(
            getApplicationQuery,
            [appId, req.user.id],
            (getErr, applications) => {

                if (getErr) {

                    console.error(
                        "GET APPLICATION ERROR:",
                        getErr
                    );

                    return res.status(500).json({
                        message: "Failed to find application.",
                        error: getErr.message
                    });
                }


                if (
                    !applications ||
                    applications.length === 0
                ) {

                    return res.status(404).json({
                        message:
                            "Application not found or does not belong to this employer."
                    });
                }


                const application = applications[0];


                // =================================================
                // UPDATE STATUS
                // =================================================

                const updateQuery = `
                    UPDATE applications
                    SET status = ?
                    WHERE id = ?
                `;


                db.query(
                    updateQuery,
                    [status, appId],
                    (updateErr) => {

                        if (updateErr) {

                            console.error(
                                "UPDATE APPLICATION STATUS ERROR:",
                                updateErr
                            );

                            return res.status(500).json({
                                message:
                                    "Failed to update application status.",
                                error: updateErr.message
                            });
                        }


                        // =================================================
                        // CREATE NOTIFICATION FOR STUDENT
                        // =================================================

                        const notificationTitle =
                            "Application Status Updated";


                        const notificationMessage =
                            status === "Shortlisted"
                                ? `Your application for "${application.internship_title}" has been shortlisted.`
                                : `Your application for "${application.internship_title}" has been ${status.toLowerCase()}.`;


                        // Student ID can come from student_id
                        // or user_id depending on your application data.

                        const studentUserId =
                            application.user_id;


                        if (!studentUserId) {

                            return res.json({
                                message:
                                    "Status updated successfully.",
                                status: status
                            });
                        }


                        const notificationQuery = `
                            INSERT INTO notifications
                            (
                                user_id,
                                title,
                                message
                            )
                            VALUES (?, ?, ?)
                        `;


                        db.query(
                            notificationQuery,
                            [
                                studentUserId,
                                notificationTitle,
                                notificationMessage
                            ],
                            (notificationErr) => {

                                if (notificationErr) {

                                    console.error(
                                        "NOTIFICATION ERROR:",
                                        notificationErr
                                    );

                                    return res.json({
                                        message:
                                            "Status updated successfully, but notification could not be created.",
                                        status: status
                                    });
                                }


                                return res.json({
                                    message:
                                        "Status updated successfully and student notified.",
                                    status: status
                                });
                            }
                        );
                    }
                );
            }
        );
    }
);


// =====================================================
// EXPORT
// =====================================================

module.exports = router;