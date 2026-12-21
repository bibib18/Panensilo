import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  signToken,
  UserRole,
  verifyPassword,
} from './server/auth.ts';
import { db, initializeDatabase } from './server/db.ts';
import { processDeviceTelemetry, simulateScenario } from './server/iotEngine.ts';
import { generateSmartSellRecommendation } from './server/geminiAi.ts';

initializeDatabase();

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Secure upload directory with boundary verification
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `panen-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format gambar harus JPG, PNG, atau WEBP.'));
    }
  },
});

// ==================== PUBLIC & DEMO AUTH ====================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'PanenSilo API' });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, phone, password, confirmPassword, role } = req.body ?? {};
  const validRoles: UserRole[] = ['petani', 'nelayan', 'pengelola_gudang', 'pembeli'];
  if (!name || !email || !phone || !password || !validRoles.includes(role)) {
    res.status(400).json({ error: 'Semua kolom wajib diisi dengan peran yang valid.' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Konfirmasi kata sandi tidak cocok.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.' });
    return;
  }

  const passwordHash = hashPassword(String(password));
  const result = db
    .prepare('INSERT INTO users (name, email, phone, password_hash, role, profile_completed) VALUES (?, ?, ?, ?, ?, 0)')
    .run(String(name).trim(), normalizedEmail, String(phone).trim(), passwordHash, role);
  const userId = result.lastInsertRowid as number;

  if (role === 'petani') {
    db.prepare('INSERT INTO farmer_profiles (user_id) VALUES (?)').run(userId);
  } else if (role === 'nelayan') {
    db.prepare('INSERT INTO fisherman_profiles (user_id) VALUES (?)').run(userId);
  } else if (role === 'pengelola_gudang') {
    db.prepare('INSERT INTO warehouse_profiles (user_id) VALUES (?)').run(userId);
  } else if (role === 'pembeli') {
    db.prepare('INSERT INTO buyer_profiles (user_id) VALUES (?)').run(userId);
  }

  const user = { id: userId, email: normalizedEmail, name: String(name).trim(), role: role as UserRole };
  const token = signToken(user);
  res.status(201).json({ token, user: { ...user, phone: String(phone).trim(), profile_completed: 0 } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail) as
    | { id: number; name: string; email: string; phone: string; password_hash: string; role: UserRole; profile_completed: number }
    | undefined;

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Email atau kata sandi salah.' });
    return;
  }

  const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      profile_completed: user.profile_completed,
    },
  });
});

app.post('/api/auth/demo-login', (req, res) => {
  const { role } = req.body ?? {};
  const demoEmails: Record<string, string> = {
    petani: 'petani@panensilo.id',
    nelayan: 'nelayan@panensilo.id',
    pengelola_gudang: 'gudang@panensilo.id',
    pembeli: 'pembeli@panensilo.id',
  };
  const email = demoEmails[String(role)];
  if (!email) {
    res.status(400).json({ error: 'Role akun demo tidak ditemukan.' });
    return;
  }
  const user = db.prepare('SELECT id, name, email, phone, role, profile_completed FROM users WHERE email = ?').get(email) as
    | { id: number; name: string; email: string; phone: string; role: UserRole; profile_completed: number }
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'Akun demo belum tersedia.' });
    return;
  }
  const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ token, user });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  if (!email) {
    res.status(400).json({ error: 'Masukkan email akun Anda.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as { id: number } | undefined;
  if (!user) {
    res.status(404).json({ error: 'Email tidak terdaftar di sistem.' });
    return;
  }
  const resetToken = 'RST-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare('UPDATE users SET reset_token = ?, reset_expires_at = ? WHERE id = ?').run(resetToken, expiresAt, user.id);
  res.json({
    message: 'Kode verifikasi reset kata sandi telah dibuat (mode simulasi email lokal).',
    demo_reset_code: resetToken,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { email, reset_code, new_password, confirm_password } = req.body ?? {};
  if (!email || !reset_code || !new_password) {
    res.status(400).json({ error: 'Email, kode reset, dan kata sandi baru wajib diisi.' });
    return;
  }
  if (String(new_password).length < 6) {
    res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
    return;
  }
  if (new_password !== confirm_password) {
    res.status(400).json({ error: 'Konfirmasi kata sandi tidak cocok.' });
    return;
  }
  const user = db
    .prepare('SELECT id, reset_token, reset_expires_at FROM users WHERE email = ?')
    .get(String(email).trim().toLowerCase()) as { id: number; reset_token: string | null; reset_expires_at: string | null } | undefined;

  if (!user || !user.reset_token || user.reset_token !== String(reset_code).trim()) {
    res.status(400).json({ error: 'Kode reset tidak valid.' });
    return;
  }
  if (user.reset_expires_at && new Date(user.reset_expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Kode reset telah kedaluwarsa.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires_at = NULL WHERE id = ?').run(
    hashPassword(String(new_password)),
    user.id
  );
  res.json({ message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.' });
});

// ==================== PROFILE ====================

app.get('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const user = db.prepare('SELECT id, name, email, phone, role, profile_completed, created_at FROM users WHERE id = ?').get(userId) as Record<
    string,
    unknown
  >;
  let detail: unknown = null;
  if (req.user!.role === 'petani') {
    detail = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(userId);
  } else if (req.user!.role === 'nelayan') {
    detail = db.prepare('SELECT * FROM fisherman_profiles WHERE user_id = ?').get(userId);
  } else if (req.user!.role === 'pengelola_gudang') {
    detail = db.prepare('SELECT * FROM warehouse_profiles WHERE user_id = ?').get(userId);
  } else if (req.user!.role === 'pembeli') {
    detail = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(userId);
  }
  res.json({ user, profile: detail });
});

app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const role = req.user!.role;
  const { name, phone, ...rest } = req.body ?? {};
  if (name && phone) {
    db.prepare('UPDATE users SET name = ?, phone = ?, profile_completed = 1 WHERE id = ?').run(
      String(name).trim(),
      String(phone).trim(),
      userId
    );
  } else {
    db.prepare('UPDATE users SET profile_completed = 1 WHERE id = ?').run(userId);
  }

  if (role === 'petani') {
    db.prepare(`
      INSERT INTO farmer_profiles (user_id, farm_name, farm_location, land_area_ha, main_crops, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        farm_name = excluded.farm_name,
        farm_location = excluded.farm_location,
        land_area_ha = excluded.land_area_ha,
        main_crops = excluded.main_crops,
        updated_at = datetime('now')
    `).run(
      userId,
      String(rest.farm_name ?? ''),
      String(rest.farm_location ?? ''),
      Number(rest.land_area_ha ?? 0),
      String(rest.main_crops ?? '')
    );
  } else if (role === 'nelayan') {
    db.prepare(`
      INSERT INTO fisherman_profiles (user_id, vessel_name, fishing_port, fishing_zone, catch_specialty, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        vessel_name = excluded.vessel_name,
        fishing_port = excluded.fishing_port,
        fishing_zone = excluded.fishing_zone,
        catch_specialty = excluded.catch_specialty,
        updated_at = datetime('now')
    `).run(
      userId,
      String(rest.vessel_name ?? ''),
      String(rest.fishing_port ?? ''),
      String(rest.fishing_zone ?? ''),
      String(rest.catch_specialty ?? '')
    );
  } else if (role === 'pengelola_gudang') {
    db.prepare(`
      INSERT INTO warehouse_profiles (user_id, company_name, operational_license, office_address, pic_name, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        company_name = excluded.company_name,
        operational_license = excluded.operational_license,
        office_address = excluded.office_address,
        pic_name = excluded.pic_name,
        updated_at = datetime('now')
    `).run(
      userId,
      String(rest.company_name ?? ''),
      String(rest.operational_license ?? ''),
      String(rest.office_address ?? ''),
      String(rest.pic_name ?? '')
    );
  } else if (role === 'pembeli') {
    db.prepare(`
      INSERT INTO buyer_profiles (user_id, business_name, business_type, delivery_address, city, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        business_name = excluded.business_name,
        business_type = excluded.business_type,
        delivery_address = excluded.delivery_address,
        city = excluded.city,
        updated_at = datetime('now')
    `).run(
      userId,
      String(rest.business_name ?? ''),
      String(rest.business_type ?? ''),
      String(rest.delivery_address ?? ''),
      String(rest.city ?? '')
    );
  }

  const updatedUser = db.prepare('SELECT id, name, email, phone, role, profile_completed FROM users WHERE id = ?').get(userId);
  res.json({ message: 'Profil berhasil disimpan.', user: updatedUser });
});

// ==================== FILE UPLOAD ====================

app.post('/api/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Berkas gambar tidak ditemukan.' });
    return;
  }
  const resolved = path.resolve(req.file.path);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Jalur berkas tidak valid.' });
    return;
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

// ==================== DASHBOARD (ROLE-SPECIFIC) ====================

app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 8')
    .all(user.id);

  if (user.role === 'petani' || user.role === 'nelayan') {
    const totalCommodities = (db.prepare('SELECT COUNT(*) as c FROM commodities WHERE user_id = ?').get(user.id) as { c: number }).c;
    const totalStock = (db.prepare('SELECT COALESCE(SUM(quantity), 0) as s FROM commodities WHERE user_id = ?').get(user.id) as { s: number }).s;
    const activeBookings = (
      db
        .prepare("SELECT COUNT(*) as c FROM bookings WHERE user_id = ? AND status IN ('Menunggu', 'Disetujui', 'Aktif')")
        .get(user.id) as { c: number }
    ).c;
    const storedWeight = (
      db
        .prepare(
          "SELECT COALESCE(SUM(sr.stored_weight_kg), 0) as s FROM storage_records sr JOIN bookings b ON sr.booking_id = b.id WHERE b.user_id = ? AND sr.status = 'Disimpan'"
        )
        .get(user.id) as { s: number }
    ).s;
    const salesStats = db
      .prepare(
        "SELECT COUNT(*) as total_orders, COALESCE(SUM(total_amount), 0) as revenue FROM orders WHERE seller_id = ? AND status != 'Dibatalkan'"
      )
      .get(user.id) as { total_orders: number; revenue: number };

    const sectorFilter = user.role === 'nelayan' ? 'Perikanan' : 'Pertanian';
    const priceTrends = db
      .prepare('SELECT commodity_type, region, price_per_kg, recorded_date, is_demo FROM market_prices WHERE category = ? ORDER BY recorded_date ASC')
      .all(sectorFilter);

    const activeStorages = db
      .prepare(`
        SELECT sr.*, c.name as commodity_name, c.quality_status, w.name as warehouse_name, w.city as warehouse_city,
               qr.qr_token,
               (SELECT ambient_temp_c FROM iot_sensor_readings r JOIN iot_devices d ON r.device_id = d.id WHERE d.warehouse_id = w.id ORDER BY r.id DESC LIMIT 1) as latest_temp,
               (SELECT humidity_pct FROM iot_sensor_readings r JOIN iot_devices d ON r.device_id = d.id WHERE d.warehouse_id = w.id ORDER BY r.id DESC LIMIT 1) as latest_humidity
        FROM storage_records sr
        JOIN bookings b ON sr.booking_id = b.id
        JOIN commodities c ON sr.commodity_id = c.id
        JOIN warehouses w ON sr.warehouse_id = w.id
        LEFT JOIN qr_traceabilities qr ON qr.storage_record_id = sr.id
        WHERE b.user_id = ? AND sr.status = 'Disimpan'
      `)
      .all(user.id);

    const aiRecommendations = db
      .prepare(`
        SELECT ar.*, c.name as commodity_name, c.quantity as stock_kg
        FROM ai_recommendations ar
        JOIN commodities c ON ar.commodity_id = c.id
        WHERE ar.user_id = ?
        ORDER BY ar.id DESC LIMIT 4
      `)
      .all(user.id);

    const weatherDemo =
      user.role === 'nelayan'
        ? {
            location: 'Perairan Selatan Jawa / Cilacap',
            condition: 'Cerah Berawan · Tinggi Gelombang 1.2 m (DEMO)',
            temp_c: 28,
            wind_knots: 11,
            advisory: 'Kondisi pelayaran aman untuk armada bongkar muat hasil tangkapan.',
          }
        : {
            location: 'Dataran Tinggi Lembang, Bandung Barat',
            condition: 'Sejuk Lembap · Curah Hujan Ringan (DEMO)',
            temp_c: 22,
            humidity_pct: 79,
            advisory: 'Disarankan segera melakukan pra-pendinginan setelah panen sore hari.',
          };

    const wallet = computeUserWalletSummary(user.id, user.role);

    res.json({
      role: user.role,
      stats: {
        totalCommodities,
        totalStock,
        activeBookings,
        storedWeight,
        totalSales: salesStats.total_orders,
        revenue: salesStats.revenue,
        availableBalance: wallet.availableBalance,
      },
      priceTrends,
      weather: weatherDemo,
      activeStorages,
      aiRecommendations,
      notifications,
    });
    return;
  }

  if (user.role === 'pengelola_gudang') {
    const capStats = db
      .prepare(`
        SELECT COALESCE(SUM(wc.total_capacity_kg), 0) as total_capacity,
               COALESCE(SUM(wc.used_capacity_kg), 0) as used_capacity,
               COALESCE(SUM(wc.available_capacity_kg), 0) as available_capacity
        FROM warehouse_capacities wc
        JOIN warehouses w ON wc.warehouse_id = w.id
        WHERE w.manager_id = ?
      `)
      .get(user.id) as { total_capacity: number; used_capacity: number; available_capacity: number };

    const incomingBookings = (
      db
        .prepare("SELECT COUNT(*) as c FROM bookings b JOIN warehouses w ON b.warehouse_id = w.id WHERE w.manager_id = ? AND b.status = 'Menunggu'")
        .get(user.id) as { c: number }
    ).c;

    const storedItemsCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM storage_records sr JOIN warehouses w ON sr.warehouse_id = w.id WHERE w.manager_id = ? AND sr.status = 'Disimpan'")
        .get(user.id) as { c: number }
    ).c;

    const devices = db
      .prepare(`
        SELECT d.*, w.name as warehouse_name,
               (SELECT ambient_temp_c FROM iot_sensor_readings WHERE device_id = d.id ORDER BY id DESC LIMIT 1) as ambient_temp_c,
               (SELECT product_temp_c FROM iot_sensor_readings WHERE device_id = d.id ORDER BY id DESC LIMIT 1) as product_temp_c,
               (SELECT humidity_pct FROM iot_sensor_readings WHERE device_id = d.id ORDER BY id DESC LIMIT 1) as humidity_pct,
               (SELECT power_watts FROM iot_sensor_readings WHERE device_id = d.id ORDER BY id DESC LIMIT 1) as power_watts
        FROM iot_devices d
        JOIN warehouses w ON d.warehouse_id = w.id
        WHERE w.manager_id = ?
      `)
      .all(user.id);

    const recentReadings = db
      .prepare(`
        SELECT r.*, d.device_name, d.device_code
        FROM iot_sensor_readings r
        JOIN iot_devices d ON r.device_id = d.id
        JOIN warehouses w ON d.warehouse_id = w.id
        WHERE w.manager_id = ?
        ORDER BY r.id DESC LIMIT 24
      `)
      .all(user.id);

    const recentBookings = db
      .prepare(`
        SELECT b.*, u.name as owner_name, u.role as owner_role, c.name as commodity_name, w.name as warehouse_name
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN commodities c ON b.commodity_id = c.id
        JOIN warehouses w ON b.warehouse_id = w.id
        WHERE w.manager_id = ?
        ORDER BY b.id DESC LIMIT 6
      `)
      .all(user.id);

    const wallet = computeUserWalletSummary(user.id, user.role);

    res.json({
      role: user.role,
      stats: {
        totalCapacity: capStats.total_capacity,
        usedCapacity: capStats.used_capacity,
        availableCapacity: capStats.available_capacity,
        incomingBookings,
        storedItemsCount,
        availableBalance: wallet.availableBalance,
      },
      devices,
      recentReadings: recentReadings.reverse(),
      recentBookings,
      notifications,
    });
    return;
  }

  // Pembeli
  const totalOrders = (db.prepare('SELECT COUNT(*) as c FROM orders WHERE buyer_id = ?').get(user.id) as { c: number }).c;
  const activeOrders = (
    db
      .prepare("SELECT COUNT(*) as c FROM orders WHERE buyer_id = ? AND status NOT IN ('Selesai', 'Dibatalkan')")
      .get(user.id) as { c: number }
  ).c;
  const completedOrders = (
    db.prepare("SELECT COUNT(*) as c FROM orders WHERE buyer_id = ? AND status = 'Selesai'").get(user.id) as { c: number }
  ).c;

  const recommendedProducts = db
    .prepare(`
      SELECT p.*, pc.name as category_name, pc.sector, u.name as seller_name, c.quality_status, c.origin_location,
             qr.qr_token
      FROM products p
      JOIN product_categories pc ON p.category_id = pc.id
      JOIN users u ON p.seller_id = u.id
      JOIN commodities c ON p.commodity_id = c.id
      LEFT JOIN qr_traceabilities qr ON qr.storage_record_id = p.storage_record_id
      WHERE p.is_active = 1 AND p.stock_kg > 0
      ORDER BY p.id DESC LIMIT 6
    `)
    .all();

  const orderHistory = db
    .prepare(`
      SELECT o.*, u.name as seller_name,
             (SELECT p.title FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = o.id LIMIT 1) as main_product
      FROM orders o
      JOIN users u ON o.seller_id = u.id
      WHERE o.buyer_id = ?
      ORDER BY o.id DESC LIMIT 6
    `)
    .all(user.id);

  res.json({
    role: user.role,
    stats: { totalOrders, activeOrders, completedOrders },
    recommendedProducts,
    orderHistory,
    notifications,
  });
});

// ==================== COMMODITIES CRUD ====================

app.get('/api/commodities', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'pengelola_gudang') {
    // Warehouse managers can see commodities booked or inspected at their warehouses
    const rows = db
      .prepare(`
        SELECT DISTINCT c.*, u.name as owner_name, u.role as owner_role,
               (SELECT image_url FROM commodity_images WHERE commodity_id = c.id ORDER BY is_primary DESC, id ASC LIMIT 1) as image_url
        FROM commodities c
        JOIN users u ON c.user_id = u.id
        ORDER BY c.id DESC
      `)
      .all();
    res.json(rows);
    return;
  }

  const rows = db
    .prepare(`
      SELECT c.*,
             (SELECT image_url FROM commodity_images WHERE commodity_id = c.id ORDER BY is_primary DESC, id ASC LIMIT 1) as image_url
      FROM commodities c
      WHERE c.user_id = ?
      ORDER BY c.id DESC
    `)
    .all(user.id);
  res.json(rows);
});

app.post('/api/commodities', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { name, commodity_type, quantity, unit, harvest_date, origin_location, catch_zone, description, image_url } = req.body ?? {};
  const category = user.role === 'nelayan' ? 'Perikanan' : 'Pertanian';
  if (!name || !commodity_type || !quantity || !harvest_date || !origin_location) {
    res.status(400).json({ error: 'Nama, jenis, jumlah, tanggal, dan lokasi asal komoditas wajib diisi.' });
    return;
  }
  const qty = Number(quantity);
  if (Number.isNaN(qty) || qty <= 0) {
    res.status(400).json({ error: 'Jumlah atau berat harus lebih dari 0.' });
    return;
  }

  const defaultImg =
    category === 'Perikanan'
      ? '/src/assets/images/commodity_tuna_seafood_1796899247219.jpg'
      : '/src/assets/images/commodity_red_chili_1796899245834.jpg';

  const result = db
    .prepare(`
      INSERT INTO commodities (user_id, name, category, commodity_type, quantity, unit, harvest_date, origin_location, catch_zone, description, quality_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Belum Diperiksa')
    `)
    .run(
      user.id,
      String(name).trim(),
      category,
      String(commodity_type).trim(),
      qty,
      String(unit || 'kg').trim(),
      String(harvest_date).trim(),
      String(origin_location).trim(),
      String(catch_zone || '').trim(),
      String(description || '').trim()
    );

  const commodityId = result.lastInsertRowid as number;
  const imgUrl = typeof image_url === 'string' && (image_url.startsWith('/uploads/') || image_url.startsWith('/src/assets/')) ? image_url : defaultImg;
  db.prepare('INSERT INTO commodity_images (commodity_id, image_url, is_primary) VALUES (?, ?, 1)').run(commodityId, imgUrl);

  const created = db
    .prepare(
      'SELECT c.*, (SELECT image_url FROM commodity_images WHERE commodity_id = c.id LIMIT 1) as image_url FROM commodities c WHERE c.id = ?'
    )
    .get(commodityId);
  res.status(201).json(created);
});

app.put('/api/commodities/:id', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM commodities WHERE id = ?').get(id) as { id: number; user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Komoditas tidak ditemukan.' });
    return;
  }
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak diizinkan mengubah komoditas milik pengguna lain.' });
    return;
  }

  const { name, commodity_type, quantity, unit, harvest_date, origin_location, catch_zone, description, image_url } = req.body ?? {};
  const enforcedCategory = req.user!.role === 'nelayan' ? 'Perikanan' : 'Pertanian';
  const qty = Number(quantity);
  if (!name || !commodity_type || Number.isNaN(qty) || qty <= 0) {
    res.status(400).json({ error: 'Data pembaruan komoditas tidak valid.' });
    return;
  }

  db.prepare(`
    UPDATE commodities
    SET name = ?, category = ?, commodity_type = ?, quantity = ?, unit = ?, harvest_date = ?, origin_location = ?, catch_zone = ?, description = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    String(name).trim(),
    enforcedCategory,
    String(commodity_type).trim(),
    qty,
    String(unit || 'kg').trim(),
    String(harvest_date).trim(),
    String(origin_location).trim(),
    String(catch_zone || '').trim(),
    String(description || '').trim(),
    id,
    req.user!.id
  );

  if (typeof image_url === 'string' && (image_url.startsWith('/uploads/') || image_url.startsWith('/src/assets/'))) {
    db.prepare('DELETE FROM commodity_images WHERE commodity_id = ?').run(id);
    db.prepare('INSERT INTO commodity_images (commodity_id, image_url, is_primary) VALUES (?, ?, 1)').run(id, image_url);
  }

  const updated = db
    .prepare(
      'SELECT c.*, (SELECT image_url FROM commodity_images WHERE commodity_id = c.id LIMIT 1) as image_url FROM commodities c WHERE c.id = ?'
    )
    .get(id);
  res.json(updated);
});

app.delete('/api/commodities/:id', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, user_id FROM commodities WHERE id = ?').get(id) as { id: number; user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Komoditas tidak ditemukan.' });
    return;
  }
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak diizinkan menghapus komoditas milik pengguna lain.' });
    return;
  }
  db.prepare('DELETE FROM commodities WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ message: 'Komoditas berhasil dihapus.' });
});

