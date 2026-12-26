import React, { useState } from 'react';
import axios from 'axios';
import './ApplyForm.css';

const emptyForm = {
  full_name: '',
  address: '',
  phone: '',
  education: '',
  college: '',
  gpa: '',
  skills: '',
  experience_level: '',
  experience: '',
  resume_link: ''
};

const programs = ['BSc CSIT', 'BIT', 'BCA', 'BE Computer', 'BIM', 'BBA'];

const experienceLevels = [
  'No experience',
  'Less than 6 months',
  '6 to 12 months',
  'More than 1 year'
];

const ApplyForm = ({ internship, onCancel, onSuccess }) => {
  const token = localStorage.getItem('token');
  const minGpa = Number(internship?.min_gpa) || 0;

  const [appData, setAppData] = useState(emptyForm);
  const [skillInput, setSkillInput] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const skillList = appData.skills ? appData.skills.split(', ') : [];

  // =========================
  // HANDLE INPUT CHANGE
  // =========================
  const handleChange = (e) => {
    const { name, value } = e.target;

    setAppData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  // =========================
  // SKILLS
  // =========================
  const addSkill = () => {
    const list = [...skillList];

    skillInput.split(',').forEach((item) => {
      const skill = item.trim();
      const exists = list.some((s) => s.toLowerCase() === skill.toLowerCase());
      if (skill && !exists) list.push(skill);
    });

    setAppData((prev) => ({ ...prev, skills: list.join(', ') }));
    setSkillInput('');
  };

  const removeSkill = (skill) => {
    setAppData((prev) => ({
      ...prev,
      skills: skillList.filter((s) => s !== skill).join(', ')
    }));
  };

  const handleSkillKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill();
    }
  };

  // =========================
  // HANDLE RESUME UPLOAD
  // =========================
  const handleFileChange = (e) => {
    const file = e.target.files[0];

    if (!file) return;

    // Allow only PDF and images
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
      alert('Please upload a PDF, JPG, JPEG, PNG, or WEBP file.');
      e.target.value = '';
      return;
    }

    // Optional file size limit: 5MB
    if (file.size > 5 * 1024 * 1024) {
      alert('Resume file size must be less than 5MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onloadend = () => {
      setAppData((prev) => ({
        ...prev,
        resume_link: reader.result
      }));

      setPreviewUrl(reader.result);
    };

    reader.readAsDataURL(file);
  };

  // =========================
  // SUBMIT APPLICATION
  // =========================
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Check internship
    if (!internship?.id) {
      alert('Internship information is missing.');
      return;
    }

    // Check token
    if (!token) {
      alert('Please login first.');
      return;
    }

    // Check resume
    if (!appData.resume_link) {
      alert('Please upload your Resume/CV.');
      return;
    }

    // Check skills
    if (!appData.skills.trim()) {
      alert('Please enter your skills.');
      return;
    }

    // Check education
    if (!appData.education.trim()) {
      alert('Please enter your education.');
      return;
    }

    // Check GPA
    if (appData.gpa === '') {
      alert('Please enter your GPA.');
      return;
    }

    const gpaValue = Number(appData.gpa);

    if (Number.isNaN(gpaValue) || gpaValue < 0 || gpaValue > 4) {
      alert('GPA must be between 0 and 4.');
      return;
    }

    if (gpaValue < minGpa) {
      alert(`Minimum GPA ${minGpa} is required for this internship.`);
      return;
    }

    // Check experience
    if (!appData.experience_level) {
      alert('Please select your experience.');
      return;
    }

    setSubmitting(true);

    try {
      const education = [appData.education.trim(), appData.college.trim()]
        .filter(Boolean)
        .join(' - ');

      const experience = [appData.experience_level, appData.experience.trim()]
        .filter(Boolean)
        .join(': ');

      const applicationData = {
        internship_id: internship.id,

        full_name: appData.full_name.trim(),
        address: appData.address.trim(),
        phone: appData.phone.trim(),

        education,
        gpa: gpaValue,
        skills: appData.skills.trim(),
        experience,

        resume_link: appData.resume_link
      };

      console.log('Submitting application:', {
        ...applicationData,
        resume_link: applicationData.resume_link
          ? '[Resume Uploaded]'
          : ''
      });

      const res = await axios.post(
        'http://localhost:5000/api/applications/apply',
        applicationData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      alert(
        res.data.message ||
        'Application submitted successfully!'
      );

      // Clear form after successful application
      setAppData(emptyForm);
      setSkillInput('');
      setPreviewUrl(null);

      // Go back / refresh application list
      if (onSuccess) {
        onSuccess(res.data);
      }

    } catch (err) {
      console.error('Application error:', err);

      if (err.response) {
        console.error('Server response:', err.response.data);
        console.error('Status:', err.response.status);
      }

      alert(
        err.response?.data?.message ||
        'Failed to submit application.'
      );

    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="apply-card-container">

      <h2>
        Apply for {internship?.title || 'Internship'}
      </h2>

      <form
        onSubmit={handleSubmit}
        className="standard-apply-form"
      >

        {/* FULL NAME */}
        <div className="form-group">
          <label>Full Name</label>
          <input
            type="text"
            name="full_name"
            placeholder="Full Name"
            value={appData.full_name}
            onChange={handleChange}
            required
          />
        </div>

        {/* ADDRESS */}
        <div className="form-group">
          <label>Address</label>
          <input
            type="text"
            name="address"
            placeholder="Address"
            value={appData.address}
            onChange={handleChange}
            required
          />
        </div>

        {/* PHONE */}
        <div className="form-group">
          <label>Phone</label>
          <input
            type="tel"
            name="phone"
            placeholder="98XXXXXXXX"
            pattern="9[678][0-9]{8}"
            title="10 digit ko mobile number lekhnus"
            value={appData.phone}
            onChange={handleChange}
            required
          />
        </div>

        {/* EDUCATION */}
        <div className="form-group">
          <label>Education</label>
          <input
            type="text"
            name="education"
            list="program-list"
            placeholder="e.g. BSc CSIT, BIT, BCA"
            value={appData.education}
            onChange={handleChange}
            required
          />
          <datalist id="program-list">
            {programs.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>

        {/* COLLEGE */}
        <div className="form-group">
          <label>College Name</label>
          <input
            type="text"
            name="college"
            placeholder="College Name"
            value={appData.college}
            onChange={handleChange}
            required
          />
        </div>

        {/* GPA */}
        <div className="form-group">
          <label>GPA</label>
          <input
            type="number"
            name="gpa"
            placeholder="e.g. 3.50"
            min={minGpa}
            max="4"
            step="0.01"
            value={appData.gpa}
            onChange={handleChange}
            required
          />
          {minGpa > 0 && <small>Minimum GPA required: {minGpa}</small>}
        </div>

        {/* SKILLS */}
        <div className="form-group">
          <label>Skills</label>

          {skillList.length > 0 && (
            <div className="skill-chips">
              {skillList.map((skill) => (
                <button
                  type="button"
                  className="skill-chip"
                  key={skill}
                  onClick={() => removeSkill(skill)}
                  aria-label={`Remove ${skill}`}
                >
                  {skill} ×
                </button>
              ))}
            </div>
          )}

          <input
            type="text"
            placeholder="Type a skill and press Enter"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={handleSkillKeyDown}
            onBlur={addSkill}
            required={skillList.length === 0}
          />
          <small>e.g. React, Node.js, MySQL</small>
        </div>

        {/* EXPERIENCE */}
        <div className="form-group">
          <label>Experience</label>
          <select
            name="experience_level"
            value={appData.experience_level}
            onChange={handleChange}
            required
          >
            <option value="">Select experience</option>
            {experienceLevels.map((level) => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label>Projects / Work Details (optional)</label>
          <textarea
            name="experience"
            placeholder="Describe your projects, training or previous work"
            value={appData.experience}
            onChange={handleChange}
            rows="3"
          />
        </div>

        {/* RESUME */}
        <div className="form-group">
          <label>Upload Resume/CV</label>

          <input
            type="file"
            accept="image/*,.pdf"
            onChange={handleFileChange}
            required
          />

          <small>
            Accepted: PDF, JPG, JPEG, PNG, WEBP — Max 5MB
          </small>

          {previewUrl && (
            <div style={{ marginTop: '10px' }}>
              <small
                style={{
                  color: '#64748b',
                  display: 'block',
                  marginBottom: '6px'
                }}
              >
                Resume Preview:
              </small>

              {previewUrl.startsWith('data:image') ? (
                <img
                  src={previewUrl}
                  alt="Resume Preview"
                  style={{
                    maxWidth: '100%',
                    maxHeight: '180px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1'
                  }}
                />
              ) : (
                <p>Resume uploaded successfully.</p>
              )}
            </div>
          )}
        </div>

        {/* BUTTONS */}
        <div className="form-actions">
          <button
            type="submit"
            className="btn-primary-submit"
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Submit Application'}
          </button>

          <button
            type="button"
            className="btn-secondary-cancel"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
        </div>

      </form>
    </div>
  );
};

export default ApplyForm;