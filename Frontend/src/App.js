import React, { useState, useEffect } from 'react';
import axios from 'axios';

import Login from './components/Login';
import Register from './components/Register';
import Internships from './components/Internships';
import MyApplications from './components/MyApplications';
import ApplyForm from './components/ApplyForm';
import AdminPanel from './components/AdminVerification';
import AdminDashboard from './components/AdminDashboard';
import EmployerDashboard from './components/EmployerDashboard';
import EmployerPostedJobs from './components/EmployerPostedJobs';
import Notifications from './components/Notifications';
import StudentHome from './components/StudentHome';
import StudentProfile from './components/StudentProfile';
import AdminUsers from './components/AdminUsers';
import AdminEmployers from './components/AdminEmployers';


// =====================================================
// ADMIN APPLICATIONS
// =====================================================

const statusBadges = {
  accepted: ['bg-success', 'Accepted'],
  rejected: ['bg-danger', 'Rejected'],
  shortlisted: ['bg-info text-dark', 'Shortlisted'],
  'under review': ['bg-warning text-dark', 'Under Review'],
  review: ['bg-warning text-dark', 'Under Review'],
  submitted: ['bg-primary', 'Submitted']
};

const formatDate = (date) => {
  const parsed = new Date(date);
  return !date || isNaN(parsed.getTime()) ? 'N/A' : parsed.toLocaleDateString();
};

