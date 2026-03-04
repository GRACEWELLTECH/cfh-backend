const mysql = require('mysql2');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'cfh_user',
  password: 'StrongPassword123',
  database: 'cfh_portal'
});

db.connect(err => {
  if (err) throw err;
  console.log('MySQL Connected...');
});

module.exports = db;