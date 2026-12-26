const express = require("express");
const router = express.Router();

const db = require("../config/db");
const promiseDb = db.promise();
const { verifyToken, checkRole } = require("../middleware/authMiddleware");
const { sendEmailToUser } = require("../utils/sendEmail");

const adminOnly = [verifyToken, checkRole(["admin"])];
const withId = (rows) => rows.map((row) => ({ ...row, _id: row.id }));
const toStatus = (status) =>
    String(status || "").trim().toLowerCase() === "rejected" ? "Rejected" : "Verified";


// =====================================================
// GET /api/admin/stats
// =====================================================
router.get("/stats", adminOnly, async (req, res) => {
    try {
        const count = async (sql) => {
            const [rows] = await promiseDb.query(sql);
            return Number(rows[0]?.total) || 0;
        };
        const pendingWhere =
            "WHERE verification_status = 'Pending' OR verification_status IS NULL";

        const [users, companies, internships, applications, pendingInternships, pendingCompanies] =
            await Promise.all([
                count("SELECT COUNT(*) AS total FROM users"),
                count("SELECT COUNT(*) AS total FROM employers"),
                count("SELECT COUNT(*) AS total FROM internships"),
                count("SELECT COUNT(*) AS total FROM applications"),
                count(`SELECT COUNT(*) AS total FROM internships ${pendingWhere}`),
                count(`SELECT COUNT(*) AS total FROM employers ${pendingWhere}`)
            ]);

        return res.json({
            success: true,
            users,
            companies,
            internships,
            applications,
            pending: pendingInternships + pendingCompanies,
            pendingInternships,
            pendingCompanies
        });
    } catch (err) {
        console.error("Admin stats error:", err);
        return res.status(500).json({ success: false, message: "Error fetching statistics" });
    }
});


// =====================================================
// GET /api/admin/pending
// =====================================================
router.get("/pending", adminOnly, async (req, res) => {
    try {
        const [internships] = await promiseDb.query(`
            SELECT * FROM internships
            WHERE verification_status = 'Pending' OR verification_status IS NULL
            ORDER BY id DESC
        `);
        const [employers] = await promiseDb.query(`
            SELECT * FROM employers
            WHERE verification_status = 'Pending' OR verification_status IS NULL
            ORDER BY id DESC
        `);

        return res.json({
            success: true,
            internships: withId(internships),
            employers: withId(employers)
        });
    } catch (err) {
        console.error("Pending error:", err);
        return res.status(500).json({
            success: false,
            message: "Error fetching pending items: " + err.message
        });
    }
});


// =====================================================
// GET /api/admin/users
// =====================================================
router.get("/users", adminOnly, async (req, res) => {
    try {
        const [users] = await promiseDb.query(
            "SELECT id, name, email, role FROM users ORDER BY id DESC"
        );
        return res.json({ success: true, users: withId(users) });
    } catch (err) {
        console.error("Get users error:", err);
        return res.status(500).json({
            success: false,
            message: "Error fetching users: " + err.message
        });
    }
});


// =====================================================
// GET /api/admin/employers
// =====================================================
router.get("/employers", adminOnly, async (req, res) => {
    try {
        const [employers] = await promiseDb.query("SELECT * FROM employers ORDER BY id DESC");
        return res.json({ success: true, employers: withId(employers) });
    } catch (err) {
        console.error("Get employers error:", err);
        return res.status(500).json({
            success: false,
            message: "Error fetching employers: " + err.message
        });
    }
});


// =====================================================
// GET /api/admin/applications
// =====================================================
router.get("/applications", adminOnly, async (req, res) => {
    try {
        const [applications] = await promiseDb.query(`
            SELECT
                a.id, a.student_id, a.internship_id,
                a.full_name, a.address, a.phone, a.education, a.gpa,
                a.skills, a.experience, a.resume_link, a.status, a.applied_at,
                s.user_id,
                u.name AS student_name,
                u.email AS student_email,
                i.title AS internship_title,
                i.company AS company,
                i.location AS location,
                i.stipend AS stipend,
                i.deadline AS deadline
            FROM applications a
            LEFT JOIN students s ON a.student_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN internships i ON a.internship_id = i.id
            ORDER BY a.id DESC
        `);

        return res.json({
            success: true,
            applications: applications.map((application) => ({
                ...application,
                _id: application.id,
                application_id: application.id,
                candidate: application.student_name || application.full_name || "N/A",
                email: application.student_email || "N/A",
                internship: application.internship_title || "N/A",
                applied_date: application.applied_at,
                resume: application.resume_link,
                status: application.status || "Pending"
            }))
        });
    } catch (err) {
        console.error("Admin applications error:", err);
        return res.status(500).json({
            success: false,
            message: "Error fetching applications: " + err.message
        });
    }
});


