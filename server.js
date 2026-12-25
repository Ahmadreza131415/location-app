const express = require('express');
const session = require('express-session');
const { Pool } = require('pg');

const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static('public'));
app.use(session({
  secret: 'my-ultra-secret-key-2025-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));

const ADMIN_PASSWORD = 'Asdfghjkl1';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS visits (
      id SERIAL PRIMARY KEY,
      time TEXT,
      lat DOUBLE PRECISION,
      lng DOUBLE PRECISION,
      accuracy DOUBLE PRECISION,
      notifications BOOLEAN,
      camera BOOLEAN,
      microphone BOOLEAN,
      user_agent TEXT,
      language TEXT,
      timezone TEXT,
      screen TEXT,
      platform TEXT,
      ip TEXT,
      received_at TEXT,
      online BOOLEAN,
      connection_type TEXT,
      connection_effective_type TEXT,
      connection_downlink DOUBLE PRECISION,
      connection_rtt DOUBLE PRECISION,
      connection_save_data BOOLEAN,
      battery_level INTEGER,
      battery_charging BOOLEAN,
      hardware_concurrency INTEGER,
      device_memory DOUBLE PRECISION,
      pixel_ratio DOUBLE PRECISION,
      touch_points INTEGER,
      languages TEXT
    )
  `);
  // اضافه کردن ستون‌های جدید اگه جدول قدیمی بوده
  const alterCols = [
    'online BOOLEAN',
    'connection_type TEXT',
    'connection_effective_type TEXT',
    'connection_downlink DOUBLE PRECISION',
    'connection_rtt DOUBLE PRECISION',
    'connection_save_data BOOLEAN',
    'battery_level INTEGER',
    'battery_charging BOOLEAN',
    'hardware_concurrency INTEGER',
    'device_memory DOUBLE PRECISION',
    'pixel_ratio DOUBLE PRECISION',
    'touch_points INTEGER',
    'languages TEXT'
  ];
  for (const col of alterCols) {
    try { await pool.query(`ALTER TABLE visits ADD COLUMN IF NOT EXISTS ${col}`); } catch(e) {}
  }
}
initDb().catch(e => console.error('DB init error:', e));

app.post('/api/visits', async (req, res) => {
  const v = req.body;
  try {
    await pool.query(
      `INSERT INTO visits (time, lat, lng, accuracy, notifications, camera, microphone,
        user_agent, language, timezone, screen, platform, ip, received_at,
        online, connection_type, connection_effective_type, connection_downlink, connection_rtt,
        connection_save_data, battery_level, battery_charging, hardware_concurrency,
        device_memory, pixel_ratio, touch_points, languages)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)`,
      [
        v.time || null,
        v.location?.lat ?? null,
        v.location?.lng ?? null,
        v.location?.accuracy ?? null,
        v.notifications ?? false,
        v.camera ?? false,
        v.microphone ?? false,
        v.userAgent || null,
        v.language || null,
        v.timezone || null,
        v.screen || null,
        v.platform || null,
        req.ip || null,
        new Date().toISOString(),
        v.online ?? null,
        v.connectionType || null,
        v.connectionEffectiveType || null,
        v.connectionDownlink ?? null,
        v.connectionRtt ?? null,
        v.connectionSaveData ?? null,
        v.batteryLevel ?? null,
        v.batteryCharging ?? null,
        v.hardwareConcurrency ?? null,
        v.deviceMemory ?? null,
        v.pixelRatio ?? null,
        v.touchPoints ?? null,
        v.languages || null
      ]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error('Insert error:', e);
    res.status(500).json({ error: 'db error' });
  }
});

app.post('/api/login', (req, res) => {
  if (req.body.password === ADMIN_PASSWORD) {
    req.session.admin = true;
    res.json({ ok: true });
  } else {
    res.status(401).json({ ok: false, error: 'رمز اشتباه' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: 'unauthorized' });
}

app.get('/api/visits', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM visits ORDER BY id ASC');
    const visits = result.rows.map(r => ({
      time: r.time,
      location: (r.lat !== null && r.lng !== null)
        ? { lat: r.lat, lng: r.lng, accuracy: r.accuracy }
        : null,
      notifications: r.notifications,
      camera: r.camera,
      microphone: r.microphone,
      userAgent: r.user_agent,
      language: r.language,
      timezone: r.timezone,
      screen: r.screen,
      platform: r.platform,
      ip: r.ip,
      receivedAt: r.received_at,
      online: r.online,
      connectionType: r.connection_type,
      connectionEffectiveType: r.connection_effective_type,
      connectionDownlink: r.connection_downlink,
      connectionRtt: r.connection_rtt,
      connectionSaveData: r.connection_save_data,
      batteryLevel: r.battery_level,
      batteryCharging: r.battery_charging,
      hardwareConcurrency: r.hardware_concurrency,
      deviceMemory: r.device_memory,
      pixelRatio: r.pixel_ratio,
      touchPoints: r.touch_points,
      languages: r.languages
    }));
    res.json(visits);
  } catch (e) {
    console.error('Select error:', e);
    res.status(500).json({ error: 'db error' });
  }
});

app.delete('/api/visits/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM visits WHERE id = $1', [parseInt(req.params.id)]);
    res.json({ ok: true });
  } catch (e) {
    console.error('Delete error:', e);
    res.status(500).json({ error: 'db error' });
  }
});

app.post('/api/visits/clear', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM visits');
    res.json({ ok: true });
  } catch (e) {
    console.error('Clear error:', e);
    res.status(500).json({ error: 'db error' });
  }
});

app.get('/api/export.csv', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM visits ORDER BY id ASC');
    const headers = ['زمان','lat','lng','دقت','اعلان','دوربین','میکروفون','User-Agent','صفحه','منطقه زمانی','IP','آنلاین','نوع اتصال','باتری','RAM','CPU','PixelRatio'];
    let csv = headers.join(',') + '\n';
    for (const r of result.rows) {
      csv += [
        r.time || '',
        r.lat || '',
        r.lng || '',
        r.accuracy || '',
        r.notifications ? 'بله' : 'خیر',
        r.camera ? 'بله' : 'خیر',
        r.microphone ? 'بله' : 'خیر',
        `"${(r.user_agent || '').replace(/"/g, '""')}"`,
        r.screen || '',
        r.timezone || '',
        r.ip || '',
        r.online ? 'بله' : 'خیر',
        r.connection_type || '',
        r.battery_level || '',
        r.device_memory || '',
        r.hardware_concurrency || '',
        r.pixel_ratio || ''
      ].join(',') + '\n';
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="visits.csv"');
    res.send('\ufeff' + csv);
  } catch (e) {
    console.error('CSV error:', e);
    res.status(500).json({ error: 'db error' });
  }
});

app.get('/admin', (req, res) => {
  res.sendFile(__dirname + '/public/admin.html');
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log('🚀 running on ' + port));
