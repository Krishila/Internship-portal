const express = require("express");

const router = express.Router();

const interviewController =
    require("../controllers/interviewController");

const { verifyToken } =
    require("../middleware/authMiddleware");

// Employer - schedule interview
router.post(
    "/",
    verifyToken,
    interviewController.scheduleInterview
);

// Employer - get interviews
router.get(
    "/employer",
    verifyToken,
    interviewController.getEmployerInterviews
);

// Student - get interviews
router.get(
    "/student",
    verifyToken,
    interviewController.getStudentInterviews
);

// Employer - cancel interview
router.put(
    "/:id/cancel",
    verifyToken,
    interviewController.cancelInterview
);

module.exports = router;