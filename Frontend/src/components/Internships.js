import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import MySkills, { matchPercent, missingSkills } from "./MySkills";
import "./Internships.css";
import "./InternshipModal.css";

const API_URL = "http://localhost:5000/api/internships";

const getToday = () => {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
};

const getStoredUser = () => {
    try {
        return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        return {};
    }
};

const initialForm = {
    title: "",
    company: "",
    location: "",
    description: "",
    stipend: "",
    deadline: "",
    education_requirement: "",
    required_skills: "",
    minimum_gpa: "",
    experience_requirement: ""
};

/* Deadline remains open until the end of that day */
const getDeadlineDate = (deadline) => {
    if (!deadline) return null;

    const datePart = String(deadline).split("T")[0];
    let date;

    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        const [year, month, day] = datePart.split("-").map(Number);
        date = new Date(year, month - 1, day, 23, 59, 59, 999);
    } else {
        date = new Date(deadline);
    }

    return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (value) => {
    if (!value) return "Not specified";

    const date = getDeadlineDate(value);
    if (!date) return value;

    return new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
    }).format(date);
};

export default function Internships({ onApplyClick }) {
    const [internships, setInternships] = useState([]);
    const [formData, setFormData] = useState(initialForm);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [locationFilter, setLocationFilter] = useState("");
    const [companyFilter, setCompanyFilter] = useState("");
    const [sortBy, setSortBy] = useState("match");
    const [mySkills, setMySkills] = useState("");
    const [selectedJob, setSelectedJob] = useState(null);
    const [appliedIds, setAppliedIds] = useState([]);
    const [currentTime, setCurrentTime] = useState(new Date());

    useEffect(() => {
        const interval = setInterval(() => setCurrentTime(new Date()), 30000);
        return () => clearInterval(interval);
    }, []);

    const token = localStorage.getItem("token");
    const userRole = String(getStoredUser()?.role || "").toLowerCase();
    const isStudent = userRole === "student";
    const isAuthorizedToPost = userRole === "admin" || userRole === "employer";
    const today = getToday();

    const fetchInternships = useCallback(async () => {
        try {
            setLoading(true);

            const response = await axios.get(API_URL, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });

            setInternships(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.internships || []
            );
        } catch (error) {
            console.error("Failed to load internships:", error);
            setMessage(error.response?.data?.message || "Unable to load internships.");
            setMessageType("error");
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchInternships();
    }, [fetchInternships]);

    // Student le apply gareka internship haru
    useEffect(() => {
        if (!isStudent || !token) return;
        axios
            .get("http://localhost:5000/api/applications/my-applications", {
                headers: { Authorization: `Bearer ${token}` }
            })
            .then((res) =>
                setAppliedIds((res.data.applications || []).map((a) => Number(a.internship_id)))
            )
            .catch((error) => console.error("Failed to load applications:", error));
    }, [isStudent, token]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((previous) => ({ ...previous, [name]: value }));
    };

    const resetForm = () => {
        setFormData(initialForm);
        setMessage("");
        setMessageType("");
    };

    const showError = (text) => {
        setMessage(text);
        setMessageType("error");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage("");
        setMessageType("");

        if (!token) {
            showError("Please login before posting an internship.");
            return;
        }

        if (
            !formData.title.trim() ||
            !formData.company.trim() ||
            !formData.location.trim() ||
            !formData.description.trim() ||
            !formData.deadline
        ) {
            showError("Please fill in all required fields.");
            return;
        }

        if (formData.deadline < today) {
            showError("Deadline cannot be earlier than today.");
            return;
        }

        try {
            setSubmitting(true);

            await axios.post(API_URL, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            });

            setMessage("Internship posted successfully.");
            setMessageType("success");
            setFormData(initialForm);
            await fetchInternships();
        } catch (error) {
            console.error("Failed to post internship:", error);
            showError(error.response?.data?.message || "Failed to post internship.");
        } finally {
            setSubmitting(false);
        }
    };

    const locations = useMemo(
        () => [...new Set(internships.map((i) => i.location).filter(Boolean))].sort(),
        [internships]
    );

    const companies = useMemo(
        () => [...new Set(internships.map((i) => i.company).filter(Boolean))].sort(),
        [internships]
    );

    const isExpired = (deadline) => {
        const date = getDeadlineDate(deadline);
        return date ? currentTime.getTime() > date.getTime() : false;
    };

    const getDeadlineStatus = (deadline) => {
        const date = getDeadlineDate(deadline);
        if (!date) return { text: "Open", className: "status-open" };

        const difference = date.getTime() - currentTime.getTime();

        if (difference < 0) return { text: "Closed", className: "status-closed" };

        if (Math.ceil(difference / (1000 * 60 * 60 * 24)) <= 7) {
            return { text: "Closing Soon", className: "status-soon" };
        }

        return { text: "Open", className: "status-open" };
    };

    const filteredInternships = useMemo(() => {
        const search = searchTerm.trim().toLowerCase();

        const filtered = internships.filter((i) => {
            const text = [
                i.title,
                i.company,
                i.location,
                i.description,
                i.education_requirement,
                i.required_skills,
                i.experience_requirement
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return (
                (!search || text.includes(search)) &&
                (!locationFilter || i.location === locationFilter) &&
                (!companyFilter || i.company === companyFilter)
            );
        });

        const isPast = (value) => (getDeadlineDate(value) || Infinity) < Date.now();

        return filtered.sort((a, b) => {
            // Closed internship sabai bhanda tala
            const closed = Number(isPast(a.deadline)) - Number(isPast(b.deadline));
            if (closed !== 0) return closed;

            if (sortBy === "title" || sortBy === "company") {
                return String(a[sortBy] || "").localeCompare(String(b[sortBy] || ""));
            }
            if (sortBy === "match") {
                const difference =
                    (matchPercent(mySkills, b.required_skills) || 0) -
                    (matchPercent(mySkills, a.required_skills) || 0);
                if (difference !== 0) return difference;
            }
            if (!a.deadline) return 1;
            if (!b.deadline) return -1;
            return new Date(a.deadline) - new Date(b.deadline);
        });
    }, [internships, searchTerm, locationFilter, companyFilter, sortBy, mySkills]);

    const activeCount = internships.filter((i) => !isExpired(i.deadline)).length;
    const closedCount = internships.length - activeCount;

    const clearFilters = () => {
        setSearchTerm("");
        setLocationFilter("");
        setCompanyFilter("");
        setSortBy("match");
    };

    const handleApply = (internship) => {
        if (!isExpired(internship.deadline) && typeof onApplyClick === "function") {
            setSelectedJob(null);
            onApplyClick(internship);
        }
    };

    /* Text input used in the post form */
    const renderInput = (name, label, placeholder, extra = {}, required = false) => (
        <div className="form-group">
            <label htmlFor={name}>
                {label}
                {required && <span>*</span>}
            </label>
            <input
                id={name}
                type="text"
                name={name}
                value={formData[name]}
                onChange={handleChange}
                placeholder={placeholder}
                required={required}
                {...extra}
            />
        </div>
    );

    return (
        <div className="internship-page">
            <section className="internship-header">
                <div>
                    <p className="internship-eyebrow">INTERNSHIP PORTAL</p>
                    <h1>
                        {isAuthorizedToPost ? "Internship Management" : "Find Your Internship"}
                    </h1>
                    <p className="internship-header-text">
                        {isAuthorizedToPost
                            ? "Create and manage internship opportunities for students."
                            : "Explore available internship opportunities and find a suitable position for your career goals."}
                    </p>
                </div>

                <div className="internship-header-stats">
                    <div className="header-stat">
                        <strong>{internships.length}</strong>
                        <span>Total</span>
                    </div>
                    <div className="header-stat">
                        <strong>{activeCount}</strong>
                        <span>Open</span>
                    </div>
                    <div className="header-stat">
                        <strong>{closedCount}</strong>
                        <span>Closed</span>
                    </div>
                </div>
            </section>

            {message && (
                <div
                    className={`internship-message ${
                        messageType === "success" ? "message-success" : "message-error"
                    }`}
                >
                    {message}
                </div>
            )}

            {isAuthorizedToPost && (
                <section className="post-internship-section">
                    <div className="section-heading">
                        <div>
                            <p className="section-label">MANAGEMENT</p>
                            <h2>Post New Internship</h2>
                            <p>Add complete information about the internship opportunity.</p>
                        </div>
                    </div>

                    <form className="internship-form" onSubmit={handleSubmit}>
                        <div className="form-section">
                            <div className="form-section-title">Basic Information</div>
                            <div className="form-grid">
                                {renderInput("title", "Internship Title", "e.g. Frontend Developer Intern", {}, true)}
                                {renderInput("company", "Company", "Company name", {}, true)}
                                {renderInput("location", "Location", "e.g. Kathmandu", {}, true)}
                                {renderInput("stipend", "Stipend", "e.g. NPR 10,000/month")}
                                {renderInput("deadline", "Application Deadline", "", { type: "date", min: today }, true)}
                            </div>
                        </div>

                        <div className="form-section">
                            <div className="form-section-title">Internship Description</div>
                            <div className="form-group">
                                <label htmlFor="description">
                                    Description<span>*</span>
                                </label>
                                <textarea
                                    id="description"
                                    name="description"
                                    value={formData.description}
                                    onChange={handleChange}
                                    placeholder="Describe the internship role, responsibilities and work environment..."
                                    rows="5"
                                    maxLength="1200"
                                    required
                                />
                                <div className="character-count">
                                    {formData.description.length}/1200
                                </div>
                            </div>
                        </div>

                        <div className="form-section">
                            <div className="form-section-title">Candidate Requirements</div>
                            <div className="form-grid">
                                {renderInput("education_requirement", "Education Requirement", "e.g. Bachelor's in IT")}
                                {renderInput("minimum_gpa", "Minimum GPA", "e.g. 2.8", { type: "number", min: "0", max: "4", step: "0.1" })}
                                {renderInput("required_skills", "Required Skills", "e.g. React, MySQL, Git")}
                                {renderInput("experience_requirement", "Experience Requirement", "e.g. No experience required")}
                            </div>
                        </div>

                        <div className="form-actions">
                            <button type="button" className="secondary-btn" onClick={resetForm} disabled={submitting}>
                                Reset
                            </button>
                            <button type="submit" className="primary-btn" disabled={submitting}>
                                {submitting ? "Posting..." : "Post Internship"}
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {isStudent && <MySkills onChange={setMySkills} />}

            {isStudent && (
                <section className="search-section">
                    <div className="search-heading">
                        <div>
                            <p className="section-label">SEARCH OPPORTUNITIES</p>
                            <h2>Available Internships</h2>
                        </div>
                        <p className="result-count">
                            {filteredInternships.length} opportunities found
                        </p>
                    </div>

                    <div className="filter-area">
                        <div className="filter-field search-field">
                            <label>Search</label>
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search title, company, skill..."
                            />
                        </div>

                        <div className="filter-field">
                            <label>Location</label>
                            <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)}>
                                <option value="">All Locations</option>
                                {locations.map((location) => (
                                    <option key={location} value={location}>{location}</option>
                                ))}
                            </select>
                        </div>

                        <div className="filter-field">
                            <label>Company</label>
                            <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}>
                                <option value="">All Companies</option>
                                {companies.map((company) => (
                                    <option key={company} value={company}>{company}</option>
                                ))}
                            </select>
                        </div>

                        <div className="filter-field">
                            <label>Sort By</label>
                            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                                <option value="match">Best Match</option>
                                <option value="deadline">Deadline</option>
                                <option value="title">Title A-Z</option>
                                <option value="company">Company A-Z</option>
                            </select>
                        </div>

                        <button type="button" className="clear-btn" onClick={clearFilters}>
                            Clear
                        </button>
                    </div>
                </section>
            )}

            <section className="internship-list-section">
                {!isStudent && !isAuthorizedToPost && (
                    <div className="general-list-heading">
                        <div>
                            <p className="section-label">OPPORTUNITIES</p>
                            <h2>Internship Listings</h2>
                        </div>
                    </div>
                )}

                {loading ? (
                    <div className="empty-state">
                        <div className="loading-line"></div>
                        <h3>Loading internships...</h3>
                        <p>Please wait while the available opportunities are loaded.</p>
                    </div>
                ) : filteredInternships.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-state-line"></div>
                        <h3>No Internships Found</h3>
                        <p>There are currently no internship opportunities matching your search.</p>
                        {isStudent && (
                            <button type="button" className="secondary-btn" onClick={clearFilters}>
                                Clear Filters
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="internship-grid">
                        {filteredInternships.map((internship) => {
                            const status = getDeadlineStatus(internship.deadline);
                            const expired = isExpired(internship.deadline);
                            const applied = appliedIds.includes(Number(internship.id));
                            const match = isStudent
                                ? matchPercent(mySkills, internship.required_skills)
                                : null;

                            return (
                                <article
                                    className="internship-card"
                                    key={
                                        internship.id ||
                                        internship._id ||
                                        `${internship.title}-${internship.company}`
                                    }
                                >
                                    <div className="card-top">
                                        <div>
                                            <p className="card-company">{internship.company || "Company"}</p>
                                            <h3 className="card-title">{internship.title || "Internship Position"}</h3>
                                            {match !== null && (
                                                <span className={`badge ${match >= 50 ? "bg-success" : "bg-secondary"}`}>
                                                    {match}% skill match
                                                </span>
                                            )}
                                            {match !== null && match < 100 && (
                                                <small className="d-block text-muted mt-1">
                                                    {match === 0 && (
                                                        <span className="d-block">
                                                            You can still apply for this internship.
                                                        </span>
                                                    )}
                                                    Skills to learn:{" "}
                                                    {missingSkills(mySkills, internship.required_skills).map((skill, index) => (
                                                        <React.Fragment key={skill}>
                                                            {index > 0 && ", "}
                                                            <a
                                                                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(skill + " tutorial for beginners")}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                            >
                                                                {skill}
                                                            </a>
                                                        </React.Fragment>
                                                    ))}
                                                </small>
                                            )}
                                        </div>
                                        <span className={`deadline-status ${status.className}`}>
                                            {status.text}
                                        </span>
                                    </div>

                                    <div className="card-details">
                                        <div className="detail-item">
                                            <span className="detail-label">Location</span>
                                            <strong>{internship.location || "Not specified"}</strong>
                                        </div>
                                        <div className="detail-item">
                                            <span className="detail-label">Stipend</span>
                                            <strong>{internship.stipend || "Not specified"}</strong>
                                        </div>
                                        <div className="detail-item">
                                            <span className="detail-label">Deadline</span>
                                            <strong>{formatDate(internship.deadline)}</strong>
                                        </div>
                                    </div>

                                    <button type="button" className="details-btn" onClick={() => setSelectedJob(internship)}>
                                        View Details
                                    </button>

                                    <div className="card-footer">
                                        <div className="deadline-text">
                                            {expired
                                                ? "Applications are closed"
                                                : internship.deadline
                                                ? `Apply before ${formatDate(internship.deadline)}`
                                                : "Applications currently open"}
                                        </div>

                                        {isStudent && (
                                            <button
                                                type="button"
                                                className={`apply-btn ${expired || applied ? "apply-disabled" : ""}`}
                                                disabled={expired || applied}
                                                onClick={() => handleApply(internship)}
                                            >
                                                {applied ? "Applied" : expired ? "Closed" : "Apply Now"}
                                            </button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {selectedJob && (
                <div className="job-modal-bg" onClick={() => setSelectedJob(null)}>
                    <div className="job-modal" onClick={(e) => e.stopPropagation()}>
                        <h3>{selectedJob.title}</h3>

                        {[
                            ["Company", selectedJob.company],
                            ["Location", selectedJob.location],
                            ["Stipend", selectedJob.stipend],
                            ["Deadline", formatDate(selectedJob.deadline)],
                            ["Description", selectedJob.description],
                            ["Education", selectedJob.education_requirement],
                            ["Minimum GPA", selectedJob.minimum_gpa],
                            ["Skills", selectedJob.required_skills],
                            ["Experience", selectedJob.experience_requirement]
                        ].map(([label, value]) => (
                            <div className="job-modal-row" key={label}>
                                <strong>{label}</strong>
                                <p>{value || "Not specified"}</p>
                            </div>
                        ))}

                        <button type="button" className="details-btn" onClick={() => setSelectedJob(null)}>
                            Close
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