// =====================================================
// PUT /api/admin/internships/:id/verify
// Approve -> EMPLOYER + ALL STUDENTS, Reject -> EMPLOYER
// =====================================================
router.put("/internships/:id/verify", adminOnly, async (req, res) => {
    try {
        const { id } = req.params;
        const finalStatus = toStatus(req.body.status);
        const approved = finalStatus === "Verified";

        const [rows] = await promiseDb.query(
            "SELECT posted_by, title, company FROM internships WHERE id = ?",
            [id]
        );
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: "Internship not found" });
        }

        const postedBy = rows[0].posted_by;
        const jobTitle = rows[0].title || "Internship";
        const company = rows[0].company || "";

        await promiseDb.query(
            "UPDATE internships SET verification_status = ?, is_approved = ? WHERE id = ?",
            [finalStatus, approved ? 1 : 0, id]
        );

        // Employer lai notification + email
        if (postedBy) {
            const title = approved ? "Internship Approved" : "Internship Rejected";
            const message = approved
                ? `Your internship "${jobTitle}" has been approved and is now live.`
                : `Your internship "${jobTitle}" has been rejected by the admin.`;

            sendEmailToUser(postedBy, title, message);

            try {
                await promiseDb.query(
                    `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
                     VALUES (?, ?, ?, ?, 0, NOW())`,
                    [postedBy, title, message, "internship_verification"]
                );
            } catch (err) {
                console.error("Internship employer notification error:", err);
            }
        }

        // Student haru lai notification (approve matra)
        if (approved) {
            try {
                await promiseDb.query(
                    `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
                     SELECT id, ?, ?, ?, 0, NOW()
                     FROM users
                     WHERE LOWER(TRIM(COALESCE(role, ''))) = 'student'`,
                    [
                        "New Internship Available",
                        `A new internship "${jobTitle}"${company ? ` at "${company}"` : ""} is now available. You can apply from the internships page.`,
                        "internship"
                    ]
                );
            } catch (err) {
                console.error("Student broadcast error:", err);
            }
        }

        return res.json({
            success: true,
            message: approved
                ? "Internship approved successfully"
                : "Internship rejected successfully",
            status: finalStatus
        });
    } catch (err) {
        console.error("Verify internship error:", err);
        return res.status(500).json({
            success: false,
            message: "Failed to update internship: " + err.message
        });
    }
});


// =====================================================
// PUT /api/admin/employers/:id/verify
// =====================================================
router.put("/employers/:id/verify", adminOnly, async (req, res) => {
    try {
        const { id } = req.params;
        const finalStatus = toStatus(req.body.status);

        await promiseDb.query(
            "UPDATE employers SET verification_status = ? WHERE id = ?",
            [finalStatus, id]
        );

        try {
            const [empRows] = await promiseDb.query(
                "SELECT user_id FROM employers WHERE id = ?",
                [id]
            );
            const employerUserId = empRows?.[0]?.user_id;

            if (employerUserId) {
                const message = `Your employer account has been ${finalStatus.toLowerCase()}.`;

                sendEmailToUser(employerUserId, "Account Verification", message);

                await promiseDb.query(
                    `INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
                     VALUES (?, ?, ?, ?, 0, NOW())`,
                    [employerUserId, "Account Verification", message, "verification"]
                );
            }
        } catch (err) {
            console.error("Employer notification error:", err);
        }

        return res.json({
            success: true,
            message: finalStatus === "Verified"
                ? "Employer approved successfully"
                : "Employer rejected successfully",
            status: finalStatus
        });
    } catch (err) {
        console.error("Update employer error:", err);
        return res.status(400).json({
            success: false,
            message: "Failed to update employer: " + err.message
        });
    }
});


module.exports = router;