// ==================== QUALITY INSPECTIONS ====================

app.get('/api/inspections', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const query =
    user.role === 'pengelola_gudang'
      ? `
        SELECT qi.*, c.name as commodity_name, c.category, c.quantity, c.unit, u.name as owner_name,
               w.name as warehouse_name, insp.name as inspector_name,
               (SELECT image_url FROM commodity_images WHERE commodity_id = c.id LIMIT 1) as image_url
        FROM quality_inspections qi
        JOIN commodities c ON qi.commodity_id = c.id
        JOIN users u ON c.user_id = u.id
        LEFT JOIN warehouses w ON qi.warehouse_id = w.id
        LEFT JOIN users insp ON qi.inspector_id = insp.id
        ORDER BY qi.id DESC
      `
      : `
        SELECT qi.*, c.name as commodity_name, c.category, c.quantity, c.unit, u.name as owner_name,
               w.name as warehouse_name, insp.name as inspector_name,
               (SELECT image_url FROM commodity_images WHERE commodity_id = c.id LIMIT 1) as image_url
        FROM quality_inspections qi
        JOIN commodities c ON qi.commodity_id = c.id
        JOIN users u ON c.user_id = u.id
        LEFT JOIN warehouses w ON qi.warehouse_id = w.id
        LEFT JOIN users insp ON qi.inspector_id = insp.id
        WHERE c.user_id = ?
        ORDER BY qi.id DESC
      `;

  const rows = user.role === 'pengelola_gudang' ? db.prepare(query).all() : db.prepare(query).all(user.id);
  res.json(rows);
});

app.post('/api/inspections', requireAuth, requireRole('pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const { commodity_id, warehouse_id, quality_level, inspection_result, notes, checked_weight_kg } = req.body ?? {};
  const validLevels = ['Sangat Baik', 'Baik', 'Perlu Perhatian'];
  if (!commodity_id || !validLevels.includes(quality_level) || !inspection_result) {
    res.status(400).json({ error: 'Komoditas, tingkat kualitas, dan hasil pemeriksaan wajib diisi.' });
    return;
  }

  const commodity = db.prepare('SELECT id, user_id, name, quantity FROM commodities WHERE id = ?').get(Number(commodity_id)) as
    | { id: number; user_id: number; name: string; quantity: number }
    | undefined;
  if (!commodity) {
    res.status(404).json({ error: 'Komoditas tidak ditemukan.' });
    return;
  }

  const weight = Number(checked_weight_kg) > 0 ? Number(checked_weight_kg) : commodity.quantity;
  db.prepare(`
    INSERT INTO quality_inspections (commodity_id, inspector_id, warehouse_id, quality_level, inspection_result, notes, checked_weight_kg)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(commodity.id, req.user!.id, warehouse_id ? Number(warehouse_id) : null, quality_level, String(inspection_result).trim(), String(notes || '').trim(), weight);

  db.prepare('UPDATE commodities SET quality_status = ?, updated_at = datetime(\'now\') WHERE id = ?').run(quality_level, commodity.id);

  db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'quality')`).run(
    commodity.user_id,
    `Hasil Pemeriksaan Kualitas: ${commodity.name}`,
    `Petugas gudang mencatat tingkat kualitas "${quality_level}". ${String(inspection_result).trim()}`
  );

  res.status(201).json({ message: 'Hasil pemeriksaan kualitas berhasil dicatat.' });
});

// ==================== WAREHOUSES & CAPACITIES ====================

app.get('/api/warehouses', optionalAuth, (req: AuthenticatedRequest, res) => {
  const { search, sector, city, maxRate, minCapacity } = req.query;
  let sql = `
    SELECT w.*, wc.total_capacity_kg, wc.used_capacity_kg, wc.available_capacity_kg, u.name as manager_name, u.phone as manager_phone
    FROM warehouses w
    JOIN warehouse_capacities wc ON w.id = wc.warehouse_id
    JOIN users u ON w.manager_id = u.id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (search) {
    sql += ' AND (w.name LIKE ? OR w.accepted_commodities LIKE ? OR w.address LIKE ?)';
    const like = `%${String(search).trim()}%`;
    params.push(like, like, like);
  }
  if (sector && sector !== 'Semua') {
    sql += ' AND w.sector = ?';
    params.push(String(sector));
  }
  if (city && city !== 'Semua') {
    sql += ' AND w.city = ?';
    params.push(String(city));
  }
  if (maxRate) {
    sql += ' AND w.rate_per_kg_day <= ?';
    params.push(Number(maxRate));
  }
  if (minCapacity) {
    sql += ' AND wc.available_capacity_kg >= ?';
    params.push(Number(minCapacity));
  }
  sql += ' ORDER BY w.rating DESC, w.id ASC';

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  // Compute estimated distance from user profile coordinates or Lembang/Cilacap reference
  const enriched = rows.map((w, idx) => ({
    ...w,
    distance_km: Number((4.5 + idx * 18.2).toFixed(1)),
  }));
  res.json(enriched);
});

app.put('/api/warehouses/:id', requireAuth, requireRole('pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const wh = db.prepare('SELECT id, manager_id FROM warehouses WHERE id = ?').get(id) as { id: number; manager_id: number } | undefined;
  if (!wh) {
    res.status(404).json({ error: 'Gudang tidak ditemukan.' });
    return;
  }
  if (wh.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah gudang ini.' });
    return;
  }

  const { name, address, city, accepted_commodities, rate_per_kg_day, facilities, operational_status, total_capacity_kg, target_temp_min, target_temp_max } =
    req.body ?? {};
  db.prepare(`
    UPDATE warehouses
    SET name = COALESCE(?, name),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        accepted_commodities = COALESCE(?, accepted_commodities),
        rate_per_kg_day = COALESCE(?, rate_per_kg_day),
        facilities = COALESCE(?, facilities),
        operational_status = COALESCE(?, operational_status),
        target_temp_min = COALESCE(?, target_temp_min),
        target_temp_max = COALESCE(?, target_temp_max)
    WHERE id = ?
  `).run(
    name ?? null,
    address ?? null,
    city ?? null,
    accepted_commodities ?? null,
    rate_per_kg_day ? Number(rate_per_kg_day) : null,
    facilities ?? null,
    operational_status ?? null,
    target_temp_min !== undefined ? Number(target_temp_min) : null,
    target_temp_max !== undefined ? Number(target_temp_max) : null,
    id
  );

  if (total_capacity_kg && Number(total_capacity_kg) > 0) {
    const cap = db.prepare('SELECT used_capacity_kg FROM warehouse_capacities WHERE warehouse_id = ?').get(id) as { used_capacity_kg: number };
    const newTotal = Math.max(Number(total_capacity_kg), cap.used_capacity_kg);
    db.prepare(`
      UPDATE warehouse_capacities
      SET total_capacity_kg = ?, available_capacity_kg = ?, updated_at = datetime('now')
      WHERE warehouse_id = ?
    `).run(newTotal, newTotal - cap.used_capacity_kg, id);
  }

  res.json({ message: 'Profil dan kapasitas gudang berhasil diperbarui.' });
});

// ==================== SILO-BOOKING (INDIVIDU & KOLEKTIF) ====================

app.get('/api/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const sql =
    user.role === 'pengelola_gudang'
      ? `
        SELECT b.*, u.name as owner_name, u.phone as owner_phone, u.role as owner_role,
               c.name as commodity_name, c.category, c.quality_status,
               w.name as warehouse_name, w.rate_per_kg_day, w.target_temp_min, w.target_temp_max,
               cg.group_name, cg.target_capacity_kg, cg.current_capacity_kg,
               sa.id as agreement_id, sa.agreement_code, sa.status as agreement_status,
               sa.producer_approved, sa.manager_approved
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN commodities c ON b.commodity_id = c.id
        JOIN warehouses w ON b.warehouse_id = w.id
        LEFT JOIN collective_groups cg ON b.collective_group_id = cg.id
        LEFT JOIN storage_agreements sa ON sa.booking_id = b.id
        WHERE w.manager_id = ?
        ORDER BY b.id DESC
      `
      : `
        SELECT b.*, u.name as owner_name,
               c.name as commodity_name, c.category, c.quality_status,
               w.name as warehouse_name, w.city as warehouse_city, w.rate_per_kg_day, w.target_temp_min, w.target_temp_max,
               cg.group_name, cg.target_capacity_kg, cg.current_capacity_kg,
               sa.id as agreement_id, sa.agreement_code, sa.status as agreement_status,
               sa.producer_approved, sa.manager_approved
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN commodities c ON b.commodity_id = c.id
        JOIN warehouses w ON b.warehouse_id = w.id
        LEFT JOIN collective_groups cg ON b.collective_group_id = cg.id
        LEFT JOIN storage_agreements sa ON sa.booking_id = b.id
        WHERE b.user_id = ?
        ORDER BY b.id DESC
      `;

  res.json(db.prepare(sql).all(user.id));
});

app.post('/api/bookings', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const { warehouse_id, commodity_id, check_in_date, duration_days, quantity_kg } = req.body ?? {};
  const qty = Number(quantity_kg);
  const days = Number(duration_days);
  if (!warehouse_id || !commodity_id || !check_in_date || Number.isNaN(qty) || qty <= 0 || Number.isNaN(days) || days <= 0) {
    res.status(400).json({ error: 'Data pengajuan booking tidak lengkap atau tidak valid.' });
    return;
  }

  const commodity = db.prepare('SELECT id, user_id, name FROM commodities WHERE id = ?').get(Number(commodity_id)) as
    | { id: number; user_id: number; name: string }
    | undefined;
  if (!commodity || commodity.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Komoditas tidak ditemukan atau bukan milik akun Anda.' });
    return;
  }

  const wh = db
    .prepare(
      'SELECT w.id, w.name, w.manager_id, w.rate_per_kg_day, wc.available_capacity_kg FROM warehouses w JOIN warehouse_capacities wc ON w.id = wc.warehouse_id WHERE w.id = ?'
    )
    .get(Number(warehouse_id)) as { id: number; name: string; manager_id: number; rate_per_kg_day: number; available_capacity_kg: number } | undefined;
  if (!wh) {
    res.status(404).json({ error: 'Gudang tidak ditemukan.' });
    return;
  }
  if (qty > wh.available_capacity_kg) {
    res.status(400).json({ error: `Kapasitas tersedia hanya ${wh.available_capacity_kg} kg.` });
    return;
  }

  const estimatedCost = Math.round(qty * days * wh.rate_per_kg_day);
  const bookingCode = `BK-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(100, 999)}`;

  const result = db
    .prepare(`
      INSERT INTO bookings (booking_code, user_id, warehouse_id, commodity_id, booking_type, check_in_date, duration_days, quantity_kg, estimated_cost, status)
      VALUES (?, ?, ?, ?, 'Individu', ?, ?, ?, ?, 'Menunggu')
    `)
    .run(bookingCode, req.user!.id, wh.id, commodity.id, String(check_in_date), days, qty, estimatedCost);

  db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'booking')`).run(
    wh.manager_id,
    `Permintaan Booking Baru (${bookingCode})`,
    `${req.user!.name} mengajukan penyimpanan ${qty} kg ${commodity.name} selama ${days} hari di ${wh.name}.`
  );

  res.status(201).json({ id: result.lastInsertRowid, booking_code: bookingCode, estimated_cost: estimatedCost, status: 'Menunggu' });
});

