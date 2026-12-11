require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
app.use(cors());
app.use(express.json());

// ข้อมูลสำรองกรณีทดสอบในเครื่องโดยยังไม่ใส่รหัส TiDB Cloud
let localRecords = [
  { id: 1, department: 'อาคารสำนักงานใหญ่', meter_code: 'MTR-001', kwh: 450.5, cost: 1892.10, record_date: '2026-12-10' },
  { id: 2, department: 'ฝ่ายผลิตและคลังสินค้า', meter_code: 'MTR-002', kwh: 1280.0, cost: 5376.00, record_date: '2026-12-11' }
];

// ตั้งค่าการเชื่อมต่อ TiDB Cloud (ใช้ค่าจาก Environment Variables)
let pool = null;
if (process.env.DB_HOST) {
  pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'test',
    ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true }
  });
}

// API ดึงข้อมูลการใช้พลังงาน
app.get('/api/energy', async (req, res) => {
  try {
    if (pool) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS energy_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          department VARCHAR(100),
          meter_code VARCHAR(50),
          kwh DECIMAL(10,2),
          cost DECIMAL(10,2),
          record_date DATE
        )
      `);
      const [rows] = await pool.query('SELECT * FROM energy_logs ORDER BY record_date DESC, id DESC');
      return res.json(rows);
    }
    res.json(localRecords);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API บันทึกข้อมูลการใช้พลังงานใหม่
app.post('/api/energy', async (req, res) => {
  try {
    const { department, meter_code, kwh, rate, record_date } = req.body;
    const cost = parseFloat((kwh * (rate || 4.20)).toFixed(2));

    if (pool) {
      const [result] = await pool.query(
        'INSERT INTO energy_logs (department, meter_code, kwh, cost, record_date) VALUES (?, ?, ?, ?, ?)',
        [department, meter_code, kwh, cost, record_date]
      );
      return res.json({ id: result.insertId, department, meter_code, kwh, cost, record_date });
    }

    const newRecord = {
      id: localRecords.length + 1,
      department,
      meter_code,
      kwh: parseFloat(kwh),
      cost,
      record_date
    };
    localRecords.unshift(newRecord);
    res.json(newRecord);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API ลบข้อมูล
app.delete('/api/energy/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (pool) {
      await pool.query('DELETE FROM energy_logs WHERE id = ?', [id]);
      return res.json({ success: true });
    }
    localRecords = localRecords.filter(item => item.id !== parseInt(id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Siriphat Energy API running on port ${PORT}`));
