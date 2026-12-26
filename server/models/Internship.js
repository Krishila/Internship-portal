const db = require('../config/db');

// Date lai string mai pathaune, timezone le ek din nasaros
const COLUMNS = `
    id, title, company, location, description, stipend,
    DATE_FORMAT(deadline, '%Y-%m-%d') AS deadline,
    education_requirement, required_skills, minimum_gpa,
    experience_requirement, posted_by, verification_status, is_approved
`;

const APPROVED = `is_approved = 1 AND LOWER(TRIM(verification_status)) = 'verified'`;

const run = (label, query, params = []) =>
    new Promise((resolve, reject) => {
        db.query(query, params, (err, results) => {
            if (err) {
                console.error(`${label} error:`, err);
                return reject(err);
            }
            resolve(results);
        });
    });

const Internship = {

    // Verified, approved ra deadline nasakiyeko matra
    getApproved: () =>
        run('getApproved', `
            SELECT ${COLUMNS} FROM internships
            WHERE ${APPROVED} AND (deadline IS NULL OR deadline >= CURDATE())
            ORDER BY id DESC
        `),

    getByEmployer: (employerId) =>
        run('getByEmployer',
            `SELECT ${COLUMNS} FROM internships WHERE posted_by = ? ORDER BY id DESC`,
            [employerId]),

    getAll: () => run('getAll', 'SELECT * FROM internships ORDER BY id DESC'),

    getById: async (id) => {
        const rows = await run('getById', 'SELECT * FROM internships WHERE id = ?', [id]);
        return rows[0] || null;
    },

    getForUser: (userId, role) => {
        const userRole = String(role || '').trim().toLowerCase();

        // Student: deadline sakiyeko 1 mahina samma "Closed" bhayera dekhincha
        if (userRole === 'student') {
            return run('getForUser', `
                SELECT ${COLUMNS} FROM internships
                WHERE ${APPROVED}
                  AND (deadline IS NULL
                       OR deadline >= DATE_SUB(CURDATE(), INTERVAL 1 MONTH))
                ORDER BY id DESC
            `);
        }
        if (userRole === 'employer') return Internship.getByEmployer(userId);
        if (userRole === 'admin') return Internship.getAll();

        return Promise.reject(new Error('Unauthorized role.'));
    },

    // Naya internship: Pending, is_approved = 0
    create: async (data) => {
        const result = await run('create', `
            INSERT INTO internships
            (title, company, location, description, stipend, deadline,
             education_requirement, required_skills, minimum_gpa,
             experience_requirement, posted_by, is_approved, verification_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'Pending')
        `, [
            data.title,
            data.company,
            data.location,
            data.description,
            data.stipend || null,
            data.deadline || null,
            data.education_requirement || null,
            data.required_skills || null,
            data.minimum_gpa || null,
            data.experience_requirement || null,
            data.posted_by
        ]);
        return result.insertId;
    },

    updateVerification: (id, status) =>
        run('updateVerification',
            'UPDATE internships SET verification_status = ?, is_approved = ? WHERE id = ?',
            [status, status === 'Verified' ? 1 : 0, id])
};

module.exports = Internship;