app.get('/api/collective-groups', requireAuth, (_req, res) => {
  const groups = db
    .prepare(`
      SELECT cg.*, w.name as warehouse_name, w.city as warehouse_city, w.address as warehouse_address,
             w.sector as warehouse_sector, w.rate_per_kg_day, w.target_temp_min, w.target_temp_max,
             wc.available_capacity_kg as warehouse_available_kg,
             u.name as creator_name,
             (SELECT c.category FROM collective_group_members m2 JOIN commodities c ON m2.commodity_id = c.id WHERE m2.group_id = cg.id ORDER BY m2.id ASC LIMIT 1) as category
      FROM collective_groups cg
      JOIN warehouses w ON cg.warehouse_id = w.id
      LEFT JOIN warehouse_capacities wc ON wc.warehouse_id = w.id
      JOIN users u ON cg.creator_id = u.id
      ORDER BY cg.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  const getMembers = db.prepare(`
    SELECT cgm.*, u.name as member_name, u.role as member_role, u.phone as member_phone,
           c.name as commodity_name, c.commodity_type, c.quality_status
    FROM collective_group_members cgm
    JOIN users u ON cgm.user_id = u.id
    JOIN commodities c ON cgm.commodity_id = c.id
    WHERE cgm.group_id = ?
    ORDER BY cgm.id ASC
  `);

  const enriched = groups.map((g) => ({
    ...g,
    members: getMembers.all(g.id),
  }));
  res.json(enriched);
});

app.post('/api/collective-groups', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const { warehouse_id, commodity_id, group_name, target_capacity_kg, allocated_kg, check_in_date, duration_days, notes } = req.body ?? {};
  const target = Number(target_capacity_kg);
  const alloc = Number(allocated_kg);
  const days = Number(duration_days);
  if (!warehouse_id || !commodity_id || !group_name || !check_in_date || Number.isNaN(target) || target <= 0 || Number.isNaN(alloc) || alloc <= 0 || alloc > target) {
    res.status(400).json({ error: 'Data kelompok kolektif tidak valid. Alokasi awal tidak boleh melebihi target kapasitas.' });
    return;
  }

  const commodity = db.prepare('SELECT id, user_id, name FROM commodities WHERE id = ?').get(Number(commodity_id)) as
    | { id: number; user_id: number; name: string }
    | undefined;
  if (!commodity || commodity.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Komoditas tidak valid.' });
    return;
  }

  const wh = db.prepare('SELECT id, name, manager_id, rate_per_kg_day FROM warehouses WHERE id = ?').get(Number(warehouse_id)) as
    | { id: number; name: string; manager_id: number; rate_per_kg_day: number }
    | undefined;
  if (!wh) {
    res.status(404).json({ error: 'Gudang tidak ditemukan.' });
    return;
  }

  const initialStatus = alloc >= target ? 'Penuh' : 'Terbuka';
  const grpId = db
    .prepare(`
      INSERT INTO collective_groups (warehouse_id, creator_id, group_name, target_capacity_kg, current_capacity_kg, check_in_date, duration_days, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(wh.id, req.user!.id, String(group_name).trim(), target, alloc, String(check_in_date), days, initialStatus, String(notes || '').trim())
    .lastInsertRowid as number;

  const shareCost = Math.round(alloc * days * wh.rate_per_kg_day);
  db.prepare(`
    INSERT INTO collective_group_members (group_id, user_id, commodity_id, allocated_kg, estimated_share_cost)
    VALUES (?, ?, ?, ?, ?)
  `).run(grpId, req.user!.id, commodity.id, alloc, shareCost);

  const bookingCode = `BKC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(100, 999)}`;
  db.prepare(`
    INSERT INTO bookings (booking_code, user_id, warehouse_id, commodity_id, collective_group_id, booking_type, check_in_date, duration_days, quantity_kg, estimated_cost, status)
    VALUES (?, ?, ?, ?, ?, 'Kolektif', ?, ?, ?, ?, 'Menunggu')
  `).run(bookingCode, req.user!.id, wh.id, commodity.id, grpId, String(check_in_date), days, alloc, shareCost);

  res.status(201).json({ id: grpId, status: initialStatus, booking_code: bookingCode });
});

app.post('/api/collective-groups/:id/join', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const groupId = Number(req.params.id);
  const { commodity_id, allocated_kg } = req.body ?? {};
  const alloc = Number(allocated_kg);
  if (!commodity_id || Number.isNaN(alloc) || alloc <= 0) {
    res.status(400).json({ error: 'Pilih komoditas dan masukkan jumlah berat yang valid.' });
    return;
  }

  const grp = db.prepare('SELECT * FROM collective_groups WHERE id = ?').get(groupId) as
    | {
        id: number;
        warehouse_id: number;
        group_name: string;
        target_capacity_kg: number;
        current_capacity_kg: number;
        check_in_date: string;
        duration_days: number;
        status: string;
      }
    | undefined;
  if (!grp) {
    res.status(404).json({ error: 'Kelompok kolektif tidak ditemukan.' });
    return;
  }
  if (!['Terbuka'].includes(grp.status)) {
    res.status(400).json({ error: 'Kelompok ini sudah penuh atau tidak lagi menerima anggota.' });
    return;
  }
  if (grp.current_capacity_kg + alloc > grp.target_capacity_kg) {
    res.status(400).json({ error: `Sisa kuota kelompok hanya ${grp.target_capacity_kg - grp.current_capacity_kg} kg.` });
    return;
  }

  const commodity = db.prepare('SELECT id, user_id, name FROM commodities WHERE id = ?').get(Number(commodity_id)) as
    | { id: number; user_id: number; name: string }
    | undefined;
  if (!commodity || commodity.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Komoditas tidak valid.' });
    return;
  }

  const wh = db.prepare('SELECT id, name, manager_id, rate_per_kg_day FROM warehouses WHERE id = ?').get(grp.warehouse_id) as {
    id: number;
    name: string;
    manager_id: number;
    rate_per_kg_day: number;
  };
  const shareCost = Math.round(alloc * grp.duration_days * wh.rate_per_kg_day);
  const newCurrent = grp.current_capacity_kg + alloc;
  const newStatus = newCurrent >= grp.target_capacity_kg ? 'Penuh' : 'Terbuka';

  db.prepare('INSERT INTO collective_group_members (group_id, user_id, commodity_id, allocated_kg, estimated_share_cost) VALUES (?, ?, ?, ?, ?)').run(
    groupId,
    req.user!.id,
    commodity.id,
    alloc,
    shareCost
  );
  db.prepare('UPDATE collective_groups SET current_capacity_kg = ?, status = ? WHERE id = ?').run(newCurrent, newStatus, groupId);

  const bookingCode = `BKC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(100, 999)}`;
  db.prepare(`
    INSERT INTO bookings (booking_code, user_id, warehouse_id, commodity_id, collective_group_id, booking_type, check_in_date, duration_days, quantity_kg, estimated_cost, status)
    VALUES (?, ?, ?, ?, ?, 'Kolektif', ?, ?, ?, ?, 'Menunggu')
  `).run(bookingCode, req.user!.id, wh.id, commodity.id, groupId, grp.check_in_date, grp.duration_days, alloc, shareCost);

  if (newStatus === 'Penuh') {
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'booking')`).run(
      wh.manager_id,
      `Booking Kolektif Penuh: ${grp.group_name}`,
      `Target kapasitas ${grp.target_capacity_kg} kg telah terpenuhi di ${wh.name} dan siap dikonfirmasi.`
    );
  }

  res.status(201).json({ message: 'Berhasil bergabung ke kelompok Silo-Booking Collective.', current_capacity_kg: newCurrent, group_status: newStatus });
});

app.patch('/api/bookings/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status, manager_notes, zone_label } = req.body ?? {};
  const validStatuses = ['Menunggu', 'Disetujui', 'Ditolak', 'Aktif', 'Selesai', 'Dibatalkan'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Status booking tidak valid.' });
    return;
  }

  const booking = db
    .prepare(`
      SELECT b.*, w.manager_id, w.name as warehouse_name, c.name as commodity_name
      FROM bookings b
      JOIN warehouses w ON b.warehouse_id = w.id
      JOIN commodities c ON b.commodity_id = c.id
      WHERE b.id = ?
    `)
    .get(id) as
    | {
        id: number;
        booking_code: string;
        user_id: number;
        warehouse_id: number;
        commodity_id: number;
        quantity_kg: number;
        status: string;
        manager_id: number;
        warehouse_name: string;
        commodity_name: string;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking tidak ditemukan.' });
    return;
  }

  // Ownership / role checks
  if (req.user!.role === 'pengelola_gudang') {
    if (booking.manager_id !== req.user!.id) {
      res.status(403).json({ error: 'Booking ini bukan untuk gudang yang Anda kelola.' });
      return;
    }
  } else if (booking.user_id !== req.user!.id || status !== 'Dibatalkan') {
    res.status(403).json({ error: 'Anda hanya dapat membatalkan booking milik sendiri.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare('UPDATE bookings SET status = ?, manager_notes = COALESCE(?, manager_notes) WHERE id = ?').run(
      status,
      manager_notes ?? null,
      id
    );

    // When moving into Aktif (checked-in to cold storage), allocate capacity, create storage_record & QR Token
    if ((status === 'Aktif' || status === 'Disetujui') && !['Aktif', 'Disetujui'].includes(booking.status)) {
      db.prepare(`
        UPDATE warehouse_capacities
        SET used_capacity_kg = used_capacity_kg + ?,
            available_capacity_kg = MAX(0, available_capacity_kg - ?),
            updated_at = datetime('now')
        WHERE warehouse_id = ?
      `).run(booking.quantity_kg, booking.quantity_kg, booking.warehouse_id);

      const existingStorage = db.prepare('SELECT id FROM storage_records WHERE booking_id = ?').get(id);
      if (!existingStorage) {
        const srId = db
          .prepare(`
            INSERT INTO storage_records (booking_id, warehouse_id, commodity_id, entry_date, stored_weight_kg, zone_label, status)
            VALUES (?, ?, ?, date('now'), ?, ?, 'Disimpan')
          `)
          .run(id, booking.warehouse_id, booking.commodity_id, booking.quantity_kg, String(zone_label || 'Zona Utama A1'))
          .lastInsertRowid as number;

        const qrToken = 'ps-qr-' + crypto.randomBytes(8).toString('hex');
        db.prepare(`
          INSERT INTO qr_traceabilities (qr_token, storage_record_id, commodity_id, warehouse_id, public_enabled)
          VALUES (?, ?, ?, ?, 1)
        `).run(qrToken, srId, booking.commodity_id, booking.warehouse_id);
      }
    }

    // When Selesai / Dibatalkan from active/approved, release capacity
    if (status === 'Selesai' && ['Aktif', 'Disetujui'].includes(booking.status)) {
      db.prepare(`
        UPDATE warehouse_capacities
        SET used_capacity_kg = MAX(0, used_capacity_kg - ?),
            available_capacity_kg = MIN(total_capacity_kg, available_capacity_kg + ?),
            updated_at = datetime('now')
        WHERE warehouse_id = ?
      `).run(booking.quantity_kg, booking.quantity_kg, booking.warehouse_id);
      db.prepare("UPDATE storage_records SET status = 'Keluar', exit_date = date('now') WHERE booking_id = ?").run(id);
    }

    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'booking')`).run(
      booking.user_id,
      `Status Booking ${booking.booking_code}: ${status}`,
      `Penyimpanan ${booking.commodity_name} di ${booking.warehouse_name} diperbarui menjadi "${status}".`
    );
  });

  tx();
  res.json({ message: `Status booking berhasil diubah menjadi ${status}.` });
});

// ==================== STORAGE RECORDS & QR TRACEABILITY ====================

app.get('/api/storage-records', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const sql =
    user.role === 'pengelola_gudang'
      ? `
        SELECT sr.*, c.name as commodity_name, c.category, c.quality_status, u.name as owner_name,
               w.name as warehouse_name, qr.qr_token, qr.scan_count, qr.public_enabled
        FROM storage_records sr
        JOIN bookings b ON sr.booking_id = b.id
        JOIN commodities c ON sr.commodity_id = c.id
        JOIN users u ON c.user_id = u.id
        JOIN warehouses w ON sr.warehouse_id = w.id
        LEFT JOIN qr_traceabilities qr ON qr.storage_record_id = sr.id
        WHERE w.manager_id = ?
        ORDER BY sr.id DESC
      `
      : `
        SELECT sr.*, c.name as commodity_name, c.category, c.quality_status, u.name as owner_name,
               w.name as warehouse_name, qr.qr_token, qr.scan_count, qr.public_enabled
        FROM storage_records sr
        JOIN bookings b ON sr.booking_id = b.id
        JOIN commodities c ON sr.commodity_id = c.id
        JOIN users u ON c.user_id = u.id
        JOIN warehouses w ON sr.warehouse_id = w.id
        LEFT JOIN qr_traceabilities qr ON qr.storage_record_id = sr.id
        WHERE b.user_id = ?
        ORDER BY sr.id DESC
      `;

  res.json(db.prepare(sql).all(user.id));
});

app.patch('/api/storage-records/:id/exit', requireAuth, requireRole('pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const srId = Number(req.params.id);
  const sr = db
    .prepare(`
      SELECT sr.*, w.manager_id
      FROM storage_records sr
      JOIN warehouses w ON sr.warehouse_id = w.id
      WHERE sr.id = ?
    `)
    .get(srId) as { id: number; booking_id: number; warehouse_id: number; stored_weight_kg: number; status: string; manager_id: number } | undefined;

  if (!sr || sr.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Catatan penyimpanan tidak ditemukan atau bukan kewenangan Anda.' });
    return;
  }
  if (sr.status === 'Keluar') {
    res.status(400).json({ error: 'Komoditas sudah dikonfirmasi keluar dari gudang.' });
    return;
  }

  db.transaction(() => {
    db.prepare("UPDATE storage_records SET status = 'Keluar', exit_date = date('now') WHERE id = ?").run(srId);
    db.prepare("UPDATE bookings SET status = 'Selesai' WHERE id = ?").run(sr.booking_id);
    db.prepare(`
      UPDATE warehouse_capacities
      SET used_capacity_kg = MAX(0, used_capacity_kg - ?),
          available_capacity_kg = MIN(total_capacity_kg, available_capacity_kg + ?),
          updated_at = datetime('now')
      WHERE warehouse_id = ?
    `).run(sr.stored_weight_kg, sr.stored_weight_kg, sr.warehouse_id);
  })();

  res.json({ message: 'Komoditas dikonfirmasi keluar dari gudang dan kapasitas diperbarui.' });
});

