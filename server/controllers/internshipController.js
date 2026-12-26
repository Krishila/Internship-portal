const db = require("../config/db");


// =====================================================
// SCHEDULE INTERVIEW
// POST /api/interviews
// =====================================================

exports.scheduleInterview = (req, res) => {

    const employerId = req.user.id;

    const {
        application_id,
        interview_date,
        interview_time,
        mode,
        meeting_link,
        location,
        notes
    } = req.body;


    console.log("=================================");
    console.log("SCHEDULE INTERVIEW REQUEST");
    console.log("Employer ID:", employerId);
    console.log("Application ID:", application_id);
    console.log("Date:", interview_date);
    console.log("Time:", interview_time);
    console.log("Mode:", mode);
    console.log("Meeting Link:", meeting_link);
    console.log("Location:", location);
    console.log("Notes:", notes);
    console.log("=================================");


    // =================================================
    // VALIDATION
    // =================================================

    if (
        !application_id ||
        !interview_date ||
        !interview_time ||
        !mode
    ) {

        return res.status(400).json({
            success: false,
            message:
                "Application, interview date, interview time and mode are required."
        });
    }


    // =================================================
    // VALIDATE MODE
    // =================================================

    if (!["Online", "Offline"].includes(mode)) {

        return res.status(400).json({
            success: false,
            message: "Invalid interview mode."
        });
    }


    // =================================================
    // CHECK APPLICATION
    // =================================================

    const applicationQuery = `
        SELECT
            a.id,
            a.student_id,
            a.status,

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
        applicationQuery,
        [application_id, employerId],
        (err, results) => {

            if (err) {

                console.error(
                    "APPLICATION CHECK ERROR:",
                    err
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to check application.",
                    error: err.message
                });
            }


            if (!results || results.length === 0) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Application not found or does not belong to this employer."
                });
            }


            const application = results[0];


            console.log(
                "Application found:",
                application
            );


            // =================================================
            // ONLY SHORTLISTED CAN HAVE INTERVIEW
            // =================================================

            if (application.status !== "Shortlisted") {

                return res.status(400).json({
                    success: false,
                    message:
                        "Only shortlisted applications can be scheduled for interview."
                });
            }


            // =================================================
            // STUDENT ID
            // =================================================

            const studentId = application.student_id;


            if (!studentId) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Student ID not found for this application."
                });
            }


            // =================================================
            // CHECK EXISTING INTERVIEW
            // =================================================

            const existingQuery = `
                SELECT id
                FROM interviews
                WHERE application_id = ?
                  AND status = 'Scheduled'
            `;


            db.query(
                existingQuery,
                [application_id],
                (existingErr, existingResults) => {

                    if (existingErr) {

                        console.error(
                            "EXISTING INTERVIEW CHECK ERROR:",
                            existingErr
                        );

                        return res.status(500).json({
                            success: false,
                            message:
                                "Failed to check existing interview.",
                            error: existingErr.message
                        });
                    }


                    if (
                        existingResults &&
                        existingResults.length > 0
                    ) {

                        return res.status(400).json({
                            success: false,
                            message:
                                "An interview is already scheduled for this application."
                        });
                    }


                    // =================================================
                    // INSERT INTERVIEW
                    // =================================================

                    const insertQuery = `
                        INSERT INTO interviews
                        (
                            application_id,
                            student_id,
                            employer_id,
                            interview_date,
                            interview_time,
                            mode,
                            meeting_link,
                            location,
                            notes
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `;


                    const values = [
                        application_id,
                        studentId,
                        employerId,
                        interview_date,
                        interview_time,
                        mode,
                        mode === "Online"
                            ? (meeting_link || null)
                            : null,
                        mode === "Offline"
                            ? (location || null)
                            : null,
                        notes || null
                    ];


                    console.log(
                        "INSERT VALUES:",
                        values
                    );


                    db.query(
                        insertQuery,
                        values,
                        (insertErr, result) => {

                            if (insertErr) {

                                console.error(
                                    "================================="
                                );

                                console.error(
                                    "INSERT INTERVIEW ERROR:"
                                );

                                console.error(insertErr);

                                console.error(
                                    "================================="
                                );


                                return res.status(500).json({
                                    success: false,
                                    message:
                                        "Failed to schedule interview.",
                                    error:
                                        insertErr.message
                                });
                            }


                            console.log(
                                "Interview created:",
                                result.insertId
                            );


                            // =================================================
                            // STUDENT NOTIFICATION
                            // =================================================

                            const notificationTitle =
                                "📅 Interview Scheduled";


                            const notificationMessage =
                                `Your interview for "${application.internship_title}" has been scheduled on ${interview_date} at ${interview_time}.`;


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
                                    studentId
                                ],
                                (notificationErr) => {

                                    if (notificationErr) {

                                        console.error(
                                            "INTERVIEW NOTIFICATION ERROR:",
                                            notificationErr
                                        );

                                        // Interview already created,
                                        // so don't fail the whole request.
                                    }


                                    // =================================================
                                    // SUCCESS
                                    // =================================================

                                    return res.status(201).json({

                                        success: true,

                                        message:
                                            "Interview scheduled successfully.",

                                        interview_id:
                                            result.insertId
                                    });
                                }
                            );
                        }
                    );
                }
            );
        }
    );
};


// =====================================================
// GET EMPLOYER INTERVIEWS
// =====================================================

exports.getEmployerInterviews = (req, res) => {

    const employerId = req.user.id;


    const query = `
        SELECT
            iv.id,
            iv.application_id,
            iv.student_id,
            iv.interview_date,
            iv.interview_time,
            iv.mode,
            iv.meeting_link,
            iv.location,
            iv.notes,
            iv.status,

            a.full_name,

            i.title AS internship_title

        FROM interviews iv

        INNER JOIN applications a
            ON iv.application_id = a.id

        INNER JOIN internships i
            ON a.internship_id = i.id

        WHERE iv.employer_id = ?

        ORDER BY
            iv.interview_date ASC,
            iv.interview_time ASC
    `;


    db.query(
        query,
        [employerId],
        (err, results) => {

            if (err) {

                console.error(
                    "GET EMPLOYER INTERVIEWS ERROR:",
                    err
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to load employer interviews.",
                    error: err.message
                });
            }


            res.json({
                success: true,
                interviews: results
            });
        }
    );
};


// =====================================================
// GET STUDENT INTERVIEWS
// =====================================================

exports.getStudentInterviews = (req, res) => {

    const userId = req.user.id;


    const query = `
        SELECT
            iv.id,
            iv.application_id,
            iv.interview_date,
            iv.interview_time,
            iv.mode,
            iv.meeting_link,
            iv.location,
            iv.notes,
            iv.status,

            i.title AS internship_title

        FROM interviews iv

        INNER JOIN applications a
            ON iv.application_id = a.id

        INNER JOIN internships i
            ON a.internship_id = i.id

        INNER JOIN students s
            ON iv.student_id = s.id

        WHERE s.user_id = ?

        ORDER BY
            iv.interview_date ASC,
            iv.interview_time ASC
    `;


    db.query(
        query,
        [userId],
        (err, results) => {

            if (err) {

                console.error(
                    "GET STUDENT INTERVIEWS ERROR:",
                    err
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to load student interviews.",
                    error: err.message
                });
            }


            res.json({
                success: true,
                interviews: results
            });
        }
    );
};


// =====================================================
// CANCEL INTERVIEW
// =====================================================

exports.cancelInterview = (req, res) => {

    const interviewId = req.params.id;
    const employerId = req.user.id;


    const query = `
        UPDATE interviews
        SET status = 'Cancelled'
        WHERE id = ?
          AND employer_id = ?
    `;


    db.query(
        query,
        [interviewId, employerId],
        (err, result) => {

            if (err) {

                console.error(
                    "CANCEL INTERVIEW ERROR:",
                    err
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to cancel interview.",
                    error: err.message
                });
            }


            if (result.affectedRows === 0) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Interview not found or unauthorized."
                });
            }


            res.json({
                success: true,
                message:
                    "Interview cancelled successfully."
            });
        }
    );
};