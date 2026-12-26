import React, { useEffect, useState } from "react";
import axios from "axios";
import "./EmployerDashboard.css";
import "./InternshipModal.css";

const API = "http://localhost:5000/api";
const STATUSES = ["Pending", "Submitted", "Shortlisted", "Accepted", "Rejected"];

const authConfig = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
});

const normalizeStatus = (status) => {
    const value = String(status || "Pending").trim().toLowerCase();
    return STATUSES.find((s) => s.toLowerCase() === value) || "Pending";
};

const getApplicationId = (app) => app.id ?? app.app_id;
const getName = (app) => app.student_name || app.full_name || app.name || "N/A";
const getEmail = (app) => app.student_email || app.email || "N/A";
const getPhone = (app) => app.student_phone || app.phone || "N/A";
const getResume = (app) => app.student_resume || app.resume_link || app.resume || null;
const getStatusClass = (status) => `app-status ${normalizeStatus(status).toLowerCase()}`;
const textOrDefault = (value) => (value && value !== "N/A" ? value : "Not specified");

const formatDate = (date) => {
    if (!date) return "N/A";

    let parsed;
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        const [year, month, day] = date.split("-").map(Number);
        parsed = new Date(year, month - 1, day);
    } else {
        parsed = new Date(date);
    }

    return Number.isNaN(parsed.getTime())
        ? "N/A"
        : parsed.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
};

const formatGpa = (gpa) =>
    gpa !== null && gpa !== undefined && gpa !== "" && !Number.isNaN(Number(gpa))
        ? Number(gpa).toFixed(2)
        : "N/A";

const viewResume = (resume) => {
    if (!resume) {
        alert("No CV / Resume available.");
        return;
    }

    try {
        if (resume.startsWith("data:")) {
            const [header, data] = resume.split(",");
            const mime = header.match(/:(.*?);/)?.[1] || "application/octet-stream";
            const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
            const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
            window.open(url, "_blank", "noopener,noreferrer");
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            return;
        }

        const url = resume.startsWith("http")
            ? resume
            : `http://localhost:5000/uploads/${resume.replace(/^\/+/, "")}`;
        window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
        console.error("Resume opening error:", error);
        alert("Unable to open CV / Resume.");
    }
};

const MatchBadge = ({ percent }) =>
    percent === null || percent === undefined ? null : (
        <span className={`badge ${percent >= 50 ? "bg-success" : "bg-secondary"}`}>
            {percent}% match
        </span>
    );