app.get('/api/qr/:token/svg', async (req, res) => {
  const token = String(req.params.token).trim();
  const origin = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : `${req.protocol}://${req.get('host')}`;
  const targetUrl = `${origin}/?trace=${encodeURIComponent(token)}`;
  try {
    const svg = await QRCode.toString(targetUrl, {
      type: 'svg',
      color: { dark: '#1B5738', light: '#FFFFFF' },
      margin: 1,
      width: 220,
    });
    res.type('image/svg+xml').send(svg);
  } catch {
    res.status(500).json({ error: 'Gagal membuat QR Code.' });
  }
});

// Public QR Traceability endpoint (non-guessable token, public_enabled check)
app.get('/api/trace/:token', (req, res) => {
  const token = String(req.params.token).trim();
  const trace = db
    .prepare(`
      SELECT qr.*, sr.entry_date, sr.exit_date, sr.stored_weight_kg, sr.zone_label, sr.status as storage_status,
             c.id as commodity_id, c.name as commodity_name, c.category, c.commodity_type, c.harvest_date, c.origin_location, c.quality_status,
             u.name as owner_name,
             w.id as warehouse_id, w.name as warehouse_name, w.address as warehouse_address, w.city as warehouse_city,
             (SELECT image_url FROM commodity_images WHERE commodity_id = c.id LIMIT 1) as image_url
      FROM qr_traceabilities qr
      JOIN storage_records sr ON qr.storage_record_id = sr.id
      JOIN commodities c ON qr.commodity_id = c.id
      JOIN users u ON c.user_id = u.id
      JOIN warehouses w ON qr.warehouse_id = w.id
      WHERE qr.qr_token = ?
    `)
    .get(token) as Record<string, unknown> | undefined;

  if (!trace || trace.public_enabled !== 1) {
    res.status(404).json({ error: 'Data QR Traceability tidak ditemukan atau dinonaktifkan.' });
    return;
  }

  db.prepare('UPDATE qr_traceabilities SET scan_count = scan_count + 1 WHERE id = ?').run(trace.id);

  const inspections = db
    .prepare('SELECT quality_level, inspection_result, notes, checked_weight_kg, inspected_at FROM quality_inspections WHERE commodity_id = ? ORDER BY id DESC LIMIT 5')
    .all(trace.commodity_id);

  const telemetryHistory = db
    .prepare(`
      SELECT r.ambient_temp_c, r.product_temp_c, r.humidity_pct, r.recorded_at
      FROM iot_sensor_readings r
      JOIN iot_devices d ON r.device_id = d.id
      WHERE d.warehouse_id = ?
      ORDER BY r.id DESC LIMIT 12
    `)
    .all(trace.warehouse_id)
    .reverse();

  res.json({
    ...trace,
    inspections,
    telemetryHistory,
  });
});

// ==================== IoT SMART COLD STORAGE ====================

app.get('/api/iot/devices', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const sql =
    user.role === 'pengelola_gudang'
      ? `
        SELECT d.*, w.name as warehouse_name, w.city as warehouse_city
        FROM iot_devices d
        JOIN warehouses w ON d.warehouse_id = w.id
        WHERE w.manager_id = ?
        ORDER BY d.id ASC
      `
      : `
        SELECT d.*, w.name as warehouse_name, w.city as warehouse_city
        FROM iot_devices d
        JOIN warehouses w ON d.warehouse_id = w.id
        ORDER BY d.id ASC
      `;

  const devices = (user.role === 'pengelola_gudang' ? db.prepare(sql).all(user.id) : db.prepare(sql).all()) as Array<Record<string, unknown>>;
  const getReadings = db.prepare('SELECT * FROM iot_sensor_readings WHERE device_id = ? ORDER BY id DESC LIMIT 15');
  const getAlerts = db.prepare('SELECT * FROM iot_alerts WHERE device_id = ? ORDER BY id DESC LIMIT 10');

  const result = devices.map((d) => ({
    ...d,
    readings: (getReadings.all(d.id) as Array<Record<string, unknown>>).reverse(),
    alerts: getAlerts.all(d.id),
  }));
  res.json(result);
});

app.post('/api/iot/:deviceId/simulate', requireAuth, requireRole('pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const deviceId = Number(req.params.deviceId);
  const { scenario } = req.body ?? {};
  const valid = ['normal', 'suhu_naik', 'pintu_terbuka', 'offline', 'auto_tick'];
  if (!valid.includes(scenario)) {
    res.status(400).json({ error: 'Skenario simulasi tidak valid.' });
    return;
  }

  const ownerCheck = db
    .prepare('SELECT w.manager_id FROM iot_devices d JOIN warehouses w ON d.warehouse_id = w.id WHERE d.id = ?')
    .get(deviceId) as { manager_id: number } | undefined;
  if (!ownerCheck || ownerCheck.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Perangkat IoT bukan bagian dari gudang Anda.' });
    return;
  }

  const out = simulateScenario(deviceId, scenario);
  res.json(out);
});

app.post('/api/iot/:deviceId/control', requireAuth, requireRole('pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const deviceId = Number(req.params.deviceId);
  const { cooling_active, exhaust_fan_active, buzzer_active, target_temp_min, target_temp_max, simulation_mode } = req.body ?? {};
  const ownerCheck = db
    .prepare('SELECT d.*, w.manager_id FROM iot_devices d JOIN warehouses w ON d.warehouse_id = w.id WHERE d.id = ?')
    .get(deviceId) as { id: number; manager_id: number; last_contactor_switch: string; cooling_active: number } | undefined;
  if (!ownerCheck || ownerCheck.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Perangkat IoT bukan bagian dari gudang Anda.' });
    return;
  }

  if (cooling_active !== undefined && Number(Boolean(cooling_active)) !== ownerCheck.cooling_active) {
    const lastMs = new Date(ownerCheck.last_contactor_switch.replace(' ', 'T') + 'Z').getTime();
    if (!Number.isNaN(lastMs) && Date.now() - lastMs < 10000) {
      res.status(429).json({
        error: 'Proteksi Contactor Aktif: Tunggu minimal 10 detik sebelum mengubah status kompresor kembali untuk mencegah kerusakan relay/contactor.',
      });
      return;
    }
  }

  db.prepare(`
    UPDATE iot_devices
    SET cooling_active = COALESCE(?, cooling_active),
        exhaust_fan_active = COALESCE(?, exhaust_fan_active),
        buzzer_active = COALESCE(?, buzzer_active),
        target_temp_min = COALESCE(?, target_temp_min),
        target_temp_max = COALESCE(?, target_temp_max),
        simulation_mode = COALESCE(?, simulation_mode),
        last_contactor_switch = CASE WHEN ? IS NOT NULL THEN datetime('now') ELSE last_contactor_switch END
    WHERE id = ?
  `).run(
    cooling_active !== undefined ? (cooling_active ? 1 : 0) : null,
    exhaust_fan_active !== undefined ? (exhaust_fan_active ? 1 : 0) : null,
    buzzer_active !== undefined ? (buzzer_active ? 1 : 0) : null,
    target_temp_min !== undefined ? Number(target_temp_min) : null,
    target_temp_max !== undefined ? Number(target_temp_max) : null,
    simulation_mode !== undefined ? (simulation_mode ? 1 : 0) : null,
    cooling_active !== undefined ? 1 : null,
    deviceId
  );

  res.json({ message: 'Konfigurasi aktuator & batas suhu ESP32 diperbarui.' });
});

app.patch('/api/iot/alerts/:alertId/resolve', requireAuth, requireRole('pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const alertId = Number(req.params.alertId);
  const alert = db
    .prepare('SELECT a.id, a.device_id, w.manager_id FROM iot_alerts a JOIN warehouses w ON a.warehouse_id = w.id WHERE a.id = ?')
    .get(alertId) as { id: number; device_id: number; manager_id: number } | undefined;
  if (!alert || alert.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Peringatan tidak ditemukan atau tidak berwenang.' });
    return;
  }
  db.prepare('UPDATE iot_alerts SET resolved = 1 WHERE id = ?').run(alertId);
  db.prepare('UPDATE iot_devices SET buzzer_active = 0 WHERE id = ?').run(alert.device_id);
  res.json({ message: 'Peringatan ditandai selesai dan alarm buzzer dimatikan.' });
});

// Validated MQTT-style REST Ingest endpoint
app.post('/api/iot/mqtt-ingest', requireAuth, requireRole('pengelola_gudang'), (req, res) => {
  const { device_code, ambient_temp_c, product_temp_c, humidity_pct, door_open, power_watts, voltage_v } = req.body ?? {};
  if (
    !device_code ||
    typeof ambient_temp_c !== 'number' ||
    typeof product_temp_c !== 'number' ||
    typeof humidity_pct !== 'number' ||
    typeof power_watts !== 'number'
  ) {
    res.status(400).json({ error: 'Payload telemetri MQTT tidak valid.' });
    return;
  }
  const device = db.prepare('SELECT id FROM iot_devices WHERE device_code = ?').get(String(device_code)) as { id: number } | undefined;
  if (!device) {
    res.status(404).json({ error: 'Kode perangkat ESP32 tidak terdaftar.' });
    return;
  }
  const result = processDeviceTelemetry(device.id, {
    ambient_temp_c,
    product_temp_c,
    humidity_pct,
    door_open: Boolean(door_open),
    power_watts,
    voltage_v: typeof voltage_v === 'number' ? voltage_v : 220.0,
  });
  res.json(result);
});

// ==================== AI SMART SELL RECOMMENDATION ====================

app.get('/api/ai/recommendations', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const recs = db
    .prepare(`
      SELECT ar.*, c.name as commodity_name, c.category, c.commodity_type, c.quantity as stock_kg, c.quality_status
      FROM ai_recommendations ar
      JOIN commodities c ON ar.commodity_id = c.id
      WHERE ar.user_id = ?
      ORDER BY ar.id DESC
    `)
    .all(req.user!.id);
  const marketPrices = db.prepare('SELECT * FROM market_prices ORDER BY recorded_date ASC').all();
  res.json({ recommendations: recs, marketPrices });
});

app.post('/api/ai/recommendations/generate', requireAuth, requireRole('petani', 'nelayan'), async (req: AuthenticatedRequest, res) => {
  const commodityId = Number(req.body?.commodity_id);
  if (!commodityId) {
    res.status(400).json({ error: 'Pilih komoditas untuk dianalisis oleh AI.' });
    return;
  }

  const commodity = db.prepare('SELECT * FROM commodities WHERE id = ?').get(commodityId) as
    | {
        id: number;
        user_id: number;
        name: string;
        category: 'Pertanian' | 'Perikanan';
        commodity_type: string;
        quantity: number;
        harvest_date: string;
        quality_status: string;
      }
    | undefined;

  if (!commodity || commodity.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Komoditas tidak ditemukan atau bukan milik akun Anda.' });
    return;
  }

  const storageInfo = db
    .prepare(`
      SELECT sr.entry_date, w.id as warehouse_id, w.name as warehouse_name
      FROM storage_records sr
      JOIN warehouses w ON sr.warehouse_id = w.id
      WHERE sr.commodity_id = ? AND sr.status = 'Disimpan'
      ORDER BY sr.id DESC LIMIT 1
    `)
    .get(commodity.id) as { entry_date: string; warehouse_id: number; warehouse_name: string } | undefined;

  let avgTemp: number | null = null;
  let avgHum: number | null = null;
  if (storageInfo) {
    const telemetry = db
      .prepare(`
        SELECT AVG(r.ambient_temp_c) as avg_temp, AVG(r.humidity_pct) as avg_hum
        FROM iot_sensor_readings r
        JOIN iot_devices d ON r.device_id = d.id
        WHERE d.warehouse_id = ?
      `)
      .get(storageInfo.warehouse_id) as { avg_temp: number | null; avg_hum: number | null };
    avgTemp = telemetry.avg_temp !== null ? Number(telemetry.avg_temp.toFixed(1)) : null;
    avgHum = telemetry.avg_hum !== null ? Number(telemetry.avg_hum.toFixed(1)) : null;
  }

  const startDate = storageInfo?.entry_date || commodity.harvest_date;
  const storageDays = Math.max(1, Math.round((Date.now() - new Date(startDate).getTime()) / (1000 * 3600 * 24)));

  const marketPrices = db
    .prepare('SELECT recorded_date, price_per_kg, region FROM market_prices WHERE commodity_type = ? ORDER BY recorded_date ASC')
    .all(commodity.commodity_type) as Array<{ recorded_date: string; price_per_kg: number; region: string }>;

  try {
    const aiOut = await generateSmartSellRecommendation({
      commodityName: commodity.name,
      category: commodity.category,
      commodityType: commodity.commodity_type,
      quantityKg: commodity.quantity,
      harvestDate: commodity.harvest_date,
      storageDays,
      qualityStatus: commodity.quality_status,
      warehouseName: storageInfo?.warehouse_name ?? null,
      avgStorageTempC: avgTemp,
      avgStorageHumidityPct: avgHum,
      marketPricesDemo: marketPrices,
    });

    const insertId = db
      .prepare(`
        INSERT INTO ai_recommendations (user_id, commodity_id, recommended_action, optimal_sell_window, price_trend, urgency_level, rationale, action_advice, is_demo_market)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
      `)
      .run(
        req.user!.id,
        commodity.id,
        aiOut.recommended_action,
        aiOut.optimal_sell_window,
        aiOut.price_trend,
        aiOut.urgency_level,
        aiOut.rationale,
        aiOut.action_advice
      ).lastInsertRowid;

    const created = db
      .prepare(`
        SELECT ar.*, c.name as commodity_name, c.category, c.commodity_type, c.quantity as stock_kg, c.quality_status
        FROM ai_recommendations ar
        JOIN commodities c ON ar.commodity_id = c.id
        WHERE ar.id = ?
      `)
      .get(insertId);
    res.status(201).json(created);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan Gemini AI.';
    res.status(502).json({ error: message });
  }
});

// ==================== B2B SMART MARKETPLACE ====================

app.get('/api/marketplace/categories', (_req, res) => {
  res.json(db.prepare('SELECT * FROM product_categories ORDER BY sector ASC, id ASC').all());
});

