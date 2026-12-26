import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import "./AdminDashboard.css";
import AdminChart from "./AdminChart";

const API = "http://localhost:5000/api/admin";

const cards = [
    { key: "users", label: "Total users", page: "admin-users" },
    { key: "companies", label: "Companies", page: "admin-employers" },
    { key: "internships", label: "Internships", page: "admin-verification" },
    { key: "applications", label: "Applications", page: "admin-applications" },
    { key: "pending", label: "Pending approvals", page: "admin-verification" },
];

const formatDate = (date) => {
    const d = new Date(date);
    return !date || Number.isNaN(d.getTime()) ? "N/A" : d.toLocaleDateString();
};

export default function AdminDashboard({ onNavigate }) {
    const [stats, setStats] = useState({});
    const [internships, setInternships] = useState([]);
    const [employers, setEmployers] = useState([]);
    const [tab, setTab] = useState("internships");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [pendingFailed, setPendingFailed] = useState(false);
    const [updatedAt, setUpdatedAt] = useState("");

    const fetchData = useCallback(async () => {
        const token = localStorage.getItem("token");
        if (!token) {
            setError("Admin login session not found. Please log in again.");
            setLoading(false);
            return;
        }

        const config = { headers: { Authorization: `Bearer ${token}` } };
        setLoading(true);
        setError("");

        const [statsRes, pendingRes] = await Promise.allSettled([
            axios.get(`${API}/stats`, config),
            axios.get(`${API}/pending`, config),
        ]);

        const next = statsRes.status === "fulfilled" ? { ...statsRes.value.data } : null;

        if (pendingRes.status === "fulfilled") {
            const data = pendingRes.value.data || {};
            const jobs = Array.isArray(data.internships) ? data.internships : [];
            const firms = Array.isArray(data.employers) ? data.employers : [];
            setInternships(jobs);
            setEmployers(firms);
            if (next) next.pending = jobs.length + firms.length;
        }
        setPendingFailed(pendingRes.status === "rejected");

        if (next) setStats(next);

        const failed = [statsRes, pendingRes].find((r) => r.status === "rejected");
        if (failed) {
            setError(failed.reason.response?.data?.message || "Failed to load dashboard data.");
        } else {
            setUpdatedAt(new Date().toLocaleTimeString());
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const go = (page) => onNavigate?.(page);

    const isJobs = tab === "internships";
    const rows = isJobs ? internships : employers;
    const reviewPage = isJobs ? "admin-verification" : "admin-employers";

    return (
        <div className="ad">
            <header className="ad-header">
                <div>
                    <h1>Admin Dashboard</h1>
                    <p>{updatedAt ? `Last updated at ${updatedAt}` : "Overview of the portal"}</p>
                </div>
                <button type="button" className="ad-btn" onClick={fetchData} disabled={loading}>
                    {loading ? "Refreshing..." : "Refresh"}
                </button>
            </header>

            {error && <div className="ad-error" role="alert">{error}</div>}

            <div className="ad-stats">
                {cards.map(({ key, label, page }) => (
                    <button type="button" key={key} className={`ad-stat ad-${key}`} onClick={() => go(page)}>
                        <strong>{loading ? "..." : stats[key] ?? "-"}</strong>
                        <span>{label}</span>
                    </button>
                ))}
            </div>

            <AdminChart stats={stats} />

            <section className="ad-panel">
                <div className="ad-panel-head">
                    <h2>Pending approvals</h2>
                    <div className="ad-tabs">
                        <button type="button" className={isJobs ? "active" : ""}
                            onClick={() => setTab("internships")}>
                            Internships ({internships.length})
                        </button>
                        <button type="button" className={!isJobs ? "active" : ""}
                            onClick={() => setTab("companies")}>
                            Companies ({employers.length})
                        </button>
                    </div>
                </div>

                {loading ? (
                    <p className="ad-empty">Loading...</p>
                ) : pendingFailed ? (
                    <p className="ad-empty">Could not load pending approvals. Press Refresh to try again.</p>
                ) : rows.length === 0 ? (
                    <p className="ad-empty">Nothing waiting for approval.</p>
                ) : (
                    <div className="ad-table">
                        <table>
                            <thead>
                                <tr>
                                    <th>{isJobs ? "Title" : "Company"}</th>
                                    <th>{isJobs ? "Company" : "Email"}</th>
                                    <th>{isJobs ? "Posted" : "Status"}</th>
                                    <th aria-label="Action" />
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => (
                                    <tr key={row.id || row._id}>
                                        <td>
                                            {isJobs
                                                ? row.title || "Untitled internship"
                                                : row.company_name || row.name || row.company || "Company"}
                                        </td>
                                        <td>{(isJobs ? row.company : row.email) || "N/A"}</td>
                                        <td>
                                            {isJobs
                                                ? formatDate(row.created_at)
                                                : row.verification_status || "Pending"}
                                        </td>
                                        <td>
                                            <button type="button" className="ad-btn ad-primary"
                                                onClick={() => go(reviewPage)}>
                                                Review
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}