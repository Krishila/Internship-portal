import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API = 'http://localhost:5000/api/student-profile';

const fields = [
  ['phone', 'Phone', 'tel', '98XXXXXXXX'],
  ['address', 'Address', 'text', 'e.g. Kathmandu'],
  ['college', 'College', 'text', 'College name'],
  ['course', 'Course', 'text', 'e.g. BIT, BCA, BSc CSIT'],
  ['semester', 'Semester', 'number', '1 to 8'],
  ['skills', 'Skills', 'text', 'e.g. React, Node.js, MySQL']
];

export default function StudentProfile() {
  const [profile, setProfile] = useState({});
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const config = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
  });

  useEffect(() => {
    axios.get(API, config())
      .then((res) => {
        setProfile(res.data);
        // Profile khali cha bhane sidhai form kholne
        setEditing(!fields.some(([key]) => res.data[key]));
      })
      .catch(() => {
        setFailed(true);
        setMessage('Could not load your profile.');
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      // Duplicate ra khali skill hataune
      const seen = new Set();
      const skills = String(profile.skills || '')
        .split(',')
        .map((skill) => skill.trim())
        .filter((skill) => {
          const key = skill.toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .join(', ');
      const res = await axios.put(API, { ...profile, skills }, config());
      setProfile({ ...profile, skills });
      setEditing(false);
      setFailed(false);
      setMessage(res.data.message);
    } catch (err) {
      setFailed(true);
      setMessage(err.response?.data?.message || 'Could not save your profile.');
    }
  };

  if (loading) return <p className="text-center py-5">Loading...</p>;

  const skillList = String(profile.skills || '').split(',').map((x) => x.trim()).filter(Boolean);

  return (
    <div className="mx-auto py-4" style={{ maxWidth: 640 }}>
      <div className="card border-0 shadow rounded-4 p-4">
        <div className="d-flex align-items-center gap-3 mb-4">
          <div className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fs-3 fw-bold flex-shrink-0"
            style={{ width: 64, height: 64 }}>
            {(profile.name || '?').charAt(0).toUpperCase()}
          </div>
          <div className="flex-grow-1">
            <h4 className="fw-bold mb-0">{profile.name || 'My Profile'}</h4>
            <span className="text-muted">{profile.email}</span>
          </div>
          {!editing && !failed && (
            <button type="button" className="btn btn-outline-primary btn-sm"
              onClick={() => { setEditing(true); setMessage(''); }}>
              Edit Profile
            </button>
          )}
        </div>

        {message && (
          <div className={`alert py-2 ${failed ? 'alert-danger' : 'alert-success'}`}>{message}</div>
        )}

        {!editing ? (
          <>
            <div className="row g-3 mb-3">
              {fields.filter(([key]) => key !== 'skills').map(([key, label]) => (
                <div className="col-sm-6" key={key}>
                  <small className="text-muted d-block">{label}</small>
                  <strong>{profile[key] || 'Not added'}</strong>
                </div>
              ))}
            </div>
            <small className="text-muted d-block mb-1">Skills</small>
            <div className="d-flex flex-wrap gap-2">
              {skillList.length
                ? skillList.map((skill, i) => <span key={i} className="badge bg-primary">{skill}</span>)
                : <strong>Not added</strong>}
            </div>
          </>
        ) : (
        <form onSubmit={save}>
          {fields.map(([key, label, type, placeholder]) => (
            <div className="mb-3" key={key}>
              <label className="form-label small fw-bold">{label}</label>
              <input type={type} className="form-control" placeholder={placeholder}
                min={key === 'semester' ? 1 : undefined}
                max={key === 'semester' ? 8 : undefined}
                value={profile[key] ?? ''}
                onChange={(e) => { setProfile({ ...profile, [key]: e.target.value }); setMessage(''); }} />
            </div>
          ))}
          <button type="submit" className="btn btn-primary w-100 fw-bold">Save Profile</button>
        </form>
        )}
      </div>
    </div>
  );
}