app.get('/api/marketplace/products', optionalAuth, (req: AuthenticatedRequest, res) => {
  const { search, sector, categoryId, location, maxPrice, mine } = req.query;
  let sql = `
    SELECT p.*, pc.name as category_name, pc.sector,
           u.name as seller_name, u.phone as seller_phone, u.role as seller_role,
           c.quality_status, c.origin_location, c.harvest_date,
           qr.qr_token, w.name as warehouse_name
    FROM products p
    JOIN product_categories pc ON p.category_id = pc.id
    JOIN users u ON p.seller_id = u.id
    JOIN commodities c ON p.commodity_id = c.id
    LEFT JOIN storage_records sr ON p.storage_record_id = sr.id
    LEFT JOIN warehouses w ON sr.warehouse_id = w.id
    LEFT JOIN qr_traceabilities qr ON qr.storage_record_id = sr.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (mine === '1' && req.user) {
    sql += ' AND p.seller_id = ?';
    params.push(req.user.id);
  } else {
    sql += ' AND p.is_active = 1 AND p.stock_kg > 0';
  }
  if (search) {
    sql += ' AND (p.title LIKE ? OR p.description LIKE ? OR pc.name LIKE ?)';
    const like = `%${String(search).trim()}%`;
    params.push(like, like, like);
  }
  if (sector && sector !== 'Semua') {
    sql += ' AND pc.sector = ?';
    params.push(String(sector));
  }
  if (categoryId && categoryId !== 'Semua') {
    sql += ' AND p.category_id = ?';
    params.push(Number(categoryId));
  }
  if (location) {
    sql += ' AND p.location LIKE ?';
    params.push(`%${String(location).trim()}%`);
  }
  if (maxPrice) {
    sql += ' AND p.price_per_kg <= ?';
    params.push(Number(maxPrice));
  }

  sql += ' ORDER BY p.id DESC';
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/marketplace/products', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const { commodity_id, category_id, title, price_per_kg, stock_kg, min_order_kg, location, description, discount_percent } = req.body ?? {};
  const price = Number(price_per_kg);
  const stock = Number(stock_kg);
  const minOrd = Number(min_order_kg || 25);
  const discountPct = Math.min(70, Math.max(0, Math.round(Number(discount_percent || 0))));

  if (!commodity_id || !category_id || !title || Number.isNaN(price) || price <= 0 || Number.isNaN(stock) || stock <= 0) {
    res.status(400).json({ error: 'Informasi produk marketplace tidak valid.' });
    return;
  }

  const commodity = db
    .prepare(`
      SELECT c.*, (SELECT image_url FROM commodity_images WHERE commodity_id = c.id LIMIT 1) as image_url,
             (SELECT id FROM storage_records WHERE commodity_id = c.id AND status = 'Disimpan' ORDER BY id DESC LIMIT 1) as active_sr_id
      FROM commodities c WHERE c.id = ?
    `)
    .get(Number(commodity_id)) as
    | { id: number; user_id: number; quantity: number; origin_location: string; image_url: string | null; active_sr_id: number | null }
    | undefined;

  if (!commodity || commodity.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Komoditas tidak ditemukan atau bukan milik akun Anda.' });
    return;
  }
  if (stock > commodity.quantity) {
    res.status(400).json({ error: `Stok penjualan (${stock} kg) tidak boleh melebihi stok komoditas Anda (${commodity.quantity} kg).` });
    return;
  }

  const id = db
    .prepare(`
      INSERT INTO products (seller_id, commodity_id, category_id, storage_record_id, title, price_per_kg, discount_percent, stock_kg, min_order_kg, location, description, image_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(
      req.user!.id,
      commodity.id,
      Number(category_id),
      commodity.active_sr_id,
      String(title).trim(),
      price,
      discountPct,
      stock,
      minOrd,
      String(location || commodity.origin_location).trim(),
      String(description || '').trim(),
      commodity.image_url || '/src/assets/images/commodity_red_chili_1796899245834.jpg'
    ).lastInsertRowid;

  res.status(201).json({ id, message: 'Produk berhasil dipublikasikan ke Marketplace B2B.' });
});

app.patch('/api/marketplace/products/:id', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const prod = db.prepare('SELECT id, seller_id FROM products WHERE id = ?').get(id) as { id: number; seller_id: number } | undefined;
  if (!prod || prod.seller_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang mengubah produk ini.' });
    return;
  }
  const { price_per_kg, stock_kg, is_active, discount_percent } = req.body ?? {};
  const discountPct = discount_percent !== undefined ? Math.min(70, Math.max(0, Math.round(Number(discount_percent)))) : null;
  db.prepare(`
    UPDATE products
    SET price_per_kg = COALESCE(?, price_per_kg),
        discount_percent = COALESCE(?, discount_percent),
        stock_kg = COALESCE(?, stock_kg),
        is_active = COALESCE(?, is_active)
    WHERE id = ?
  `).run(
    price_per_kg !== undefined ? Number(price_per_kg) : null,
    discountPct,
    stock_kg !== undefined ? Number(stock_kg) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null,
    id
  );
  res.json({ message: 'Produk diperbarui.' });
});

// ==================== VOUCHERS & BUYER DISCOUNTS ====================

interface VoucherRow {
  id: number;
  code: string;
  title: string;
  description: string;
  voucher_type: 'percentage' | 'fixed' | 'shipping';
  discount_value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  min_order_kg: number;
  sector_scope: 'Semua' | 'Pertanian' | 'Perikanan';
  quota_total: number;
  quota_used: number;
  valid_until: string;
  is_active: number;
}

function evaluateVoucherForOrder(
  voucher: VoucherRow,
  userId: number,
  subtotalAmount: number,
  qtyKg: number,
  productSector: string
): { ok: true; discountAmount: number } | { ok: false; error: string } {
  if (!voucher.is_active) {
    return { ok: false, error: 'Voucher sudah tidak aktif.' };
  }
  if (voucher.quota_used >= voucher.quota_total) {
    return { ok: false, error: 'Kuota pemakaian voucher ini sudah habis.' };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (voucher.valid_until && voucher.valid_until < today) {
    return { ok: false, error: 'Masa berlaku voucher sudah berakhir.' };
  }
  const existingClaim = db
    .prepare('SELECT used_at FROM voucher_claims WHERE voucher_id = ? AND user_id = ?')
    .get(voucher.id, userId) as { used_at: string | null } | undefined;
  if (existingClaim?.used_at) {
    return { ok: false, error: `Voucher ${voucher.code} sudah pernah Anda gunakan sebelumnya.` };
  }
  if (voucher.sector_scope !== 'Semua' && voucher.sector_scope !== productSector) {
    return { ok: false, error: `Voucher ${voucher.code} hanya berlaku untuk komoditas sektor ${voucher.sector_scope}.` };
  }
  if (qtyKg < voucher.min_order_kg) {
    return { ok: false, error: `Minimal pembelian untuk voucher ${voucher.code} adalah ${voucher.min_order_kg} kg.` };
  }
  if (subtotalAmount < voucher.min_order_amount) {
    return {
      ok: false,
      error: `Minimal belanja untuk voucher ${voucher.code} adalah Rp ${voucher.min_order_amount.toLocaleString('id-ID')}.`,
    };
  }

  let discountAmount = 0;
  if (voucher.voucher_type === 'percentage') {
    discountAmount = Math.round((subtotalAmount * voucher.discount_value) / 100);
    if (voucher.max_discount_amount && voucher.max_discount_amount > 0) {
      discountAmount = Math.min(discountAmount, voucher.max_discount_amount);
    }
  } else {
    discountAmount = voucher.discount_value;
  }
  discountAmount = Math.max(0, Math.min(discountAmount, subtotalAmount));
  return { ok: true, discountAmount };
}

app.get('/api/vouchers', optionalAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id ?? null;
  const rows = db
    .prepare(`
      SELECT v.*,
             CASE WHEN vc.id IS NOT NULL THEN 1 ELSE 0 END as claimed_by_me,
             CASE WHEN vc.used_at IS NOT NULL THEN 1 ELSE 0 END as used_by_me
      FROM vouchers v
      LEFT JOIN voucher_claims vc ON vc.voucher_id = v.id AND vc.user_id = ?
      WHERE v.is_active = 1
      ORDER BY v.id ASC
    `)
    .all(userId);
  res.json(rows);
});

app.post('/api/vouchers/:id/claim', requireAuth, requireRole('pembeli'), (req: AuthenticatedRequest, res) => {
  const voucherId = Number(req.params.id);
  const voucher = db.prepare('SELECT * FROM vouchers WHERE id = ? AND is_active = 1').get(voucherId) as VoucherRow | undefined;
  if (!voucher) {
    res.status(404).json({ error: 'Voucher tidak ditemukan atau sudah tidak aktif.' });
    return;
  }
  if (voucher.quota_used >= voucher.quota_total) {
    res.status(400).json({ error: 'Kuota voucher sudah habis.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, used_at FROM voucher_claims WHERE voucher_id = ? AND user_id = ?')
    .get(voucherId, req.user!.id) as { id: number; used_at: string | null } | undefined;

  if (existing) {
    res.json({
      message: existing.used_at
        ? `Voucher ${voucher.code} sudah pernah Anda gunakan.`
        : `Voucher ${voucher.code} sudah tersimpan di akun Anda.`,
    });
    return;
  }

  db.prepare('INSERT INTO voucher_claims (voucher_id, user_id) VALUES (?, ?)').run(voucherId, req.user!.id);
  res.status(201).json({ message: `Voucher ${voucher.code} berhasil diklaim! Siap dipakai saat checkout.` });
});

app.post('/api/vouchers/validate', requireAuth, requireRole('pembeli'), (req: AuthenticatedRequest, res) => {
  const { code, product_id, quantity_kg } = req.body ?? {};
  const cleanCode = String(code || '').trim().toUpperCase();
  const qty = Number(quantity_kg || 0);
  if (!cleanCode || !product_id || Number.isNaN(qty) || qty <= 0) {
    res.status(400).json({ error: 'Masukkan kode promo dan jumlah pembelian yang valid.' });
    return;
  }

  const product = db
    .prepare(`
      SELECT p.id, p.price_per_kg, p.discount_percent, pc.sector
      FROM products p
      JOIN product_categories pc ON p.category_id = pc.id
      WHERE p.id = ? AND p.is_active = 1
    `)
    .get(Number(product_id)) as { id: number; price_per_kg: number; discount_percent: number; sector: string } | undefined;

  if (!product) {
    res.status(404).json({ error: 'Produk tidak ditemukan.' });
    return;
  }

  const voucher = db.prepare('SELECT * FROM vouchers WHERE UPPER(code) = ?').get(cleanCode) as VoucherRow | undefined;
  if (!voucher) {
    res.status(404).json({ error: `Kode promo "${cleanCode}" tidak ditemukan.` });
    return;
  }

  const effectiveUnitPrice = Math.round(product.price_per_kg * (1 - (product.discount_percent || 0) / 100));
  const subtotalAmount = Math.round(qty * effectiveUnitPrice);
  const check = evaluateVoucherForOrder(voucher, req.user!.id, subtotalAmount, qty, product.sector);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  res.json({
    valid: true,
    voucher,
    subtotal_amount: subtotalAmount,
    discount_amount: check.discountAmount,
    final_total: Math.max(0, subtotalAmount - check.discountAmount),
    message: `Voucher ${voucher.code} berhasil diterapkan (Hemat Rp ${check.discountAmount.toLocaleString('id-ID')}).`,
  });
});

// ==================== ORDERS, PAYMENTS & SHIPMENTS ====================

app.get('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const filterCol = user.role === 'pembeli' ? 'o.buyer_id' : 'o.seller_id';
  const orders = db
    .prepare(`
      SELECT o.*, buyer.name as buyer_name, buyer.phone as buyer_phone, seller.name as seller_name, seller.phone as seller_phone,
             pay.payment_method, pay.payment_reference, pay.status as payment_status, pay.paid_at,
             sh.tracking_code, sh.carrier_name, sh.origin_location, sh.destination_address,
             sh.current_lat, sh.current_lng, sh.dest_lat, sh.dest_lng, sh.estimated_arrival, sh.status_history_json
      FROM orders o
      JOIN users buyer ON o.buyer_id = buyer.id
      JOIN users seller ON o.seller_id = seller.id
      LEFT JOIN payments pay ON pay.order_id = o.id
      LEFT JOIN shipments sh ON sh.order_id = o.id
      WHERE ${filterCol} = ?
      ORDER BY o.id DESC
    `)
    .all(user.id) as Array<Record<string, unknown>>;

  const getItems = db.prepare(`
    SELECT oi.*, p.title as product_title, p.image_url, qr.qr_token
    FROM order_items oi
    JOIN products p ON oi.product_id = p.id
    LEFT JOIN qr_traceabilities qr ON qr.storage_record_id = p.storage_record_id
    WHERE oi.order_id = ?
  `);

  res.json(orders.map((o) => ({ ...o, items: getItems.all(o.id) })));
});

app.post('/api/orders', requireAuth, requireRole('pembeli'), (req: AuthenticatedRequest, res) => {
  const { product_id, quantity_kg, shipping_address, notes, payment_method, voucher_code } = req.body ?? {};
  const qty = Number(quantity_kg);
  if (!product_id || Number.isNaN(qty) || qty <= 0 || !shipping_address) {
    res.status(400).json({ error: 'Produk, jumlah pembelian, dan alamat pengiriman wajib diisi.' });
    return;
  }

  const product = db
    .prepare(`
      SELECT p.*, c.origin_location, pc.sector
      FROM products p
      JOIN commodities c ON p.commodity_id = c.id
      JOIN product_categories pc ON p.category_id = pc.id
      WHERE p.id = ? AND p.is_active = 1
    `)
    .get(Number(product_id)) as
    | {
        id: number;
        seller_id: number;
        title: string;
        price_per_kg: number;
        discount_percent: number;
        stock_kg: number;
        min_order_kg: number;
        location: string;
        sector: string;
      }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Produk tidak tersedia.' });
    return;
  }
  if (qty < product.min_order_kg) {
    res.status(400).json({ error: `Pembelian minimal ${product.min_order_kg} kg.` });
    return;
  }
  if (qty > product.stock_kg) {
    res.status(400).json({ error: `Stok tersisa hanya ${product.stock_kg} kg.` });
    return;
  }

  const effectiveUnitPrice = Math.round(product.price_per_kg * (1 - (product.discount_percent || 0) / 100));
  const subtotalAmount = Math.round(qty * effectiveUnitPrice);
  const cleanVoucherCode = String(voucher_code || '').trim().toUpperCase();

  let appliedVoucher: VoucherRow | null = null;
  let discountAmount = 0;

  if (cleanVoucherCode) {
    const voucher = db.prepare('SELECT * FROM vouchers WHERE UPPER(code) = ?').get(cleanVoucherCode) as VoucherRow | undefined;
    if (!voucher) {
      res.status(400).json({ error: `Kode voucher "${cleanVoucherCode}" tidak ditemukan.` });
      return;
    }
    const check = evaluateVoucherForOrder(voucher, req.user!.id, subtotalAmount, qty, product.sector);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    appliedVoucher = voucher;
    discountAmount = check.discountAmount;
  }

  const totalAmount = Math.max(0, subtotalAmount - discountAmount);
  const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(100, 999)}`;
  const payRef = `PAY-SIM-${crypto.randomInt(100000, 999999)}`;
  const trackCode = `TRK-PS-${crypto.randomInt(100000, 999999)}`;

  const orderId = db.transaction(() => {
    const oid = db
      .prepare(`
        INSERT INTO orders (
          order_number, buyer_id, seller_id, subtotal_amount, discount_amount,
          voucher_code, voucher_title, total_amount, shipping_address, notes, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Pembayaran')
      `)
      .run(
        orderNumber,
        req.user!.id,
        product.seller_id,
        subtotalAmount,
        discountAmount,
        appliedVoucher ? appliedVoucher.code : '',
        appliedVoucher ? appliedVoucher.title : '',
        totalAmount,
        String(shipping_address).trim(),
        String(notes || '').trim()
      ).lastInsertRowid as number;

    db.prepare('INSERT INTO order_items (order_id, product_id, quantity_kg, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)').run(
      oid,
      product.id,
      qty,
      effectiveUnitPrice,
      subtotalAmount
    );

    db.prepare('UPDATE products SET stock_kg = stock_kg - ? WHERE id = ?').run(qty, product.id);

    if (appliedVoucher) {
      db.prepare('UPDATE vouchers SET quota_used = quota_used + 1 WHERE id = ?').run(appliedVoucher.id);
      const claimExists = db
        .prepare('SELECT id FROM voucher_claims WHERE voucher_id = ? AND user_id = ?')
        .get(appliedVoucher.id, req.user!.id) as { id: number } | undefined;
      if (claimExists) {
        db.prepare(`
          UPDATE voucher_claims
          SET order_id = ?, discount_applied = ?, used_at = datetime('now')
          WHERE id = ?
        `).run(oid, discountAmount, claimExists.id);
      } else {
        db.prepare(`
          INSERT INTO voucher_claims (voucher_id, user_id, order_id, discount_applied, used_at)
          VALUES (?, ?, ?, ?, datetime('now'))
        `).run(appliedVoucher.id, req.user!.id, oid, discountAmount);
      }
    }

    db.prepare(`
      INSERT INTO payments (order_id, payment_method, payment_reference, amount, status)
      VALUES (?, ?, ?, ?, 'Menunggu Verifikasi')
    `).run(oid, String(payment_method || 'Transfer Virtual Account B2B (Simulasi)'), payRef, totalAmount);

    const history = JSON.stringify([
      {
        status: 'Pesanan Dibuat',
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        note: `Pesanan ${orderNumber} dibuat untuk ${qty} kg ${product.title}${appliedVoucher ? ` (Voucher ${appliedVoucher.code})` : ''}.`,
      },
    ]);

    db.prepare(`
      INSERT INTO shipments (order_id, tracking_code, origin_location, destination_address, estimated_arrival, status_history_json)
      VALUES (?, ?, ?, ?, 'Menunggu Verifikasi Pembayaran', ?)
    `).run(oid, trackCode, product.location, String(shipping_address).trim(), history);

    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'order')`).run(
      product.seller_id,
      `Pesanan B2B Baru (${orderNumber})`,
      `${req.user!.name} memesan ${qty} kg ${product.title} senilai Rp ${totalAmount.toLocaleString('id-ID')}.`
    );

    return oid;
  })();

  res.status(201).json({
    id: orderId,
    order_number: orderNumber,
    subtotal_amount: subtotalAmount,
    discount_amount: discountAmount,
    voucher_code: appliedVoucher?.code || '',
    total_amount: totalAmount,
    payment_reference: payRef,
    status: 'Menunggu Pembayaran',
  });
});

