import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API = 'http://localhost:5000/api/skills';

// "React.js", "react js", "ReactJS" sabai lai "react" banaune
const toList = (text) =>
  String(text || '')
    .split(',')
    .map((s) => s.toLowerCase().replace(/[^a-z0-9+#]/g, '').replace(/^(.{2,})js$/, '$1'))
    .filter(Boolean);

export const matchPercent = (mySkills, requiredSkills) => {
  const mine = new Set(toList(mySkills));
  const required = [...new Set(toList(requiredSkills))];
  if (!mine.size || !required.length) return null;
  return Math.round((required.filter((s) => mine.has(s)).length / required.length) * 100);
};

// Student sanga nabhako required skills
export const missingSkills = (mySkills, requiredSkills) => {
  const mine = new Set(toList(mySkills));
  return String(requiredSkills || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => toList(s).some((key) => !mine.has(key)));
};

export default function MySkills({ onChange }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');

  const config = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
  });

  useEffect(() => {
    axios.get(API, config())
      .then((res) => {
        setText(res.data.skills);
        onChange(res.data.skills);
      })
      .catch(() => setStatus('Could not load your skills.'));
  }, [onChange]);

  const save = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.put(API, { skills: text }, config());
      onChange(res.data.skills);
      setStatus('Saved.');
    } catch (err) {
      setStatus(err.response?.data?.message || 'Could not save.');
    }
  };

  return (
    <form onSubmit={save} className="card border-0 shadow-sm rounded-4 p-3 my-3">
      <label className="fw-bold mb-2">My Skills</label>
      <div className="d-flex gap-2">
        <input className="form-control" value={text} placeholder="e.g. React, Node.js, MySQL"
          onChange={(e) => { setText(e.target.value); setStatus(''); }} />
        <button type="submit" className="btn btn-primary">Save</button>
      </div>
      <small className="text-muted mt-1">{status || 'Separate skills with commas.'}</small>
    </form>
  );
}