const viewResume = (resume) => {
  if (!resume) {
    alert('Resume/CV not available.');
    return;
  }

  // Base64 resume (PDF wa image duitai khulcha)
  if (resume.startsWith('data:')) {
    const [header, data] = resume.split(',');
    const mime = header.match(/:(.*?);/)?.[1] || 'application/octet-stream';
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }

  const url = /^https?:\/\//.test(resume) ? resume : `http://localhost:5000/uploads/${resume}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

function AdminApplications() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchApplications = async () => {
    try {
      setLoading(true);
      setError('');

      const token = localStorage.getItem('token');
      if (!token) {
        setError('Admin login session not found.');
        return;
      }

      const response = await axios.get('http://localhost:5000/api/admin/applications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setApplications(response.data?.applications || []);
    } catch (err) {
      console.error('Admin applications error:', err.response?.data || err.message);
      setError(err.response?.data?.message || 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, []);

  const getStatusBadge = (status) => {
    const [color, label] =
      statusBadges[String(status || '').toLowerCase()] || ['bg-secondary', 'Pending'];
    return <span className={`badge ${color}`}>{label}</span>;
  };

  const wrap = { maxWidth: '180px', whiteSpace: 'normal' };

  if (loading) {
    return (
      <div className="container py-4 text-center">
        <div className="spinner-border text-primary" role="status" />
        <p className="mt-3 text-muted">Loading applications...</p>
      </div>
    );
  }

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h2 className="fw-bold mb-1">All Applications</h2>
          <p className="text-muted mb-0">Overview of student internship applications.</p>
        </div>
        <button type="button" className="btn btn-outline-primary" onClick={fetchApplications}>
          🔄 Refresh
        </button>
      </div>

      {error ? (
        <div className="alert alert-danger">{error}</div>
      ) : (
        <>
          <div className="mb-3">
            <span className="badge bg-dark fs-6">Total Applications: {applications.length}</span>
          </div>

          <div className="card border-0 shadow-sm">
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-dark">
                    <tr>
                      {['#', 'Candidate', 'Email', 'Phone', 'Education', 'GPA', 'Skills',
                        'Experience', 'Internship', 'Company', 'Applied', 'Resume', 'Status'
                      ].map((heading) => <th key={heading}>{heading}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {applications.length > 0 ? (
                      applications.map((a, index) => (
                        <tr key={a.id || a.application_id || index}>
                          <td>{index + 1}</td>
                          <td><strong>{a.candidate || a.student_name || a.full_name || 'N/A'}</strong></td>
                          <td>{a.email || a.student_email || 'N/A'}</td>
                          <td>{a.phone || 'N/A'}</td>
                          <td>{a.education || 'N/A'}</td>
                          <td>{a.gpa ?? 'N/A'}</td>
                          <td><div style={wrap}>{a.skills || 'N/A'}</div></td>
                          <td><div style={wrap}>{a.experience || 'N/A'}</div></td>
                          <td><strong>{a.internship || a.internship_title || 'N/A'}</strong></td>
                          <td>{a.company || 'N/A'}</td>
                          <td>{formatDate(a.applied_date || a.applied_at)}</td>
                          <td>
                            {a.resume_link ? (
                              <button type="button" className="btn btn-sm btn-outline-primary"
                                onClick={() => viewResume(a.resume_link)}>
                                View CV
                              </button>
                            ) : (
                              <span className="text-muted">N/A</span>
                            )}
                          </td>
                          <td>{getStatusBadge(a.status)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="13" className="text-center py-5">
                          <h5>No Applications Found</h5>
                          <p className="text-muted mb-0">No student has applied for an internship yet.</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}


// =====================================================
// MAIN APP
// =====================================================

const startViews = {
  student: 'home',
  employer: 'employer-posted-jobs',
  admin: 'admin-dashboard'
};

// Navbar ko link haru: [view, label]
const navLinks = {
  student: [
    ['home', 'Home'],
    ['internships', 'Internships'],
    ['applications', 'My Applications'],
    ['profile', 'Profile'],
    ['notifications', 'Notifications']
  ],
  employer: [
    ['employer-posted-jobs', 'Dashboard'],
    ['internships', 'Internships'],
    ['employer-dashboard', 'Applicants'],
    ['notifications', 'Notifications']
  ],
  admin: [
    ['admin-dashboard', 'Dashboard'],
    ['admin-employers', 'Companies'],
    ['admin-verification', 'Internships'],
    ['admin-users', 'Users'],
    ['admin-applications', 'Applications'],
    ['notifications', 'Notifications']
  ]
};

const getStoredUser = () => {
  try {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');

    if (!token || !user) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      return null;
    }
    return user;
  } catch {
    return null;
  }
};

function App() {
  const [currentUser, setCurrentUser] = useState(getStoredUser);
  const [view, setView] = useState(
    () => startViews[(getStoredUser()?.role || '').toLowerCase()] || 'login'
  );
  const [viewHistory, setViewHistory] = useState([]);
  const [selectedInternship, setSelectedInternship] = useState(null);

  const isLoggedIn = !!currentUser;
  const role = (currentUser?.role || '').toLowerCase();
  const isStudent = role === 'student';
  const isEmployer = role === 'employer';
  const isAdmin = role === 'admin';

  const navigateTo = (nextView) => {
    if (nextView === view) return;
    setViewHistory((previous) => [...previous, view]);
    setView(nextView);
  };

  const handleBack = () => {
    if (viewHistory.length > 0) {
      setView(viewHistory[viewHistory.length - 1]);
      setViewHistory((previous) => previous.slice(0, -1));
      return;
    }
    if (startViews[role]) setView(startViews[role]);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setCurrentUser(null);
    setView('login');
    setViewHistory([]);
    setSelectedInternship(null);
  };

  const handleLoginSuccess = (loggedInUser) => {
    const user = loggedInUser || getStoredUser();
    if (!user) {
      alert('User data missing.');
      return;
    }

    const startView = startViews[(user.role || '').toLowerCase()];
    if (!startView) {
      alert('Invalid user role.');
      handleLogout();
      return;
    }

    setCurrentUser(user);
    setViewHistory([]);
    setView(startView);
  };

  const handleApplyClick = (internship) => {
    setSelectedInternship(internship);
    navigateTo('apply');
  };

  return (
    <div className="App">

      {isLoggedIn && (
        <nav className="navbar navbar-expand-lg navbar-dark bg-dark mb-4 px-4 shadow-sm">
          <div className="container-fluid">
            <span
              className="navbar-brand fw-bold"
              style={{ cursor: 'pointer' }}
              onClick={() => startViews[role] && navigateTo(startViews[role])}
            >
              Internship Portal
              {isAdmin && <span className="badge bg-danger ms-2 font-monospace">Admin</span>}
            </span>

            <div className="collapse navbar-collapse justify-content-end">
              <div className="navbar-nav align-items-center">
                {(navLinks[role] || []).map(([target, label]) => (
                  <button
                    key={target}
                    type="button"
                    className="btn btn-link text-light text-decoration-none me-2"
                    onClick={() => navigateTo(target)}
                  >
                    {label}
                  </button>
                ))}
                <button type="button" className="btn btn-danger btn-sm ms-3 px-3" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            </div>
          </div>
        </nav>
      )}

      <div className="container">

        {isLoggedIn && view !== 'home' && (
          <button type="button" className="back-arrow" onClick={handleBack}
            aria-label="Go back" title="Go back">
            ←
          </button>
        )}

        {!isLoggedIn ? (
          view === 'register' ? (
            <Register
              onRegisterSuccess={() => setView('login')}
              onSwitchToLogin={() => setView('login')}
            />
          ) : (
            <Login
              onLoginSuccess={handleLoginSuccess}
              onSwitchToRegister={() => setView('register')}
            />
          )
        ) : (
          <>
            {view === 'home' && isStudent && (
              <StudentHome
                user={currentUser}
                onBrowseInternships={() => navigateTo('internships')}
                onViewApplications={() => navigateTo('applications')}
                onViewNotifications={() => navigateTo('notifications')}
              />
            )}
            {view === 'internships' && (isStudent || isEmployer) && (
              <Internships onApplyClick={handleApplyClick} />
            )}
            {view === 'applications' && isStudent && <MyApplications />}
            {view === 'profile' && isStudent && <StudentProfile />}
            {view === 'notifications' && (isStudent || isEmployer || isAdmin) && <Notifications />}
            {view === 'apply' && isStudent && (
              <ApplyForm
                internship={selectedInternship}
                onCancel={() => navigateTo('internships')}
                onSuccess={() => navigateTo('applications')}
              />
            )}
            {view === 'employer-posted-jobs' && isEmployer && <EmployerPostedJobs />}
            {view === 'employer-dashboard' && isEmployer && <EmployerDashboard />}
            {view === 'admin-dashboard' && isAdmin && <AdminDashboard onNavigate={navigateTo} />}
            {view === 'admin-verification' && isAdmin && <AdminPanel />}
            {view === 'admin-users' && isAdmin && <AdminUsers />}
            {view === 'admin-employers' && isAdmin && <AdminEmployers />}
            {view === 'admin-applications' && isAdmin && <AdminApplications />}
          </>
        )}
      </div>
    </div>
  );
}

export default App;