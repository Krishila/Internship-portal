import React from 'react';

const items = [
  ['users', 'Users', '#4f46e5'],
  ['companies', 'Companies', '#0d9488'],
  ['internships', 'Internships', '#f59e0b'],
  ['applications', 'Applications', '#dc2626']
];

export default function AdminChart({ stats }) {
  const max = Math.max(1, ...items.map(([key]) => Number(stats[key]) || 0));

  return (
    <div className="card border-0 shadow-sm rounded-4 p-4 mb-4">
      <h5 className="fw-bold mb-3">Portal Overview</h5>
      <div className="d-flex align-items-end justify-content-around" style={{ height: 220 }}>
        {items.map(([key, label, color]) => {
          const value = Number(stats[key]) || 0;
          return (
            <div key={key} className="d-flex flex-column align-items-center justify-content-end h-100">
              <strong>{value}</strong>
              <div style={{ width: 48, height: `${(value / max) * 75}%`, background: color, borderRadius: '6px 6px 0 0' }} />
              <small className="text-muted mt-2">{label}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}