export default function EmployerDashboard() {
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState("");
    const [selectedApp, setSelectedApp] = useState(null);
    const [interviewApp, setInterviewApp] = useState(null);
    const [interviews, setInterviews] = useState([]);

    const fetchInterviews = async () => {
        try {
            const response = await axios.get(`${API}/interviews/employer`, authConfig());
            setInterviews(response.data?.interviews || []);
        } catch (error) {
            console.error("Fetch interviews error:", error.response?.data || error.message);
        }
    };

    const fetchApplications = async () => {
        if (!localStorage.getItem("token")) {
            setErrorMsg("Please login again.");
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            const response = await axios.get(`${API}/applications`, authConfig());
            const body = response.data;
            const data = Array.isArray(body) ? body : body?.applications || body?.data || [];
            setApplications(data);
            setErrorMsg("");
        } catch (error) {
            console.error("Fetch applications error:", error.response?.data || error.message);
            setApplications([]);
            setErrorMsg(error.response?.data?.message || "Failed to load applications.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchApplications();
        fetchInterviews();
    }, []);

    const handleStatusChange = async (appId, newStatus) => {
        if (!appId) {
            alert("Application ID is missing.");
            return false;
        }

        try {
            await axios.put(`${API}/applications/${appId}/status`, { status: newStatus }, authConfig());

            const update = (app) =>
                String(getApplicationId(app)) === String(appId) ? { ...app, status: newStatus } : app;

            setApplications((previous) => previous.map(update));
            setSelectedApp((previous) => (previous ? update(previous) : null));
            alert(`Application status updated to ${newStatus}.`);
            return true;
        } catch (error) {
            console.error("Update status error:", error.response?.data || error.message);
            alert(error.response?.data?.message || "Failed to update application status.");
            return false;
        }
    };

    // Shortlisted opens the interview form first
    const changeStatus = (app, status) => {
        if (status === "Shortlisted") setInterviewApp(app);
        else handleStatusChange(getApplicationId(app), status);
    };

    const submitInterview = async (e) => {
        e.preventDefault();
        const details = Object.fromEntries(new FormData(e.target));
        const appId = getApplicationId(interviewApp);

        // 1. Status must be Shortlisted before scheduling
        if (normalizeStatus(interviewApp.status) !== "Shortlisted") {
            const updated = await handleStatusChange(appId, "Shortlisted");
            if (!updated) return;
            setInterviewApp({ ...interviewApp, status: "Shortlisted" });
        }

        // 2. Save the interview
        try {
            const isOnline = details.mode === "Online";
            await axios.post(
                `${API}/interviews`,
                {
                    application_id: appId,
                    interview_date: details.interview_date,
                    interview_time: details.interview_time,
                    mode: details.mode,
                    meeting_link: isOnline ? details.place : null,
                    location: isOnline ? null : details.place,
                    notes: details.notes,
                },
                authConfig()
            );
            alert("Interview scheduled successfully.");
            setInterviewApp(null);
            fetchInterviews();
        } catch (error) {
            console.error("Schedule interview error:", error.response?.data || error.message);
            alert(error.response?.data?.message || "Failed to schedule interview.");
        }
    };

    const getInterview = (app) =>
        interviews.find(
            (iv) =>
                String(iv.application_id) === String(getApplicationId(app)) &&
                iv.status !== "Cancelled"
        );

    const statusOptions = STATUSES.map((s) => <option key={s} value={s}>{s}</option>);

    if (loading) {
        return (
            <div className="employer-dashboard">
                <div className="dashboard-loading">
                    <div className="loading-spinner"></div>
                    <p>Loading applications...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="employer-dashboard">
            <div className="dashboard-header">
                <div>
                    <h2>Employer Dashboard</h2>
                    <p>Review candidate information and manage student applications.</p>
                </div>
                <div className="application-count">
                    <span>Total Applications</span>
                    <strong>{applications.length}</strong>
                </div>
            </div>

            {errorMsg && (
                <div className="dashboard-error">
                    {errorMsg}
                    <button type="button" onClick={fetchApplications} className="retry-btn">Retry</button>
                </div>
            )}

            <div className="applicants-card">
                <div className="applicants-card-header">
                    <div>
                        <h3>Manage Applicants</h3>
                        <p>Applicants with the best skill match are listed first.</p>
                    </div>
                </div>

                <div className="applicants-table-wrapper">
                    <table className="applicants-table">
                        <thead>
                            <tr>
                                <th className="col-number">#</th>
                                <th className="col-candidate">Candidate</th>
                                <th className="col-email">Email</th>
                                <th className="col-phone">Phone</th>
                                <th className="col-education">Education</th>
                                <th className="col-gpa">GPA</th>
                                <th className="col-skills">Skills</th>
                                <th className="col-experience">Experience</th>
                                <th className="col-internship">Internship</th>
                                <th className="col-date">Applied</th>
                                <th className="col-resume">Resume</th>
                                <th className="col-status">Status</th>
                                <th className="col-action">Action</th>
                                <th className="col-details">Details</th>
                            </tr>
                        </thead>
                        <tbody>
                            {applications.length > 0 ? (
                                applications.map((app, index) => {
                                    const id = getApplicationId(app);
                                    const name = getName(app);
                                    const resume = getResume(app);
                                    const status = normalizeStatus(app.status);

                                    return (
                                        <tr key={id || index}>
                                            <td className="number-cell">{index + 1}</td>
                                            <td>
                                                <div className="candidate-cell">
                                                    <div className="candidate-avatar">{name.charAt(0).toUpperCase()}</div>
                                                    <div className="candidate-info">
                                                        <div className="candidate-name">{name}</div>
                                                        <div className="candidate-label">Applicant</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td><span className="email-text">{getEmail(app)}</span></td>
                                            <td><span className="phone-text">{getPhone(app)}</span></td>
                                            <td><div className="education-text">{textOrDefault(app.education)}</div></td>
                                            <td><span className="gpa-value">{formatGpa(app.gpa)}</span></td>
                                            <td>
                                                <div className="table-description" title={textOrDefault(app.skills)}>
                                                    {textOrDefault(app.skills)}
                                                </div>
                                                <MatchBadge percent={app.match_percent} />
                                            </td>
                                            <td>
                                                <div className="table-description" title={textOrDefault(app.experience)}>
                                                    {textOrDefault(app.experience)}
                                                </div>
                                            </td>
                                            <td>
                                                <div className="internship-title">
                                                    {app.internship_title || app.title || "N/A"}
                                                </div>
                                            </td>
                                            <td>
                                                <span className="date-text">
                                                    {formatDate(app.applied_at || app.applied_date)}
                                                </span>
                                            </td>
                                            <td>
                                                {resume ? (
                                                    <button type="button" className="view-cv-btn" onClick={() => viewResume(resume)}>
                                                        <span className="cv-icon">↗</span>
                                                        View CV
                                                    </button>
                                                ) : (
                                                    <span className="no-cv">No CV</span>
                                                )}
                                            </td>
                                            <td>
                                                <span className={getStatusClass(status)}>
                                                    <span className="status-dot"></span>
                                                    {status}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="action-buttons">
                                                    <select value={status} className="status-select"
                                                        onChange={(e) => changeStatus(app, e.target.value)}>
                                                        {statusOptions}
                                                    </select>
                                                    {status === "Shortlisted" && !getInterview(app) && (
                                                        <button type="button" className="view-details-btn" onClick={() => setInterviewApp(app)}>
                                                            Set Interview
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td>
                                                <button type="button" className="view-details-btn" onClick={() => setSelectedApp(app)}>
                                                    View Details
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="14" className="no-applications">
                                        <div className="empty-icon">📄</div>
                                        <strong>No applications found</strong>
                                        <p>Student applications will appear here.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {selectedApp && (
                <div className="modal-backdrop" onClick={() => setSelectedApp(null)}>
                    <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <div className="candidate-cell">
                                <div className="candidate-avatar lg">
                                    {getName(selectedApp).charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <h3>{getName(selectedApp)}</h3>
                                    <p className="modal-subtitle">
                                        Applied for{" "}
                                        <strong>{selectedApp.internship_title || selectedApp.title || "N/A"}</strong>
                                    </p>
                                    <MatchBadge percent={selectedApp.match_percent} />
                                </div>
                            </div>
                            <button type="button" className="modal-close-btn" onClick={() => setSelectedApp(null)}>
                                &times;
                            </button>
                        </div>

                        <div className="modal-meta-grid">
                            {[
                                ["Email", getEmail(selectedApp)],
                                ["Phone", getPhone(selectedApp)],
                                ["Education", selectedApp.education || "Not specified"],
                                ["GPA", formatGpa(selectedApp.gpa)],
                                ["Applied Date", formatDate(selectedApp.applied_at || selectedApp.applied_date)],
                                ["Status", normalizeStatus(selectedApp.status)],
                            ].map(([label, value]) => (
                                <div className="meta-box" key={label}>
                                    <span>{label}</span>
                                    <strong>{value}</strong>
                                </div>
                            ))}
                        </div>

                        {getInterview(selectedApp) && (
                            <div className="modal-section">
                                <h4>Interview</h4>
                                <p>
                                    {formatDate(getInterview(selectedApp).interview_date)},{" "}
                                    {getInterview(selectedApp).interview_time},{" "}
                                    {getInterview(selectedApp).mode},{" "}
                                    {getInterview(selectedApp).meeting_link || getInterview(selectedApp).location}
                                </p>
                            </div>
                        )}

                        <div className="modal-section">
                            <h4>Skills</h4>
                            <p>{selectedApp.skills || "Not specified"}</p>
                        </div>

                        <div className="modal-section">
                            <h4>Experience</h4>
                            <p>{selectedApp.experience || "Not specified"}</p>
                        </div>

                        {selectedApp.cover_letter && (
                            <div className="modal-section">
                                <h4>Cover Letter</h4>
                                <p>{selectedApp.cover_letter}</p>
                            </div>
                        )}

                        <div className="modal-footer">
                            <div className="modal-actions-left">
                                {getResume(selectedApp) ? (
                                    <button type="button" className="view-cv-btn" onClick={() => viewResume(getResume(selectedApp))}>
                                        ↗ Open CV / Resume
                                    </button>
                                ) : (
                                    <span className="no-cv">No CV uploaded</span>
                                )}
                            </div>
                            <div className="modal-actions-right">
                                <select value={normalizeStatus(selectedApp.status)} className="status-select"
                                    onChange={(e) => changeStatus(selectedApp, e.target.value)}>
                                    {statusOptions}
                                </select>
                                <button type="button" className="close-secondary-btn" onClick={() => setSelectedApp(null)}>
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {interviewApp && (
                <div className="job-modal-bg" style={{ zIndex: 3000 }}>
                    <form className="job-modal" onSubmit={submitInterview}>
                        <h3>Schedule interview: {getName(interviewApp)}</h3>
                        <p>Date <input type="date" name="interview_date" required /></p>
                        <p>Time <input type="time" name="interview_time" required /></p>
                        <p>
                            Mode{" "}
                            <select name="mode">
                                <option>Online</option>
                                <option>Offline</option>
                            </select>
                        </p>
                        <p>Link / Address <input type="text" name="place" required /></p>
                        <p>Notes <input type="text" name="notes" /></p>
                        <button type="submit" className="details-btn">Save</button>
                        <button type="button" className="details-btn" onClick={() => setInterviewApp(null)}>
                            Cancel
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}