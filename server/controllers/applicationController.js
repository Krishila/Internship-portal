const db = require("../config/db");
const promiseDb = db.promise();
const { sendEmailToUser } = require("../utils/sendEmail");

const ALLOWED_STATUSES = ["Pending", "Submitted", "Shortlisted", "Accepted", "Rejected"];

const normalizeStatus = (status) => {
    const value = String(status || "").trim().toLowerCase();
    return ALLOWED_STATUSES.find((item) => item.toLowerCase() === value) || "Pending";
};

const roleOf = (req) => String(req.user?.role || "").trim().toLowerCase();

const fail = (res, code, message) => res.status(code).json({ success: false, message });

const serverError = (res, label, message, error) => {
    console.error(label, error);
    return res.status(500).json({ success: false, message, error: error.message });
};


// ======================================================
// SKILL MATCH + RANKING
// ======================================================
const toList = (text) =>
    String(text || "")
        .split(",")
        .map((s) => s.toLowerCase().replace(/[^a-z0-9+#]/g, "").replace(/^(.{2,})js$/, "$1"))
        .filter(Boolean);

// Dherai match bhako mathi, barabar bhaye GPA herne
const rankApplicants = (rows) =>
    rows
        .map((row) => {
            const mine = new Set(toList(row.skills));
            const required = [...new Set(toList(row.required_skills))];
            const match = required.length
                ? Math.round((required.filter((s) => mine.has(s)).length / required.length) * 100)
                : null;
            return { ...row, match_percent: match };
        })
        .sort(
            (a, b) =>
                (b.match_percent || 0) - (a.match_percent || 0) ||
                Number(b.gpa || 0) - Number(a.gpa || 0)
        );


// ======================================================
// HELPERS
// ======================================================
const createNotification = async (userId, title, message, type = "application") => {
    try {
        const id = Number(userId);
        if (!Number.isInteger(id) || id <= 0) return null;

        const [result] = await promiseDb.query(
            `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
             VALUES (?, ?, ?, ?, 0, NOW())`,
            [id, title, message, type]
        );
        return result.insertId;
    } catch (error) {
        console.error("CREATE NOTIFICATION ERROR:", error);
        return null;
    }
};

const addHistory = async (applicationId, oldStatus, newStatus, userId) => {
    try {
        await promiseDb.query(
            `INSERT INTO application_status_history
             (application_id, old_status, new_status, changed_by, changed_at)
             VALUES (?, ?, ?, ?, NOW())`,
            [applicationId, oldStatus, newStatus, userId]
        );
    } catch (error) {
        console.error("STATUS HISTORY ERROR:", error);
    }
};

const APPLICATION_COLUMNS = `
    a.id, a.student_id, a.internship_id,
    a.full_name, a.phone, a.address, a.education, a.skills, a.experience, a.gpa,
    a.resume_link, a.resume_link AS resume,
    a.status, a.applied_at
`;


// ======================================================
// 1. APPLY TO INTERNSHIP
// ======================================================
exports.applyToInternship = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) return fail(res, 401, "Please login first.");

        const {
            internship_id, full_name, phone, address, education,
            skills, experience, gpa, resume_link
        } = req.body;

        if (!internship_id) return fail(res, 400, "Internship ID is required.");
        if (!full_name) return fail(res, 400, "Full name is required.");
        if (!phone) return fail(res, 400, "Phone number is required.");
        if (!resume_link) return fail(res, 400, "Resume is required.");

        const [studentRows] = await promiseDb.query(
            `SELECT s.id AS student_id, u.id AS user_id
             FROM students s INNER JOIN users u ON s.user_id = u.id
             WHERE s.user_id = ? LIMIT 1`,
            [userId]
        );
        if (!studentRows.length) return fail(res, 404, "Student profile not found.");
        const student = studentRows[0];

        const [internshipRows] = await promiseDb.query(
            `SELECT id, title, deadline, posted_by, is_approved, verification_status
             FROM internships WHERE id = ? LIMIT 1`,
            [internship_id]
        );
        if (!internshipRows.length) return fail(res, 404, "Internship not found.");
        const internship = internshipRows[0];

        const approved =
            Number(internship.is_approved) === 1 &&
            String(internship.verification_status || "").trim().toLowerCase() === "verified";
        if (!approved) return fail(res, 403, "This internship has not been approved by admin.");

        // Deadline ko din bhari apply garna milcha
        if (internship.deadline) {
            const deadline = new Date(internship.deadline);
            deadline.setHours(23, 59, 59, 999);
            if (new Date() > deadline) return fail(res, 400, "Application deadline has passed.");
        }

        const [existing] = await promiseDb.query(
            "SELECT id FROM applications WHERE student_id = ? AND internship_id = ? LIMIT 1",
            [student.student_id, internship_id]
        );
        if (existing.length) return fail(res, 409, "You have already applied for this internship.");

        const safeGpa = gpa === undefined || gpa === null || gpa === "" ? 0 : Number(gpa);
        if (Number.isNaN(safeGpa) || safeGpa < 0 || safeGpa > 4) {
            return fail(res, 400, "GPA must be between 0 and 4.");
        }

        const [result] = await promiseDb.query(
            `INSERT INTO applications
             (student_id, internship_id, full_name, phone, address, education,
              skills, experience, gpa, resume_link, status, applied_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', NOW())`,
            [
                student.student_id, internship_id, full_name, phone,
                address || "N/A", education || "N/A", skills || "N/A",
                experience || "N/A", safeGpa, resume_link
            ]
        );

        await addHistory(result.insertId, null, "Pending", userId);

        await createNotification(
            internship.posted_by,
            "New Application",
            `${full_name} has applied for your internship "${internship.title}".`
        );
        await createNotification(
            student.user_id,
            "Application Submitted",
            `Your application for "${internship.title}" has been submitted successfully.`
        );

        return res.status(201).json({
            success: true,
            message: "Application submitted successfully.",
            application_id: result.insertId
        });
    } catch (error) {
        return serverError(res, "APPLY INTERNSHIP ERROR:", "Failed to submit application.", error);
    }
};


