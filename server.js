import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

// DATA_DIR ต้องชี้ไปที่ Render Disk (เช่น /var/data) ไม่งั้นไฟล์จะหายเมื่อเซิร์ฟเวอร์รีสตาร์ต
const DATA = process.env.DATA_DIR || './data';
const PW = process.env.ADMIN_PASSWORD;
const PORT = process.env.PORT || 3000;
const TYPES = { 'image/webp': '.webp', 'audio/mpeg': '.mp3' };
await fs.mkdir(path.join(DATA, 'media'), { recursive: true });

const ok = (r) => !!PW && r.get('x-admin-password') === PW;
const app = express();

app.get('/api/config', async (req, res) => {
  if (req.query.auth) return ok(req) ? res.json({ ok: true }) : res.status(401).json({ error: 'unauthorized' });
  res.set('Cache-Control', 'no-store');
  try {
    res.json({ cfg: JSON.parse(await fs.readFile(path.join(DATA, 'config.json'), 'utf8')), big: true });
  } catch {
    res.json({ cfg: null, big: true });
  }
});

app.put('/api/config', express.json({ limit: '300kb' }), async (req, res) => {
  if (!ok(req)) return res.status(401).json({ error: 'unauthorized' });
  const tmp = path.join(DATA, 'config.tmp');
  await fs.writeFile(tmp, JSON.stringify(req.body));
  await fs.rename(tmp, path.join(DATA, 'config.json')); // เขียนทั้งไฟล์หรือไม่เขียนเลย
  res.json({ ok: true });
});

app.post('/api/media', express.raw({ type: '*/*', limit: '60mb' }), async (req, res) => {
  if (!ok(req)) return res.status(401).json({ error: 'unauthorized' });
  const ext = TYPES[req.get('x-type')];
  if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'bad file' });
  const name = crypto.randomUUID() + ext;
  await fs.writeFile(path.join(DATA, 'media', name), req.body);
  res.json({ url: '/media/' + name });
});

app.delete('/api/media', async (req, res) => {
  if (!ok(req)) return res.status(401).json({ error: 'unauthorized' });
  const n = path.basename(String(req.query.url || ''));
  if (!/^[\w-]+\.(webp|mp3)$/.test(n)) return res.status(400).json({ error: 'bad name' });
  await fs.rm(path.join(DATA, 'media', n), { force: true });
  res.json({ ok: true });
});

app.use('/media', express.static(path.join(DATA, 'media'), { maxAge: '365d', immutable: true }));
app.use(express.static('public'));
app.use((err, req, res, next) => res.status(500).json({ error: 'server' }));
app.listen(PORT, () => console.log('listening on ' + PORT));