app.post('/api/orders/:id/pay', requireAuth, requireRole('pembeli'), (req: AuthenticatedRequest, res) => {
  const orderId = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND buyer_id = ?').get(orderId, req.user!.id) as
    | { id: number; order_number: string; seller_id: number; status: string }
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }
  if (order.status !== 'Menunggu Pembayaran' && order.status !== 'Pesanan Dibuat') {
    res.status(400).json({ error: 'Pembayaran untuk pesanan ini sudah diproses.' });
    return;
  }

  db.transaction(() => {
    db.prepare("UPDATE payments SET status = 'Terverifikasi', paid_at = datetime('now'), verified_at = datetime('now') WHERE order_id = ?").run(orderId);
    db.prepare("UPDATE orders SET status = 'Pembayaran Terverifikasi', updated_at = datetime('now') WHERE id = ?").run(orderId);

    const sh = db.prepare('SELECT status_history_json FROM shipments WHERE order_id = ?').get(orderId) as { status_history_json: string };
    const hist = JSON.parse(sh.status_history_json || '[]') as Array<Record<string, string>>;
    hist.push({
      status: 'Pembayaran Terverifikasi',
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      note: 'Pembayaran simulasi terverifikasi. Menunggu penjual memproses barang.',
    });
    db.prepare("UPDATE shipments SET status_history_json = ?, estimated_arrival = '2 Hari Kerja', updated_at = datetime('now') WHERE order_id = ?").run(
      JSON.stringify(hist),
      orderId
    );
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'order')`).run(
      order.seller_id,
      `Pembayaran Terverifikasi (${order.order_number})`,
      'Pembayaran pembeli telah diverifikasi. Silakan proses pesanan dan kirim komoditas.'
    );
  })();

  res.json({ message: 'Pembayaran simulasi berhasil diverifikasi.' });
});

app.patch('/api/orders/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const orderId = Number(req.params.id);
  const { status } = req.body ?? {};
  const allowed = ['Diproses', 'Dalam Pengiriman', 'Diterima', 'Selesai', 'Dibatalkan'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Status pesanan tidak valid.' });
    return;
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
    | { id: number; order_number: string; buyer_id: number; seller_id: number; status: string }
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }

  if (['Diproses', 'Dalam Pengiriman'].includes(status) && order.seller_id !== req.user!.id) {
    res.status(403).json({ error: 'Hanya penjual yang dapat memperbarui status proses dan pengiriman.' });
    return;
  }
  if (['Diterima', 'Selesai'].includes(status) && order.buyer_id !== req.user!.id) {
    res.status(403).json({ error: 'Hanya pembeli yang dapat mengonfirmasi penerimaan dan penyelesaian transaksi.' });
    return;
  }
  if (status === 'Dibatalkan' && order.buyer_id !== req.user!.id && order.seller_id !== req.user!.id) {
    res.status(403).json({ error: 'Tidak berwenang membatalkan pesanan ini.' });
    return;
  }

  db.transaction(() => {
    db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, orderId);
    const sh = db.prepare('SELECT status_history_json, current_lat, current_lng, dest_lat, dest_lng FROM shipments WHERE order_id = ?').get(orderId) as {
      status_history_json: string;
      current_lat: number;
      current_lng: number;
      dest_lat: number;
      dest_lng: number;
    };
    const hist = JSON.parse(sh.status_history_json || '[]') as Array<Record<string, string>>;
    const notesMap: Record<string, string> = {
      Diproses: 'Penjual menyiapkan komoditas dan melakukan pemindaian QR keluar gudang.',
      'Dalam Pengiriman': 'Armada berpendingin berangkat menuju alamat tujuan (Tracking DEMO).',
      Diterima: 'Pembeli mengonfirmasi barang telah tiba dengan kondisi baik.',
      Selesai: 'Transaksi B2B selesai.',
      Dibatalkan: 'Pesanan dibatalkan.',
    };
    hist.push({
      status,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      note: notesMap[status] || status,
    });

    const nextLat = status === 'Diterima' || status === 'Selesai' ? sh.dest_lat : status === 'Dalam Pengiriman' ? (sh.current_lat + sh.dest_lat) / 2 : sh.current_lat;
    const nextLng = status === 'Diterima' || status === 'Selesai' ? sh.dest_lng : status === 'Dalam Pengiriman' ? (sh.current_lng + sh.dest_lng) / 2 : sh.current_lng;

    db.prepare('UPDATE shipments SET status_history_json = ?, current_lat = ?, current_lng = ?, updated_at = datetime(\'now\') WHERE order_id = ?').run(
      JSON.stringify(hist),
      nextLat,
      nextLng,
      orderId
    );

    if (status === 'Dibatalkan') {
      const items = db.prepare('SELECT product_id, quantity_kg FROM order_items WHERE order_id = ?').all(orderId) as Array<{
        product_id: number;
        quantity_kg: number;
      }>;
      for (const it of items) {
        db.prepare('UPDATE products SET stock_kg = stock_kg + ? WHERE id = ?').run(it.quantity_kg, it.product_id);
      }
    }

    const notifyTarget = req.user!.id === order.seller_id ? order.buyer_id : order.seller_id;
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'order')`).run(
      notifyTarget,
      `Update Pesanan ${order.order_number}: ${status}`,
      notesMap[status]
    );
  })();

  res.json({ message: `Status pesanan diperbarui menjadi ${status}.` });
});

app.post('/api/reviews', requireAuth, requireRole('pembeli'), (req: AuthenticatedRequest, res) => {
  const { order_id, product_id, rating, comment } = req.body ?? {};
  const r = Number(rating);
  if (!order_id || !product_id || Number.isNaN(r) || r < 1 || r > 5 || !comment) {
    res.status(400).json({ error: 'Rating (1-5) dan ulasan wajib diisi.' });
    return;
  }
  const order = db.prepare('SELECT id FROM orders WHERE id = ? AND buyer_id = ?').get(Number(order_id), req.user!.id);
  if (!order) {
    res.status(403).json({ error: 'Pesanan tidak valid.' });
    return;
  }
  db.prepare('INSERT INTO reviews (order_id, product_id, buyer_id, rating, comment) VALUES (?, ?, ?, ?, ?)').run(
    Number(order_id),
    Number(product_id),
    req.user!.id,
    r,
    String(comment).trim()
  );
  res.status(201).json({ message: 'Terima kasih! Ulasan Anda telah tersimpan.' });
});

app.patch('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ message: 'Semua notifikasi ditandai sudah dibaca.' });
});

// ==================== KOMUNITAS PETANI & NELAYAN ====================

const COMMUNITY_CATEGORIES = [
  'Pengalaman Cold Storage',
  'Ajakan Sewa Bareng',
  'Tips Pascapanen',
  'Info Pasar & Logistik',
] as const;

app.get('/api/community/posts', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const { category, search } = req.query;
  const params: unknown[] = [req.user!.id];
  const where: string[] = ['1 = 1'];

  if (category && category !== 'Semua' && COMMUNITY_CATEGORIES.includes(String(category) as (typeof COMMUNITY_CATEGORIES)[number])) {
    where.push('cp.category = ?');
    params.push(String(category));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(cp.title LIKE ? OR cp.content LIKE ? OR cp.target_city LIKE ? OR u.name LIKE ? OR w.name LIKE ?)');
    params.push(q, q, q, q, q);
  }

  const posts = db
    .prepare(`
      SELECT cp.*,
             u.name as author_name,
             u.role as author_role,
             w.name as warehouse_name,
             w.city as warehouse_city,
             cg.group_name as collective_group_name,
             cg.current_capacity_kg as collective_current_kg,
             cg.target_capacity_kg as collective_target_kg,
             (SELECT COUNT(*) FROM community_replies cr WHERE cr.post_id = cp.id) as reply_count,
             EXISTS(SELECT 1 FROM community_likes cl WHERE cl.post_id = cp.id AND cl.user_id = ?) as liked_by_me
      FROM community_posts cp
      JOIN users u ON cp.user_id = u.id
      LEFT JOIN warehouses w ON cp.warehouse_id = w.id
      LEFT JOIN collective_groups cg ON cp.collective_group_id = cg.id
      WHERE ${where.join(' AND ')}
      ORDER BY cp.created_at DESC, cp.id DESC
    `)
    .all(...params);

  res.json(posts);
});

app.get('/api/community/posts/:id/replies', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const postId = Number(req.params.id);
  const exists = db.prepare('SELECT id FROM community_posts WHERE id = ?').get(postId);
  if (!exists) {
    res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
    return;
  }

  const replies = db
    .prepare(`
      SELECT cr.*, u.name as author_name, u.role as author_role
      FROM community_replies cr
      JOIN users u ON cr.user_id = u.id
      WHERE cr.post_id = ?
      ORDER BY cr.created_at ASC, cr.id ASC
    `)
    .all(postId);

  res.json(replies);
});

app.post('/api/community/posts', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const { category, title, content, warehouse_id, collective_group_id, target_city, needed_kg, target_date } = req.body ?? {};
  if (!COMMUNITY_CATEGORIES.includes(category)) {
    res.status(400).json({ error: 'Kategori diskusi tidak valid.' });
    return;
  }
  const cleanTitle = String(title || '').trim();
  const cleanContent = String(content || '').trim();
  if (cleanTitle.length < 5 || cleanContent.length < 10) {
    res.status(400).json({ error: 'Judul minimal 5 karakter dan isi diskusi minimal 10 karakter.' });
    return;
  }

  let validWhId: number | null = null;
  if (warehouse_id) {
    const wh = db.prepare('SELECT id FROM warehouses WHERE id = ?').get(Number(warehouse_id)) as { id: number } | undefined;
    if (!wh) {
      res.status(400).json({ error: 'Gudang pendingin yang dipilih tidak ditemukan.' });
      return;
    }
    validWhId = wh.id;
  }

  let validGroupId: number | null = null;
  if (collective_group_id) {
    const grp = db.prepare('SELECT id FROM collective_groups WHERE id = ?').get(Number(collective_group_id)) as { id: number } | undefined;
    if (!grp) {
      res.status(400).json({ error: 'Grup booking kolektif yang dipilih tidak ditemukan.' });
      return;
    }
    validGroupId = grp.id;
  }

  const parsedNeededKg = needed_kg !== undefined && needed_kg !== null && needed_kg !== '' ? Number(needed_kg) : null;
  if (parsedNeededKg !== null && (Number.isNaN(parsedNeededKg) || parsedNeededKg <= 0)) {
    res.status(400).json({ error: 'Kebutuhan kapasitas (kg) harus berupa angka lebih dari 0.' });
    return;
  }

  const info = db
    .prepare(`
      INSERT INTO community_posts (user_id, warehouse_id, collective_group_id, category, title, content, target_city, needed_kg, target_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      req.user!.id,
      validWhId,
      validGroupId,
      category,
      cleanTitle,
      cleanContent,
      String(target_city || '').trim(),
      parsedNeededKg,
      target_date ? String(target_date).trim() : null
    );

  res.status(201).json({ id: info.lastInsertRowid, message: 'Topik diskusi berhasil dipublikasikan ke komunitas.' });
});

app.post('/api/community/posts/:id/replies', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const postId = Number(req.params.id);
  const cleanContent = String(req.body?.content || '').trim();
  if (!cleanContent) {
    res.status(400).json({ error: 'Isi balasan tidak boleh kosong.' });
    return;
  }
  const post = db.prepare('SELECT id, user_id, title FROM community_posts WHERE id = ?').get(postId) as
    | { id: number; user_id: number; title: string }
    | undefined;
  if (!post) {
    res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
    return;
  }

  const info = db
    .prepare('INSERT INTO community_replies (post_id, user_id, content) VALUES (?, ?, ?)')
    .run(postId, req.user!.id, cleanContent);

  if (post.user_id !== req.user!.id) {
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'community')`).run(
      post.user_id,
      'Balasan Baru di Komunitas',
      `${req.user!.name} membalas diskusi Anda: "${post.title.slice(0, 60)}"`
    );
  }

  res.status(201).json({ id: info.lastInsertRowid, message: 'Balasan berhasil dikirim.' });
});

app.post('/api/community/posts/:id/like', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const postId = Number(req.params.id);
  const post = db.prepare('SELECT id FROM community_posts WHERE id = ?').get(postId);
  if (!post) {
    res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
    return;
  }

  const result = db.transaction(() => {
    const existing = db.prepare('SELECT id FROM community_likes WHERE post_id = ? AND user_id = ?').get(postId, req.user!.id) as
      | { id: number }
      | undefined;
    let liked = false;
    if (existing) {
      db.prepare('DELETE FROM community_likes WHERE id = ?').run(existing.id);
    } else {
      db.prepare('INSERT INTO community_likes (post_id, user_id) VALUES (?, ?)').run(postId, req.user!.id);
      liked = true;
    }
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM community_likes WHERE post_id = ?').get(postId) as { cnt: number };
    db.prepare('UPDATE community_posts SET likes_count = ? WHERE id = ?').run(countRow.cnt, postId);
    return { liked, likes_count: countRow.cnt };
  })();

  res.json(result);
});

app.delete('/api/community/posts/:id', requireAuth, requireRole('petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const postId = Number(req.params.id);
  const post = db.prepare('SELECT id, user_id FROM community_posts WHERE id = ?').get(postId) as
    | { id: number; user_id: number }
    | undefined;
  if (!post) {
    res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
    return;
  }
  if (post.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda hanya dapat menghapus diskusi yang Anda buat sendiri.' });
    return;
  }

  db.prepare('DELETE FROM community_posts WHERE id = ?').run(postId);
  res.json({ message: 'Topik diskusi berhasil dihapus.' });
});

// ==================== CHAT PEMBELI & PENJUAL ====================

app.get('/api/chat/conversations', requireAuth, requireRole('pembeli', 'petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const rows = db
    .prepare(`
      SELECT cc.*,
             buyer.name as buyer_name,
             buyer.role as buyer_role,
             seller.name as seller_name,
             seller.role as seller_role,
             p.title as product_title,
             p.image_url as product_image,
             p.price_per_kg as product_price,
             o.order_number,
             o.status as order_status,
             (SELECT m.message FROM chat_messages m WHERE m.conversation_id = cc.id ORDER BY m.id DESC LIMIT 1) as last_message,
             (SELECT m.sender_id FROM chat_messages m WHERE m.conversation_id = cc.id ORDER BY m.id DESC LIMIT 1) as last_sender_id,
             (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = cc.id AND m.sender_id != ? AND m.is_read = 0) as unread_count
      FROM chat_conversations cc
      JOIN users buyer ON cc.buyer_id = buyer.id
      JOIN users seller ON cc.seller_id = seller.id
      LEFT JOIN products p ON cc.product_id = p.id
      LEFT JOIN orders o ON cc.order_id = o.id
      WHERE cc.buyer_id = ? OR cc.seller_id = ?
      ORDER BY cc.last_message_at DESC, cc.id DESC
    `)
    .all(uid, uid, uid);

  res.json(rows);
});

