const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const db = require('./db');

const app = express();

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

const SECRET_KEY = "CFH_SECRET_KEY_2026";

/* ================= STATIC ADMIN ================= */

const ADMIN_USERNAME = "admin";

// ⚠ Replace with correct bcrypt hash
const ADMIN_PASSWORD_HASH = "$2b$10$6zAOyjJNV18FpJ4CkQfbRuNHNugdPxFzbui/JTg.oMJZrjzYGAIdu";

/* ================= JWT VERIFY ================= */

function verifyToken(req, res, next) {

  const bearer = req.headers['authorization'];
  if (!bearer) return res.sendStatus(403);

  const token = bearer.split(' ')[1];

  jwt.verify(token, SECRET_KEY, (err) => {
    if (err) return res.sendStatus(403);
    next();
  });
}

/* ================= ADMIN LOGIN ================= */

app.post('/api/admin/login', async (req, res) => {

  const { username, password } = req.body;

  if (username !== ADMIN_USERNAME) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const valid = await bcrypt.compare(password, ADMIN_PASSWORD_HASH);

  if (!valid) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { role: 'admin' },
    SECRET_KEY,
    { expiresIn: '2h' }
  );

  res.json({ token });
});

/* ================= FILE STORAGE ================= */

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, './uploads/');
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({ storage });

/* ================= APPLY ROUTE ================= */

app.post(
  '/api/apply',
  upload.fields([
    { name: 'sslc' },
    { name: 'hsc' },
    { name: 'community' },
    { name: 'tc' }
  ]),
  (req, res) => {

    const applicationId =
      'CFH-' + uuidv4().slice(0, 8).toUpperCase();

    const {
      name,
      dob,
      religion,
      parentName,
      totalPercentage
    } = req.body;

    const sslcPath = req.files?.['sslc']?.[0]
      ? `/uploads/${req.files['sslc'][0].filename}`
      : null;

    const hscPath = req.files?.['hsc']?.[0]
      ? `/uploads/${req.files['hsc'][0].filename}`
      : null;

    const communityPath = req.files?.['community']?.[0]
      ? `/uploads/${req.files['community'][0].filename}`
      : null;

    const tcPath = req.files?.['tc']?.[0]
      ? `/uploads/${req.files['tc'][0].filename}`
      : null;

    const sql = `
      INSERT INTO applications
      (application_id, name, dob, religion, parent_name, total_percentage,
       sslc_path, hsc_path, community_path, tc_path, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
    `;

    db.query(
      sql,
      [
        applicationId,
        name,
        dob,
        religion,
        parentName,
        totalPercentage,
        sslcPath,
        hscPath,
        communityPath,
        tcPath
      ],
      (err) => {

        if (err) {
          console.error(err);
          return res.status(500).json({ message: 'Database Error' });
        }

        res.json({
          message: 'Application Saved Successfully',
          applicationId
        });
      }
    );
  }
);

/* ================= GET ALL APPLICATIONS ================= */

app.get('/api/applications', verifyToken, (req, res) => {

  db.query(
    'SELECT * FROM applications ORDER BY id DESC',
    (err, results) => {
      if (err) return res.status(500).json(err);
      res.json(results);
    }
  );
});

/* ================= SEARCH BY ID ================= */

app.get('/api/application/:id', verifyToken, (req, res) => {

  const applicationId = req.params.id;

  db.query(
    'SELECT * FROM applications WHERE application_id = ?',
    [applicationId],
    (err, results) => {

      if (err) return res.status(500).json(err);

      if (results.length === 0) {
        return res.status(404).json({ message: 'Not Found' });
      }

      res.json(results[0]);
    }
  );
});

/* ================= APPROVE / REJECT ================= */

app.put('/api/application/status/:id', verifyToken, (req, res) => {

  const applicationId = req.params.id;
  const { status } = req.body;

  if (!['Approved', 'Rejected'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status' });
  }

  db.query(
    'UPDATE applications SET status = ? WHERE application_id = ?',
    [status, applicationId],
    (err) => {
      if (err) return res.status(500).json(err);
      res.json({ message: 'Status Updated' });
    }
  );
});

/* ================= EXPORT TO EXCEL ================= */

app.get('/api/export', verifyToken, async (req, res) => {

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Applications');

  worksheet.columns = [
    { header: 'Application ID', key: 'application_id', width: 20 },
    { header: 'Name', key: 'name', width: 25 },
    { header: 'DOB', key: 'dob', width: 15 },
    { header: 'Religion', key: 'religion', width: 15 },
    { header: 'Parent Name', key: 'parent_name', width: 25 },
    { header: 'Total %', key: 'total_percentage', width: 15 },
    { header: 'Status', key: 'status', width: 15 }
  ];

  db.query('SELECT * FROM applications', async (err, results) => {

    if (err) return res.status(500).json(err);

    results.forEach(row => worksheet.addRow(row));

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );

    res.setHeader(
      'Content-Disposition',
      'attachment; filename=CFH_Applications.xlsx'
    );

    await workbook.xlsx.write(res);
    res.end();
  });
});

/* ================= START SERVER ================= */

app.listen(5000, () => {
  console.log('Server running on port 5000');
});