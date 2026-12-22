const express = require('express');
const session = require('express-session');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static('public'));
app.use(session({
  secret: 'change-this-secret-later',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));

const ADMIN_PASSWORD = 'admin123';
const DATA_FILE = path.join(__dirname, 'data.json');

let visits = [];
if (fs.existsSync(DATA_FILE)) {
  try { visits = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch (e) { visits = []; }
}
function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(visits, null, 2));
}

app.post('/api/visits', (req, res) => {
  const v = { ...req.body, ip: req.ip, receivedAt: new Date().toISOString() };
  visits.push(v);
  saveData();
  console.log('🆕', v.time, '📍', v.location ? `${v.location.lat}, ${v.location.lng}` : 'ندارد');
  res.json({ ok: true });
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

app.get('/api/visits', requireAdmin, (req, res) => {
  res.json(visits);
});

app.delete('/api/visits/:id', requireAdmin, (req, res) => {
  visits.splice(parseInt(req.params.id), 1);
  saveData();
  res.json({ ok: true });
});

app.post('/api/visits/clear', requireAdmin, (req, res) => {
  visits = [];
  saveData();
  res.json({ ok: true });
});

app.get('/api/export.csv', requireAdmin, (req, res) => {
  const headers = ['زمان','lat','lng','دقت','اعلان','دوربین','میکروفون','User-Agent','صفحه','منطقه زمانی','IP'];
  let csv = headers.join(',') + '\n';
  for (const v of visits) {
    csv += [
      v.time || '',
      v.location?.lat || '',
      v.location?.lng || '',
      v.location?.accuracy || '',
      v.notifications ? 'بله' : 'خیر',
      v.camera ? 'بله' : 'خیر',
      v.microphone ? 'بله' : 'خیر',
      `"${(v.userAgent || '').replace(/"/g, '""')}"`,
      v.screen || '',
      v.timezone || '',
      v.ip || ''
    ].join(',') + '\n';
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="visits.csv"');
  res.send('\ufeff' + csv);
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log('🚀 running on ' + port));