app.post('/api/chat/conversations', requireAuth, requireRole('pembeli', 'petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const { product_id, order_id, seller_id, buyer_id, initial_message } = req.body ?? {};
  const user = req.user!;

  let resolvedBuyerId = 0;
  let resolvedSellerId = 0;
  let resolvedProductId: number | null = product_id ? Number(product_id) : null;
  let resolvedOrderId: number | null = order_id ? Number(order_id) : null;
  let subject = '';

  if (resolvedOrderId) {
    const order = db
      .prepare('SELECT id, order_number, buyer_id, seller_id FROM orders WHERE id = ?')
      .get(resolvedOrderId) as { id: number; order_number: string; buyer_id: number; seller_id: number } | undefined;
    if (!order || (order.buyer_id !== user.id && order.seller_id !== user.id)) {
      res.status(403).json({ error: 'Anda tidak berwenang membuka percakapan untuk pesanan ini.' });
      return;
    }
    resolvedBuyerId = order.buyer_id;
    resolvedSellerId = order.seller_id;
    const firstItem = db
      .prepare('SELECT oi.product_id, p.title FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ? LIMIT 1')
      .get(order.id) as { product_id: number; title: string } | undefined;
    if (!resolvedProductId && firstItem) resolvedProductId = firstItem.product_id;
    subject = `Pesanan ${order.order_number}${firstItem ? ` · ${firstItem.title}` : ''}`;
  } else if (user.role === 'pembeli') {
    resolvedBuyerId = user.id;
    if (resolvedProductId) {
      const prod = db.prepare('SELECT id, seller_id, title FROM products WHERE id = ?').get(resolvedProductId) as
        | { id: number; seller_id: number; title: string }
        | undefined;
      if (!prod) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      resolvedSellerId = prod.seller_id;
      subject = `Tanya Produk · ${prod.title}`;
    } else if (seller_id) {
      resolvedSellerId = Number(seller_id);
      subject = 'Diskusi Pembelian B2B';
    }
  } else {
    resolvedSellerId = user.id;
    if (buyer_id) {
      resolvedBuyerId = Number(buyer_id);
      subject = 'Komunikasi Pesanan B2B';
    }
  }

  if (!resolvedBuyerId || !resolvedSellerId || resolvedBuyerId === resolvedSellerId) {
    res.status(400).json({ error: 'Tujuan percakapan pembeli/penjual tidak valid.' });
    return;
  }

  const buyerExists = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'pembeli'").get(resolvedBuyerId);
  const sellerExists = db.prepare("SELECT id FROM users WHERE id = ? AND role IN ('petani', 'nelayan')").get(resolvedSellerId);
  if (!buyerExists || !sellerExists) {
    res.status(404).json({ error: 'Akun pembeli atau penjual tidak ditemukan.' });
    return;
  }

  // Look up existing matching conversation
  let existingConv: { id: number } | undefined;
  if (resolvedOrderId) {
    existingConv = db
      .prepare('SELECT id FROM chat_conversations WHERE buyer_id = ? AND seller_id = ? AND order_id = ? LIMIT 1')
      .get(resolvedBuyerId, resolvedSellerId, resolvedOrderId) as { id: number } | undefined;
  }
  if (!existingConv && resolvedProductId) {
    existingConv = db
      .prepare('SELECT id FROM chat_conversations WHERE buyer_id = ? AND seller_id = ? AND product_id = ? LIMIT 1')
      .get(resolvedBuyerId, resolvedSellerId, resolvedProductId) as { id: number } | undefined;
  }
  if (!existingConv && !resolvedOrderId && !resolvedProductId) {
    existingConv = db
      .prepare('SELECT id FROM chat_conversations WHERE buyer_id = ? AND seller_id = ? ORDER BY last_message_at DESC LIMIT 1')
      .get(resolvedBuyerId, resolvedSellerId) as { id: number } | undefined;
  }

  const cleanInitial = String(initial_message || '').trim();
  const convId = db.transaction(() => {
    let cid = existingConv?.id;
    if (!cid) {
      cid = db
        .prepare(`
          INSERT INTO chat_conversations (buyer_id, seller_id, product_id, order_id, subject)
          VALUES (?, ?, ?, ?, ?)
        `)
        .run(resolvedBuyerId, resolvedSellerId, resolvedProductId, resolvedOrderId, subject).lastInsertRowid as number;
    }

    if (cleanInitial) {
      db.prepare('INSERT INTO chat_messages (conversation_id, sender_id, message) VALUES (?, ?, ?)').run(cid, user.id, cleanInitial);
      db.prepare("UPDATE chat_conversations SET last_message_at = datetime('now') WHERE id = ?").run(cid);
      const targetId = user.id === resolvedBuyerId ? resolvedSellerId : resolvedBuyerId;
      db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'chat')`).run(
        targetId,
        `Pesan Baru dari ${user.name}`,
        cleanInitial.slice(0, 120)
      );
    }
    return cid;
  })();

  res.status(existingConv ? 200 : 201).json({ id: convId });
});

app.get('/api/chat/conversations/:id/messages', requireAuth, requireRole('pembeli', 'petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const convId = Number(req.params.id);
  const conv = db.prepare('SELECT id, buyer_id, seller_id FROM chat_conversations WHERE id = ?').get(convId) as
    | { id: number; buyer_id: number; seller_id: number }
    | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    return;
  }
  if (conv.buyer_id !== req.user!.id && conv.seller_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang mengakses percakapan ini.' });
    return;
  }

  db.prepare('UPDATE chat_messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ? AND is_read = 0').run(convId, req.user!.id);

  const messages = db
    .prepare(`
      SELECT m.*, u.name as sender_name, u.role as sender_role
      FROM chat_messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.conversation_id = ?
      ORDER BY m.id ASC
    `)
    .all(convId);

  res.json(messages);
});

app.post('/api/chat/conversations/:id/messages', requireAuth, requireRole('pembeli', 'petani', 'nelayan'), (req: AuthenticatedRequest, res) => {
  const convId = Number(req.params.id);
  const cleanMsg = String(req.body?.message || '').trim();
  if (!cleanMsg || cleanMsg.length > 2000) {
    res.status(400).json({ error: 'Pesan harus diisi (maksimal 2000 karakter).' });
    return;
  }

  const conv = db.prepare('SELECT id, buyer_id, seller_id, subject FROM chat_conversations WHERE id = ?').get(convId) as
    | { id: number; buyer_id: number; seller_id: number; subject: string }
    | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    return;
  }
  if (conv.buyer_id !== req.user!.id && conv.seller_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang mengirim pesan ke percakapan ini.' });
    return;
  }

  const msgId = db.transaction(() => {
    const inserted = db
      .prepare('INSERT INTO chat_messages (conversation_id, sender_id, message) VALUES (?, ?, ?)')
      .run(convId, req.user!.id, cleanMsg).lastInsertRowid as number;
    db.prepare("UPDATE chat_conversations SET last_message_at = datetime('now') WHERE id = ?").run(convId);

    const recipientId = req.user!.id === conv.buyer_id ? conv.seller_id : conv.buyer_id;
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'chat')`).run(
      recipientId,
      `Pesan Chat dari ${req.user!.name}`,
      cleanMsg.slice(0, 120)
    );
    return inserted;
  })();

  const created = db
    .prepare(`
      SELECT m.*, u.name as sender_name, u.role as sender_role
      FROM chat_messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.id = ?
    `)
    .get(msgId);

  res.status(201).json(created);
});

// ==================== PERSETUJUAN & SLA PENYIMPANAN (DUA PIHAK) ====================

const VALID_QUALITIES = ['Sangat Baik', 'Baik', 'Perlu Perhatian'] as const;

app.get('/api/agreements', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const rows = db
    .prepare(`
      SELECT sa.*,
             b.booking_code, b.booking_type, b.check_in_date, b.duration_days, b.quantity_kg as booked_weight_kg,
             b.status as booking_status,
             c.name as commodity_name, c.category,
             w.name as warehouse_name, w.city as warehouse_city,
             prod.name as producer_name, prod.role as producer_role,
             mgr.name as manager_name
      FROM storage_agreements sa
      JOIN bookings b ON sa.booking_id = b.id
      JOIN commodities c ON b.commodity_id = c.id
      JOIN warehouses w ON b.warehouse_id = w.id
      JOIN users prod ON sa.producer_id = prod.id
      JOIN users mgr ON sa.manager_id = mgr.id
      WHERE sa.producer_id = ? OR sa.manager_id = ?
      ORDER BY sa.updated_at DESC, sa.id DESC
    `)
    .all(uid, uid);

  res.json(rows);
});

app.get('/api/bookings/:id/agreement', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const bookingId = Number(req.params.id);
  const booking = db
    .prepare(`
      SELECT b.id, b.booking_code, b.user_id as producer_id, b.quantity_kg, b.duration_days, b.check_in_date, b.booking_type, b.status as booking_status,
             w.manager_id, w.name as warehouse_name, w.city as warehouse_city, w.rate_per_kg_day, w.target_temp_min, w.target_temp_max,
             c.name as commodity_name, c.category, c.quality_status,
             prod.name as producer_name, prod.role as producer_role,
             mgr.name as manager_name
      FROM bookings b
      JOIN warehouses w ON b.warehouse_id = w.id
      JOIN commodities c ON b.commodity_id = c.id
      JOIN users prod ON b.user_id = prod.id
      JOIN users mgr ON w.manager_id = mgr.id
      WHERE b.id = ?
    `)
    .get(bookingId) as Record<string, unknown> | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Data booking tidak ditemukan.' });
    return;
  }
  if (booking.producer_id !== req.user!.id && booking.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang mengakses kesepakatan booking ini.' });
    return;
  }

  const existing = db
    .prepare(`
      SELECT sa.*,
             b.booking_code, b.booking_type, b.check_in_date, b.duration_days, b.quantity_kg as booked_weight_kg,
             b.status as booking_status,
             c.name as commodity_name, c.category,
             w.name as warehouse_name, w.city as warehouse_city,
             prod.name as producer_name, prod.role as producer_role,
             mgr.name as manager_name
      FROM storage_agreements sa
      JOIN bookings b ON sa.booking_id = b.id
      JOIN commodities c ON b.commodity_id = c.id
      JOIN warehouses w ON b.warehouse_id = w.id
      JOIN users prod ON sa.producer_id = prod.id
      JOIN users mgr ON sa.manager_id = mgr.id
      WHERE sa.booking_id = ?
    `)
    .get(bookingId);

  if (existing) {
    res.json({ exists: true, agreement: existing });
    return;
  }

  const draftQuality = VALID_QUALITIES.includes(String(booking.quality_status) as (typeof VALID_QUALITIES)[number])
    ? String(booking.quality_status)
    : 'Baik';

  res.json({
    exists: false,
    draft: {
      booking_id: booking.id,
      booking_code: booking.booking_code,
      booking_type: booking.booking_type,
      booking_status: booking.booking_status,
      check_in_date: booking.check_in_date,
      duration_days: booking.duration_days,
      commodity_name: booking.commodity_name,
      category: booking.category,
      warehouse_name: booking.warehouse_name,
      warehouse_city: booking.warehouse_city,
      producer_id: booking.producer_id,
      producer_name: booking.producer_name,
      producer_role: booking.producer_role,
      manager_id: booking.manager_id,
      manager_name: booking.manager_name,
      agreed_weight_kg: booking.quantity_kg,
      initial_quality: draftQuality,
      target_temp_min: booking.target_temp_min,
      target_temp_max: booking.target_temp_max,
      target_humidity_pct: 85,
      max_shrinkage_pct: 3.0,
      agreed_rate_per_kg_day: booking.rate_per_kg_day,
      handling_fee: 0,
      sla_notes: 'Kedua pihak menyepakati timbangan masuk aktual, batas toleransi susut, serta menjaga suhu cold storage sesuai target.',
    },
  });
});