// ======================================================
// 2. GET STUDENT APPLICATIONS
// ======================================================
exports.getStudentApplications = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) return fail(res, 401, "Unauthorized.");

        const [rows] = await promiseDb.query(
            `SELECT ${APPLICATION_COLUMNS}, a.applied_at AS applied_date,
                    i.title, i.company, i.location, i.stipend, i.deadline
             FROM applications a
             INNER JOIN students s ON a.student_id = s.id
             INNER JOIN internships i ON a.internship_id = i.id
             WHERE s.user_id = ?
             ORDER BY a.applied_at DESC`,
            [userId]
        );

        return res.json({ success: true, applications: rows });
    } catch (error) {
        return serverError(res, "GET STUDENT APPLICATIONS ERROR:", "Failed to fetch applications.", error);
    }
};


// ======================================================
// 3. GET APPLICATION STATUS HISTORY
// ======================================================
exports.getApplicationStatusHistory = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) return fail(res, 401, "Unauthorized.");

        const [owned] = await promiseDb.query(
            `SELECT a.id FROM applications a
             INNER JOIN students s ON a.student_id = s.id
             WHERE a.id = ? AND s.user_id = ? LIMIT 1`,
            [req.params.id, userId]
        );
        if (!owned.length) return fail(res, 403, "You are not allowed to view this application.");

        const [history] = await promiseDb.query(
            `SELECT id, application_id, old_status, new_status, changed_by, changed_at
             FROM application_status_history
             WHERE application_id = ?
             ORDER BY changed_at ASC`,
            [req.params.id]
        );

        return res.json({ success: true, history });
    } catch (error) {
        return serverError(res, "GET APPLICATION HISTORY ERROR:", "Failed to fetch application history.", error);
    }
};


