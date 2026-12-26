const express = require("express");
const router = express.Router();

const db = require("../config/db");
const { verifyToken } = require("../middleware/authMiddleware");


// =====================================================
// GET EMPLOYER APPLICATIONS
// GET /api/employer/applications
// =====================================================

router.get("/applications", verifyToken, (req, res) => {

    const employerId = req.user.id;

    const query = `
        SELECT
            a.id AS id,
            a.student_id AS student_id,

            a.full_name AS full_name,
            a.phone AS phone,
            a.address AS address,
            a.education AS education,
            a.gpa AS gpa,
            a.skills AS skills,
            a.experience AS experience,
            a.resume_link AS resume_link,

            a.status AS status,

            COALESCE(u.email, '') AS email,

            i.id AS internship_id,
            i.title AS internship_title,

            a.applied_at AS applied_at,
            a.applied_date AS applied_date

        FROM applications a

        INNER JOIN internships i
            ON a.internship_id = i.id

        LEFT JOIN students s
            ON a.student_id = s.id

        LEFT JOIN users u
            ON s.user_id = u.id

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
                success: false,
                message: "Failed to load applications.",
                error: err.message
            });
        }

        return res.json({
            success: true,
            applications: results
        });
    });
});


// =====================================================
// UPDATE APPLICATION STATUS
// PUT /api/employer/applications/:id/status
// =====================================================

router.put(
    "/applications/:id/status",
    verifyToken,
    (req, res) => {

        const appId = req.params.id;
        const employerId = req.user.id;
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

        if (!status || !allowedStatuses.includes(status)) {

            return res.status(400).json({
                success: false,
                message: "Invalid application status."
            });
        }


        // =================================================
        // FIND APPLICATION
        // AND CHECK EMPLOYER OWNERSHIP
        // =================================================

        const getApplicationQuery = `
            SELECT
                a.id,
                a.student_id,
                a.user_id,
                a.full_name,
                a.status AS old_status,

                i.id AS internship_id,
                i.title AS internship_title,
                i.posted_by

            FROM applications a

            INNER JOIN internships i
                ON a.internship_id = i.id

            WHERE a.id = ?
              AND i.posted_by = ?
        `;


        db.query(
            getApplicationQuery,
            [appId, employerId],
            (getErr, applications) => {

                if (getErr) {

                    console.error(
                        "GET APPLICATION ERROR:",
                        getErr
                    );

                    return res.status(500).json({
                        success: false,
                        message: "Failed to find application.",
                        error: getErr.message
                    });
                }


                // =================================================
                // APPLICATION NOT FOUND
                // =================================================

                if (
                    !applications ||
                    applications.length === 0
                ) {

                    return res.status(404).json({
                        success: false,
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
                                success: false,
                                message:
                                    "Failed to update application status.",
                                error: updateErr.message
                            });
                        }


                        // =================================================
                        // NOTIFICATION TITLE
                        // =================================================

                        let notificationTitle =
                            "Application Status Updated";


                        // =================================================
                        // NOTIFICATION MESSAGE
                        // =================================================

                        let notificationMessage =
                            `Your application for "${application.internship_title}" has been updated.`;


                        // =================================================
                        // SHORTLISTED
                        // =================================================

                        if (status === "Shortlisted") {

                            notificationTitle =
                                "Application Shortlisted ⭐";

                            notificationMessage =
                                `Congratulations! Your application for "${application.internship_title}" has been shortlisted. Please wait for interview details.`;
                        }


                        // =================================================
                        // ACCEPTED
                        // =================================================

                        else if (status === "Accepted") {

                            notificationTitle =
                                "Application Accepted 🎉";

                            notificationMessage =
                                `Congratulations! Your application for "${application.internship_title}" has been accepted.`;
                        }


                        // =================================================
                        // REJECTED
                        // =================================================

                        else if (status === "Rejected") {

                            notificationTitle =
                                "Application Status Updated";

                            notificationMessage =
                                `Your application for "${application.internship_title}" has been rejected.`;
                        }


                        // =================================================
                        // SUBMITTED
                        // =================================================

                        else if (status === "Submitted") {

                            notificationTitle =
                                "Application Submitted";

                            notificationMessage =
                                `Your application for "${application.internship_title}" has been marked as submitted.`;
                        }


                        // =================================================
                        // PENDING
                        // =================================================

                        else if (status === "Pending") {

                            notificationTitle =
                                "Application Status Updated";

                            notificationMessage =
                                `Your application for "${application.internship_title}" is pending review.`;
                        }


                        // =================================================
                        // CREATE STUDENT NOTIFICATION
                        // =================================================

                        if (!application.student_id) {

                            return res.json({
                                success: true,
                                message:
                                    "Status updated successfully, but student information was not found.",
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
                            SELECT
                                s.user_id,
                                ?,
                                ?
                            FROM students s
                            WHERE s.id = ?
                        `;


                        db.query(
                            notificationQuery,
                            [
                                notificationTitle,
                                notificationMessage,
                                application.student_id
                            ],
                            (notificationErr) => {

                                if (notificationErr) {

                                    console.error(
                                        "STUDENT NOTIFICATION ERROR:",
                                        notificationErr
                                    );

                                    return res.json({
                                        success: true,
                                        message:
                                            "Status updated successfully, but notification could not be created.",
                                        status: status
                                    });
                                }


                                // =================================================
                                // SUCCESS
                                // =================================================

                                return res.json({
                                    success: true,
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
// EXPORT ROUTER
// =====================================================

module.exports = router;