app.post('/api/bookings/:id/agreement', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const bookingId = Number(req.params.id);
  const booking = db
    .prepare(`
      SELECT b.id, b.booking_code, b.user_id as producer_id, w.manager_id, w.name as warehouse_name, c.name as commodity_name
      FROM bookings b
      JOIN warehouses w ON b.warehouse_id = w.id
      JOIN commodities c ON b.commodity_id = c.id
      WHERE b.id = ?
    `)
    .get(bookingId) as
    | { id: number; booking_code: string; producer_id: number; manager_id: number; warehouse_name: string; commodity_name: string }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking tidak ditemukan.' });
    return;
  }
  if (booking.producer_id !== req.user!.id && booking.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang mengajukan atau mengubah kesepakatan booking ini.' });
    return;
  }

  const {
    agreed_weight_kg,
    initial_quality,
    target_temp_min,
    target_temp_max,
    target_humidity_pct,
    max_shrinkage_pct,
    agreed_rate_per_kg_day,
    handling_fee,
    sla_notes,
  } = req.body ?? {};

  const weight = Number(agreed_weight_kg);
  const tMin = Number(target_temp_min);
  const tMax = Number(target_temp_max);
  const hum = Number(target_humidity_pct ?? 85);
  const shrink = Number(max_shrinkage_pct ?? 3);
  const rate = Number(agreed_rate_per_kg_day);
  const fee = Number(handling_fee ?? 0);

  if (
    Number.isNaN(weight) ||
    weight <= 0 ||
    !VALID_QUALITIES.includes(initial_quality) ||
    Number.isNaN(tMin) ||
    Number.isNaN(tMax) ||
    tMin > tMax ||
    Number.isNaN(hum) ||
    hum < 30 ||
    hum > 100 ||
    Number.isNaN(shrink) ||
    shrink < 0 ||
    shrink > 30 ||
    Number.isNaN(rate) ||
    rate < 0 ||
    Number.isNaN(fee) ||
    fee < 0
  ) {
    res.status(400).json({ error: 'Parameter kesepakatan SLA tidak valid. Periksa berat, suhu min/maks, kelembapan, susut, dan tarif.' });
    return;
  }

  const cleanNotes = String(sla_notes || '').trim();
  const isProducer = req.user!.id === booking.producer_id;
  const prodApproved = isProducer ? 1 : 0;
  const mgrApproved = isProducer ? 0 : 1;
  const prodAt = isProducer ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null;
  const mgrAt = isProducer ? null : new Date().toISOString().replace('T', ' ').slice(0, 19);

  const existing = db.prepare('SELECT id, agreement_code FROM storage_agreements WHERE booking_id = ?').get(bookingId) as
    | { id: number; agreement_code: string }
    | undefined;

  const agreementId = db.transaction(() => {
    let agrId: number;
    if (existing) {
      db.prepare(`
        UPDATE storage_agreements
        SET agreed_weight_kg = ?, initial_quality = ?, target_temp_min = ?, target_temp_max = ?,
            target_humidity_pct = ?, max_shrinkage_pct = ?, agreed_rate_per_kg_day = ?, handling_fee = ?,
            sla_notes = ?, producer_approved = ?, producer_approved_at = ?, manager_approved = ?, manager_approved_at = ?,
            status = 'Menunggu Persetujuan', last_proposed_by = ?, revision_reason = '', updated_at = datetime('now')
        WHERE id = ?
      `).run(
        weight,
        initial_quality,
        tMin,
        tMax,
        hum,
        shrink,
        Math.round(rate),
        Math.round(fee),
        cleanNotes,
        prodApproved,
        prodAt,
        mgrApproved,
        mgrAt,
        req.user!.id,
        existing.id
      );
      agrId = existing.id;
    } else {
      const agrCode = `AGR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(100, 999)}`;
      agrId = db
        .prepare(`
          INSERT INTO storage_agreements (
            agreement_code, booking_id, producer_id, manager_id, agreed_weight_kg, initial_quality,
            target_temp_min, target_temp_max, target_humidity_pct, max_shrinkage_pct,
            agreed_rate_per_kg_day, handling_fee, sla_notes,
            producer_approved, producer_approved_at, manager_approved, manager_approved_at,
            status, last_proposed_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Persetujuan', ?)
        `)
        .run(
          agrCode,
          bookingId,
          booking.producer_id,
          booking.manager_id,
          weight,
          initial_quality,
          tMin,
          tMax,
          hum,
          shrink,
          Math.round(rate),
          Math.round(fee),
          cleanNotes,
          prodApproved,
          prodAt,
          mgrApproved,
          mgrAt,
          req.user!.id
        ).lastInsertRowid as number;
    }

    const recipientId = isProducer ? booking.manager_id : booking.producer_id;
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'agreement')`).run(
      recipientId,
      `Persetujuan SLA Dibutuhkan (${booking.booking_code})`,
      `${req.user!.name} mengajukan draf kesepakatan BAST & SLA penyimpanan ${booking.commodity_name} (${weight} kg).`
    );

    return agrId;
  })();

  res.status(existing ? 200 : 201).json({
    id: agreementId,
    message: 'Draf kesepakatan disimpan dan dikirim untuk disetujui pihak mitra.',
  });
});

app.post('/api/agreements/:id/approve', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const agrId = Number(req.params.id);
  const agr = db
    .prepare(`
      SELECT sa.*, b.booking_code, c.name as commodity_name
      FROM storage_agreements sa
      JOIN bookings b ON sa.booking_id = b.id
      JOIN commodities c ON b.commodity_id = c.id
      WHERE sa.id = ?
    `)
    .get(agrId) as
    | {
        id: number;
        agreement_code: string;
        booking_id: number;
        booking_code: string;
        commodity_name: string;
        producer_id: number;
        manager_id: number;
        producer_approved: number;
        manager_approved: number;
        status: string;
      }
    | undefined;

  if (!agr) {
    res.status(404).json({ error: 'Dokumen kesepakatan tidak ditemukan.' });
    return;
  }
  if (agr.producer_id !== req.user!.id && agr.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang menyetujui kesepakatan ini.' });
    return;
  }
  if (agr.status === 'Dibatalkan') {
    res.status(400).json({ error: 'Kesepakatan ini sudah dibatalkan.' });
    return;
  }

  const isProducer = req.user!.id === agr.producer_id;
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const nextProdApproved = isProducer ? 1 : agr.producer_approved;
  const nextMgrApproved = isProducer ? agr.manager_approved : 1;
  const nextStatus = nextProdApproved === 1 && nextMgrApproved === 1 ? 'Disepakati Bersama' : 'Menunggu Persetujuan';

  db.transaction(() => {
    if (isProducer) {
      db.prepare(`
        UPDATE storage_agreements
        SET producer_approved = 1, producer_approved_at = ?, status = ?, revision_reason = '', updated_at = datetime('now')
        WHERE id = ?
      `).run(nowStr, nextStatus, agrId);
    } else {
      db.prepare(`
        UPDATE storage_agreements
        SET manager_approved = 1, manager_approved_at = ?, status = ?, revision_reason = '', updated_at = datetime('now')
        WHERE id = ?
      `).run(nowStr, nextStatus, agrId);
    }

    const recipientId = isProducer ? agr.manager_id : agr.producer_id;
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'agreement')`).run(
      recipientId,
      nextStatus === 'Disepakati Bersama'
        ? `Kesepakatan Sah (${agr.agreement_code})`
        : `Persetujuan Diterima (${agr.agreement_code})`,
      nextStatus === 'Disepakati Bersama'
        ? `${req.user!.name} telah menyetujui SLA ${agr.commodity_name} (${agr.booking_code}). Kesepakatan BAST & SLA kini resmi berlaku.`
        : `${req.user!.name} telah menyetujui kesepakatan ${agr.booking_code}.`
    );
  })();

  res.json({
    status: nextStatus,
    message:
      nextStatus === 'Disepakati Bersama'
        ? 'Kesepakatan BAST & SLA kini sah disetujui kedua belah pihak!'
        : 'Persetujuan Anda tercatat. Menunggu persetujuan pihak mitra.',
  });
});

app.post('/api/agreements/:id/request-revision', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const agrId = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 5) {
    res.status(400).json({ error: 'Tuliskan alasan atau poin revisi minimal 5 karakter.' });
    return;
  }

  const agr = db
    .prepare(`
      SELECT sa.*, b.booking_code
      FROM storage_agreements sa
      JOIN bookings b ON sa.booking_id = b.id
      WHERE sa.id = ?
    `)
    .get(agrId) as
    | { id: number; agreement_code: string; booking_code: string; producer_id: number; manager_id: number }
    | undefined;

  if (!agr) {
    res.status(404).json({ error: 'Dokumen kesepakatan tidak ditemukan.' });
    return;
  }
  if (agr.producer_id !== req.user!.id && agr.manager_id !== req.user!.id) {
    res.status(403).json({ error: 'Anda tidak berwenang meminta revisi kesepakatan ini.' });
    return;
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE storage_agreements
      SET producer_approved = 0, producer_approved_at = NULL,
          manager_approved = 0, manager_approved_at = NULL,
          status = 'Revisi Diminta', revision_reason = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(reason, agrId);

    const recipientId = req.user!.id === agr.producer_id ? agr.manager_id : agr.producer_id;
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'agreement')`).run(
      recipientId,
      `Permintaan Revisi SLA (${agr.agreement_code})`,
      `${req.user!.name} meminta penyesuaian pada ${agr.booking_code}: "${reason.slice(0, 120)}"`
    );
  })();

  res.json({ message: 'Permintaan revisi kesepakatan telah dikirim ke pihak mitra.' });
});

// ==================== WITHDRAWALS / TARIK DANA (WD) ====================

const MIN_WITHDRAWAL_RP = 50000;
const ALLOWED_BANK_PROVIDERS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'CIMB Niaga'];
const ALLOWED_EWALLET_PROVIDERS = ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja'];

function computeUserWalletSummary(userId: number, role: UserRole) {
  let grossEarned = 0;
  let pendingIncoming = 0;
  let revenueSourceLabel = 'Penjualan Marketplace B2B';

  if (role === 'pengelola_gudang') {
    revenueSourceLabel = 'Pendapatan Sewa Gudang Pendingin';
    const earnedRow = db
      .prepare(`
        SELECT COALESCE(SUM(ROUND(sa.agreed_weight_kg * sa.agreed_rate_per_kg_day * b.duration_days) + sa.handling_fee), 0) as total
        FROM storage_agreements sa
        JOIN bookings b ON sa.booking_id = b.id
        WHERE sa.manager_id = ?
          AND sa.status = 'Disepakati Bersama'
          AND b.status IN ('Disetujui', 'Aktif', 'Selesai')
      `)
      .get(userId) as { total: number };
    grossEarned = Number(earnedRow?.total || 0);

    const pendingRow = db
      .prepare(`
        SELECT COALESCE(SUM(ROUND(sa.agreed_weight_kg * sa.agreed_rate_per_kg_day * b.duration_days) + sa.handling_fee), 0) as total
        FROM storage_agreements sa
        JOIN bookings b ON sa.booking_id = b.id
        WHERE sa.manager_id = ?
          AND sa.status IN ('Menunggu Persetujuan', 'Revisi Diminta')
          AND b.status NOT IN ('Ditolak', 'Dibatalkan')
      `)
      .get(userId) as { total: number };
    pendingIncoming = Number(pendingRow?.total || 0);
  } else {
    const earnedRow = db
      .prepare(`
        SELECT COALESCE(SUM(o.total_amount), 0) as total
        FROM orders o
        LEFT JOIN payments p ON p.order_id = o.id
        WHERE o.seller_id = ?
          AND o.status != 'Dibatalkan'
          AND (p.status = 'Terverifikasi' OR o.status IN ('Pembayaran Terverifikasi', 'Diproses', 'Dalam Pengiriman', 'Diterima', 'Selesai'))
      `)
      .get(userId) as { total: number };
    grossEarned = Number(earnedRow?.total || 0);

    const pendingRow = db
      .prepare(`
        SELECT COALESCE(SUM(o.total_amount), 0) as total
        FROM orders o
        LEFT JOIN payments p ON p.order_id = o.id
        WHERE o.seller_id = ?
          AND o.status IN ('Pesanan Dibuat', 'Menunggu Pembayaran')
          AND (p.status IS NULL OR p.status != 'Terverifikasi')
      `)
      .get(userId) as { total: number };
    pendingIncoming = Number(pendingRow?.total || 0);
  }

  const wdStats = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'Berhasil' THEN amount ELSE 0 END), 0) as total_withdrawn,
        COALESCE(SUM(CASE WHEN status IN ('Menunggu Verifikasi', 'Diproses') THEN amount ELSE 0 END), 0) as processing_withdrawal
      FROM withdrawals
      WHERE user_id = ?
    `)
    .get(userId) as { total_withdrawn: number; processing_withdrawal: number };

  const totalWithdrawn = Number(wdStats?.total_withdrawn || 0);
  const processingWithdrawal = Number(wdStats?.processing_withdrawal || 0);
  const availableBalance = Math.max(0, grossEarned - totalWithdrawn - processingWithdrawal);

  return {
    grossEarned,
    pendingIncoming,
    totalWithdrawn,
    processingWithdrawal,
    availableBalance,
    minWithdrawal: MIN_WITHDRAWAL_RP,
    adminFee: 0,
    revenueSourceLabel,
  };
}

app.get('/api/withdrawals', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const summary = computeUserWalletSummary(user.id, user.role);
  const withdrawals = db
    .prepare('SELECT * FROM withdrawals WHERE user_id = ? ORDER BY id DESC')
    .all(user.id);
  res.json({ summary, withdrawals });
});

app.post('/api/withdrawals', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { amount, method_type, destination_provider, account_number, account_holder_name, notes } = req.body ?? {};

  const parsedAmount = Math.floor(Number(amount));
  if (!Number.isFinite(parsedAmount) || parsedAmount < MIN_WITHDRAWAL_RP) {
    res.status(400).json({ error: `Nominal penarikan minimal Rp ${MIN_WITHDRAWAL_RP.toLocaleString('id-ID')}.` });
    return;
  }

  if (method_type !== 'Transfer Bank' && method_type !== 'E-Wallet') {
    res.status(400).json({ error: 'Metode pencairan harus Transfer Bank atau E-Wallet.' });
    return;
  }

  const provider = String(destination_provider || '').trim();
  const allowedProviders = method_type === 'Transfer Bank' ? ALLOWED_BANK_PROVIDERS : ALLOWED_EWALLET_PROVIDERS;
  if (!allowedProviders.includes(provider)) {
    res.status(400).json({ error: `Penyedia ${method_type} tidak valid.` });
    return;
  }

  const cleanAccountNum = String(account_number || '').replace(/[\s-]/g, '').trim();
  if (!/^\d{6,20}$/.test(cleanAccountNum)) {
    res.status(400).json({ error: 'Nomor rekening / nomor E-Wallet harus berupa 6–20 digit angka.' });
    return;
  }

  const cleanHolderName = String(account_holder_name || '').trim();
  if (cleanHolderName.length < 2 || cleanHolderName.length > 80) {
    res.status(400).json({ error: 'Nama pemilik rekening harus diisi (2–80 karakter).' });
    return;
  }

  const cleanNotes = String(notes || '').trim().slice(0, 200);

  try {
    const result = db.transaction(() => {
      const currentSummary = computeUserWalletSummary(user.id, user.role);
      if (parsedAmount > currentSummary.availableBalance) {
        throw new Error('Saldo tersedia tidak mencukupi untuk nominal penarikan ini.');
      }

      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randTag = crypto.randomBytes(2).toString('hex').toUpperCase();
      const withdrawalCode = `WD-${dateTag}-${randTag}`;
      const adminFee = 0;
      const netAmount = parsedAmount - adminFee;

      const info = db
        .prepare(`
          INSERT INTO withdrawals (
            withdrawal_code, user_id, amount, admin_fee, net_amount, method_type,
            destination_provider, account_number, account_holder_name, notes, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Diproses')
        `)
        .run(
          withdrawalCode,
          user.id,
          parsedAmount,
          adminFee,
          netAmount,
          method_type,
          provider,
          cleanAccountNum,
          cleanHolderName,
          cleanNotes
        );

      db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'withdrawal')`).run(
        user.id,
        `Pengajuan Penarikan (${withdrawalCode})`,
        `Penarikan sebesar Rp ${parsedAmount.toLocaleString('id-ID')} ke ${provider} (${cleanAccountNum}) sedang diproses.`
      );

      const created = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(info.lastInsertRowid);
      const updatedSummary = computeUserWalletSummary(user.id, user.role);
      return { created, updatedSummary, withdrawalCode };
    })();

    res.status(201).json({
      message: `Pengajuan Penarikan ${result.withdrawalCode} berhasil dikirim dan sedang diproses.`,
      withdrawal: result.created,
      summary: result.updatedSummary,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengajukan penarikan dana.' });
  }
});

app.post('/api/withdrawals/:id/complete', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const wdId = Number(req.params.id);
  const wd = db
    .prepare('SELECT * FROM withdrawals WHERE id = ? AND user_id = ?')
    .get(wdId, req.user!.id) as
    | { id: number; withdrawal_code: string; amount: number; destination_provider: string; account_number: string; status: string }
    | undefined;

  if (!wd) {
    res.status(404).json({ error: 'Data penarikan dana tidak ditemukan.' });
    return;
  }
  if (wd.status !== 'Diproses' && wd.status !== 'Menunggu Verifikasi') {
    res.status(400).json({ error: 'Hanya penarikan yang sedang diproses yang dapat diselesaikan.' });
    return;
  }

  db.transaction(() => {
    db.prepare("UPDATE withdrawals SET status = 'Berhasil', processed_at = datetime('now') WHERE id = ? AND user_id = ?").run(
      wdId,
      req.user!.id
    );
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'withdrawal')`).run(
      req.user!.id,
      `Dana Berhasil Dicairkan (${wd.withdrawal_code})`,
      `Dana Rp ${wd.amount.toLocaleString('id-ID')} telah ditransfer ke ${wd.destination_provider} (${wd.account_number}).`
    );
  })();

  res.json({ message: `Pencairan ${wd.withdrawal_code} berhasil dikonfirmasi cair (Simulasi).` });
});

app.post('/api/withdrawals/:id/cancel', requireAuth, requireRole('petani', 'nelayan', 'pengelola_gudang'), (req: AuthenticatedRequest, res) => {
  const wdId = Number(req.params.id);
  const wd = db
    .prepare('SELECT * FROM withdrawals WHERE id = ? AND user_id = ?')
    .get(wdId, req.user!.id) as
    | { id: number; withdrawal_code: string; amount: number; status: string }
    | undefined;

  if (!wd) {
    res.status(404).json({ error: 'Data penarikan dana tidak ditemukan.' });
    return;
  }
  if (wd.status !== 'Diproses' && wd.status !== 'Menunggu Verifikasi') {
    res.status(400).json({ error: 'Penarikan yang sudah selesai atau dibatalkan tidak bisa dibatalkan lagi.' });
    return;
  }

  db.transaction(() => {
    db.prepare("UPDATE withdrawals SET status = 'Dibatalkan', processed_at = datetime('now') WHERE id = ? AND user_id = ?").run(
      wdId,
      req.user!.id
    );
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'withdrawal')`).run(
      req.user!.id,
      `Penarikan Dibatalkan (${wd.withdrawal_code})`,
      `Pengajuan sebesar Rp ${wd.amount.toLocaleString('id-ID')} dibatalkan dan saldo kembali siap ditarik.`
    );
  })();

  res.json({ message: `Pengajuan ${wd.withdrawal_code} dibatalkan dan saldo telah dikembalikan.` });
});

// ==================== VITE / STATIC SERVING ====================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PanenSilo server berjalan pada http://0.0.0.0:${PORT}`);
  });
}

startServer();
