
const express = require("express");
const router = express.Router();
const { verifyToken, checkRole } = require("../middleware/authMiddleware");
const db = require("../config/db");

// =====================================================
// PROFILE
// =====================================================

router.get("/profile", verifyToken, (req, res) => {
    res.json({
        message: "Profile data retrieved successfully",
        user: req.user,
    });
});

// =====================================================
// ADMIN PANEL
// =====================================================

router.get(
    "/admin-panel",
    verifyToken,
    checkRole(["admin"]),
    (req, res) => {
        res.json({
            message: "Welcome to the admin panel",
        });
    }
);

// =====================================================
// GET NOTIFICATIONS
// LOGGED-IN USER
// =====================================================

router.get("/notifications", verifyToken, (req, res) => {
    const userId = req.user?.id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "User ID missing from token",
        });
    }

    const query = `
        SELECT
            id,
            user_id,
            title,
            message,
            type,
            is_read,
            created_at
        FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
    `;

    db.query(query, [userId], (err, notifications) => {
        if (err) {
            console.error("Error fetching notifications:", err);

            return res.status(500).json({
                success: false,
                message: "Failed to load notifications",
            });
        }

        return res.status(200).json(notifications || []);
    });
});

// =====================================================
// MARK SINGLE NOTIFICATION AS READ
// =====================================================

router.put("/notifications/:id/read", verifyToken, (req, res) => {
    const userId = req.user?.id;
    const notificationId = Number(req.params.id);

    if (
        !userId ||
        !Number.isInteger(notificationId) ||
        notificationId <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid user or notification ID",
        });
    }

    const query = `
        UPDATE notifications
        SET is_read = 1
        WHERE id = ? AND user_id = ?
    `;

    db.query(query, [notificationId, userId], (err, result) => {
        if (err) {
            console.error("Error marking notification as read:", err);

            return res.status(500).json({
                success: false,
                message: "Failed to update notification",
            });
        }

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Notification not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Notification marked as read",
        });
    });
});

// =====================================================
// MARK ALL NOTIFICATIONS AS READ
// =====================================================

router.put("/notifications/read-all", verifyToken, (req, res) => {
    const userId = req.user?.id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "User ID missing from token",
        });
    }

    const query = `
        UPDATE notifications
        SET is_read = 1
        WHERE user_id = ? AND is_read = 0
    `;

    db.query(query, [userId], (err, result) => {
        if (err) {
            console.error("Error marking all notifications as read:", err);

            return res.status(500).json({
                success: false,
                message: "Failed to update notifications",
            });
        }

        return res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            updated: result.affectedRows,
        });
    });
});

// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;