// ======================================================
// 4. UPDATE APPLICATION STATUS
// ======================================================
exports.updateApplicationStatus = async (req, res) => {
    try {
        const userId = req.user?.id;
        const role = roleOf(req);
        const applicationId = req.params.id;

        if (!userId) return fail(res, 401, "Unauthorized.");
        if (role !== "employer" && role !== "admin") {
            return fail(res, 403, "Only employer or admin can update application status.");
        }

        const newStatus = normalizeStatus(req.body?.status);

        const [rows] = await promiseDb.query(
            `SELECT a.student_id, a.status, i.title, i.posted_by
             FROM applications a
             INNER JOIN internships i ON a.internship_id = i.id
             WHERE a.id = ? LIMIT 1`,
            [applicationId]
        );
        if (!rows.length) return fail(res, 404, "Application not found.");
        const application = rows[0];

        if (role === "employer" && Number(application.posted_by) !== Number(userId)) {
            return fail(res, 403, "You are not allowed to update this application.");
        }

        const oldStatus = normalizeStatus(application.status);
        if (oldStatus === newStatus) {
            return res.json({
                success: true,
                message: `Application is already ${newStatus}.`,
                status: newStatus
            });
        }

        await promiseDb.query("UPDATE applications SET status = ? WHERE id = ?", [newStatus, applicationId]);
        await addHistory(applicationId, oldStatus, newStatus, userId);

        const [studentRows] = await promiseDb.query(
            "SELECT user_id FROM students WHERE id = ? LIMIT 1",
            [application.student_id]
        );

        if (studentRows.length) {
            const studentUserId = studentRows[0].user_id;
            const job = `"${application.title}"`;

            const texts = {
                Accepted: ["Application Accepted", `Congratulations! You have been selected for ${job}.`],
                Rejected: ["Application Rejected", `Your application for ${job} has been rejected.`],
                Shortlisted: ["Application Shortlisted", `Your application for ${job} has been shortlisted.`],
                Pending: ["Application Under Review", `Your application for ${job} is currently under review.`],
                Submitted: ["Application Submitted", `Your application for ${job} has been submitted successfully.`]
            };
            const [title, message] = texts[newStatus];

            await createNotification(studentUserId, title, message, "application_status");

            // Selected, Rejected ra Shortlisted huda email
            if (["Accepted", "Rejected", "Shortlisted"].includes(newStatus)) {
                sendEmailToUser(studentUserId, title, message);
            }
        }

        return res.json({
            success: true,
            message: "Application status updated successfully.",
            status: newStatus
        });
    } catch (error) {
        return serverError(res, "UPDATE APPLICATION STATUS ERROR:", "Failed to update application status.", error);
    }
};


// ======================================================
// 5. GET ALL APPLICATIONS
// ======================================================
exports.getAllApplications = async (req, res) => {
    try {
        const userId = req.user?.id;
        const role = roleOf(req);
        if (!userId) return fail(res, 401, "Unauthorized.");

        let query = `
            SELECT ${APPLICATION_COLUMNS},
                   i.title, i.company, i.location, i.stipend, i.deadline, i.required_skills,
                   s.user_id AS student_user_id,
                   u.name AS student_name, u.email AS student_email
            FROM applications a
            INNER JOIN students s ON a.student_id = s.id
            INNER JOIN users u ON s.user_id = u.id
            INNER JOIN internships i ON a.internship_id = i.id
        `;
        const params = [];

        if (role === "employer") {
            query += " WHERE i.posted_by = ?";
            params.push(userId);
        } else if (role === "student") {
            query += " WHERE s.user_id = ?";
            params.push(userId);
        }
        query += " ORDER BY a.applied_at DESC";

        const [rows] = await promiseDb.query(query, params);

        return res.json({
            success: true,
            applications: role === "employer" ? rankApplicants(rows) : rows
        });
    } catch (error) {
        return serverError(res, "GET ALL APPLICATIONS ERROR:", "Failed to fetch applications.", error);
    }
};


// ======================================================
// 6. GET APPLICATIONS BY INTERNSHIP
// ======================================================
exports.getApplicationsByInternship = async (req, res) => {
    try {
        const userId = req.user?.id;
        const role = roleOf(req);
        const { internshipId } = req.params;

        if (!userId) return fail(res, 401, "Unauthorized.");
        if (role === "student") return fail(res, 403, "Students cannot view internship applicants.");

        const [internshipRows] = await promiseDb.query(
            "SELECT posted_by FROM internships WHERE id = ? LIMIT 1",
            [internshipId]
        );
        if (!internshipRows.length) return fail(res, 404, "Internship not found.");

        if (role === "employer" && Number(internshipRows[0].posted_by) !== Number(userId)) {
            return fail(res, 403, "You are not allowed to view these applications.");
        }

        const [rows] = await promiseDb.query(
            `SELECT ${APPLICATION_COLUMNS}, i.required_skills,
                    s.user_id AS student_user_id,
                    u.name AS student_name, u.email AS student_email
             FROM applications a
             INNER JOIN students s ON a.student_id = s.id
             INNER JOIN users u ON s.user_id = u.id
             INNER JOIN internships i ON a.internship_id = i.id
             WHERE a.internship_id = ?`,
            [internshipId]
        );

        return res.json({ success: true, applications: rankApplicants(rows) });
    } catch (error) {
        return serverError(
            res,
            "GET APPLICATIONS BY INTERNSHIP ERROR:",
            "Failed to fetch internship applications.",
            error
        );
    }
};