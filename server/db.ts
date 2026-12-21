import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { hashPassword } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'panensilo.sqlite');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase(): void {
  // 28 relational tables matching PanenSilo master specification
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('petani', 'nelayan', 'pengelola_gudang', 'pembeli')),
      profile_completed INTEGER NOT NULL DEFAULT 0,
      reset_token TEXT,
      reset_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farmer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      farm_name TEXT NOT NULL DEFAULT '',
      farm_location TEXT NOT NULL DEFAULT '',
      land_area_ha REAL NOT NULL DEFAULT 0,
      main_crops TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fisherman_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      vessel_name TEXT NOT NULL DEFAULT '',
      fishing_port TEXT NOT NULL DEFAULT '',
      fishing_zone TEXT NOT NULL DEFAULT '',
      catch_specialty TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warehouse_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      company_name TEXT NOT NULL DEFAULT '',
      operational_license TEXT NOT NULL DEFAULT '',
      office_address TEXT NOT NULL DEFAULT '',
      pic_name TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS buyer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT NOT NULL DEFAULT '',
      business_type TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS commodities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Pertanian', 'Perikanan')),
      commodity_type TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'kg',
      harvest_date TEXT NOT NULL,
      origin_location TEXT NOT NULL,
      catch_zone TEXT DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      quality_status TEXT NOT NULL DEFAULT 'Belum Diperiksa' CHECK(quality_status IN ('Belum Diperiksa', 'Sangat Baik', 'Baik', 'Perlu Perhatian')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS commodity_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      manager_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sector TEXT NOT NULL CHECK(sector IN ('Pertanian', 'Perikanan', 'Hibrida')),
      photo_url TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      rating REAL NOT NULL DEFAULT 4.8,
      accepted_commodities TEXT NOT NULL,
      rate_per_kg_day INTEGER NOT NULL,
      facilities TEXT NOT NULL,
      operational_status TEXT NOT NULL DEFAULT 'Operasional' CHECK(operational_status IN ('Operasional', 'Pemeliharaan', 'Penuh')),
      target_temp_min REAL NOT NULL DEFAULT 4.0,
      target_temp_max REAL NOT NULL DEFAULT 8.0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warehouse_capacities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warehouse_id INTEGER NOT NULL UNIQUE REFERENCES warehouses(id) ON DELETE CASCADE,
      total_capacity_kg REAL NOT NULL,
      used_capacity_kg REAL NOT NULL DEFAULT 0,
      available_capacity_kg REAL NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quality_inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      inspector_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
      quality_level TEXT NOT NULL CHECK(quality_level IN ('Sangat Baik', 'Baik', 'Perlu Perhatian')),
      inspection_result TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      checked_weight_kg REAL NOT NULL,
      inspected_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS collective_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      group_name TEXT NOT NULL,
      target_capacity_kg REAL NOT NULL,
      current_capacity_kg REAL NOT NULL DEFAULT 0,
      check_in_date TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Terbuka' CHECK(status IN ('Terbuka', 'Penuh', 'Diajukan', 'Disetujui', 'Ditolak', 'Selesai')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      collective_group_id INTEGER REFERENCES collective_groups(id) ON DELETE SET NULL,
      booking_type TEXT NOT NULL CHECK(booking_type IN ('Individu', 'Kolektif')),
      check_in_date TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      quantity_kg REAL NOT NULL,
      estimated_cost INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Menunggu' CHECK(status IN ('Menunggu', 'Disetujui', 'Ditolak', 'Aktif', 'Selesai', 'Dibatalkan')),
      manager_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS collective_group_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES collective_groups(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      allocated_kg REAL NOT NULL,
      estimated_share_cost INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS storage_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      entry_date TEXT NOT NULL,
      exit_date TEXT,
      stored_weight_kg REAL NOT NULL,
      zone_label TEXT NOT NULL DEFAULT 'Zona A1',
      status TEXT NOT NULL DEFAULT 'Disimpan' CHECK(status IN ('Disimpan', 'Siap Keluar', 'Keluar')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS iot_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      device_code TEXT NOT NULL UNIQUE,
      device_name TEXT NOT NULL,
      mqtt_topic TEXT NOT NULL,
      commodity_profile TEXT NOT NULL DEFAULT 'Hortikultura Tropis',
      target_temp_min REAL NOT NULL DEFAULT 5.0,
      target_temp_max REAL NOT NULL DEFAULT 8.0,
      hysteresis_delta REAL NOT NULL DEFAULT 1.5,
      target_humidity_min REAL NOT NULL DEFAULT 80.0,
      target_humidity_max REAL NOT NULL DEFAULT 92.0,
      cooling_active INTEGER NOT NULL DEFAULT 1,
      contactor_locked INTEGER NOT NULL DEFAULT 0,
      last_contactor_switch TEXT NOT NULL DEFAULT (datetime('now')),
      exhaust_fan_active INTEGER NOT NULL DEFAULT 0,
      buzzer_active INTEGER NOT NULL DEFAULT 0,
      door_open INTEGER NOT NULL DEFAULT 0,
      door_opened_at TEXT,
      simulation_mode INTEGER NOT NULL DEFAULT 1,
      connection_status TEXT NOT NULL DEFAULT 'Normal' CHECK(connection_status IN ('Normal', 'Warning', 'Critical', 'Offline')),
      last_heartbeat TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS iot_sensor_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL REFERENCES iot_devices(id) ON DELETE CASCADE,
      ambient_temp_c REAL NOT NULL,
      product_temp_c REAL NOT NULL,
      humidity_pct REAL NOT NULL,
      door_open INTEGER NOT NULL DEFAULT 0,
      power_watts REAL NOT NULL,
      voltage_v REAL NOT NULL DEFAULT 220.4,
      cooling_active INTEGER NOT NULL DEFAULT 1,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS iot_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL REFERENCES iot_devices(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      severity TEXT NOT NULL CHECK(severity IN ('Warning', 'Critical', 'Offline')),
      alert_type TEXT NOT NULL,
      message TEXT NOT NULL,
      corrective_action TEXT NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qr_traceabilities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      qr_token TEXT NOT NULL UNIQUE,
      storage_record_id INTEGER NOT NULL REFERENCES storage_records(id) ON DELETE CASCADE,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      public_enabled INTEGER NOT NULL DEFAULT 1,
      scan_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS market_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commodity_type TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Pertanian', 'Perikanan')),
      region TEXT NOT NULL,
      price_per_kg INTEGER NOT NULL,
      recorded_date TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      recommended_action TEXT NOT NULL,
      optimal_sell_window TEXT NOT NULL,
      price_trend TEXT NOT NULL,
      urgency_level TEXT NOT NULL CHECK(urgency_level IN ('Prioritas Tinggi', 'Prioritas Sedang', 'Prioritas Rendah')),
      rationale TEXT NOT NULL,
      action_advice TEXT NOT NULL,
      is_demo_market INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      sector TEXT NOT NULL CHECK(sector IN ('Pertanian', 'Perikanan'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      commodity_id INTEGER NOT NULL REFERENCES commodities(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES product_categories(id),
      storage_record_id INTEGER REFERENCES storage_records(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      price_per_kg INTEGER NOT NULL,
      stock_kg REAL NOT NULL,
      min_order_kg REAL NOT NULL DEFAULT 25,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      total_amount INTEGER NOT NULL,
      shipping_address TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pesanan Dibuat' CHECK(status IN (
        'Pesanan Dibuat', 'Menunggu Pembayaran', 'Pembayaran Terverifikasi',
        'Diproses', 'Dalam Pengiriman', 'Diterima', 'Selesai', 'Dibatalkan'
      )),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity_kg REAL NOT NULL,
      unit_price INTEGER NOT NULL,
      subtotal INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      payment_method TEXT NOT NULL DEFAULT 'Transfer Bank B2B (Simulasi)',
      payment_reference TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi' CHECK(status IN ('Menunggu Verifikasi', 'Terverifikasi', 'Gagal')),
      paid_at TEXT,
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      carrier_name TEXT NOT NULL DEFAULT 'PanenLogistik Cold Fleet (DEMO)',
      tracking_code TEXT NOT NULL,
      origin_location TEXT NOT NULL,
      destination_address TEXT NOT NULL,
      current_lat REAL NOT NULL DEFAULT -6.9175,
      current_lng REAL NOT NULL DEFAULT 107.6191,
      dest_lat REAL NOT NULL DEFAULT -6.2088,
      dest_lng REAL NOT NULL DEFAULT 106.8456,
      estimated_arrival TEXT NOT NULL,
      status_history_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
      collective_group_id INTEGER REFERENCES collective_groups(id) ON DELETE SET NULL,
      category TEXT NOT NULL CHECK(category IN ('Pengalaman Cold Storage', 'Ajakan Sewa Bareng', 'Tips Pascapanen', 'Info Pasar & Logistik')),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      target_city TEXT NOT NULL DEFAULT '',
      needed_kg REAL,
      target_date TEXT,
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS chat_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      subject TEXT NOT NULL DEFAULT '',
      last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS storage_agreements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agreement_code TEXT NOT NULL UNIQUE,
      booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
      producer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      manager_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      agreed_weight_kg REAL NOT NULL,
      initial_quality TEXT NOT NULL DEFAULT 'Baik' CHECK(initial_quality IN ('Sangat Baik', 'Baik', 'Perlu Perhatian')),
      target_temp_min REAL NOT NULL,
      target_temp_max REAL NOT NULL,
      target_humidity_pct REAL NOT NULL DEFAULT 85.0,
      max_shrinkage_pct REAL NOT NULL DEFAULT 3.0,
      agreed_rate_per_kg_day INTEGER NOT NULL,
      handling_fee INTEGER NOT NULL DEFAULT 0,
      sla_notes TEXT NOT NULL DEFAULT '',
      producer_approved INTEGER NOT NULL DEFAULT 0,
      producer_approved_at TEXT,
      manager_approved INTEGER NOT NULL DEFAULT 0,
      manager_approved_at TEXT,
      status TEXT NOT NULL DEFAULT 'Menunggu Persetujuan' CHECK(status IN ('Menunggu Persetujuan', 'Disepakati Bersama', 'Revisi Diminta', 'Dibatalkan')),
      last_proposed_by INTEGER REFERENCES users(id),
      revision_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      voucher_type TEXT NOT NULL CHECK(voucher_type IN ('percentage', 'fixed', 'shipping')),
      discount_value INTEGER NOT NULL,
      max_discount_amount INTEGER,
      min_order_amount INTEGER NOT NULL DEFAULT 0,
      min_order_kg REAL NOT NULL DEFAULT 0,
      sector_scope TEXT NOT NULL DEFAULT 'Semua' CHECK(sector_scope IN ('Semua', 'Pertanian', 'Perikanan')),
      quota_total INTEGER NOT NULL DEFAULT 100,
      quota_used INTEGER NOT NULL DEFAULT 0,
      valid_until TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS voucher_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      discount_applied INTEGER NOT NULL DEFAULT 0,
      claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
      used_at TEXT,
      UNIQUE(voucher_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      withdrawal_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK(amount > 0),
      admin_fee INTEGER NOT NULL DEFAULT 0,
      net_amount INTEGER NOT NULL,
      method_type TEXT NOT NULL CHECK(method_type IN ('Transfer Bank', 'E-Wallet')),
      destination_provider TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_holder_name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Diproses' CHECK(status IN ('Menunggu Verifikasi', 'Diproses', 'Berhasil', 'Dibatalkan')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      processed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_commodities_user ON commodities(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_warehouse ON bookings(warehouse_id);
    CREATE INDEX IF NOT EXISTS idx_iot_readings_device ON iot_sensor_readings(device_id, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_qr_token ON qr_traceabilities(qr_token);
    CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);
    CREATE INDEX IF NOT EXISTS idx_community_posts_created ON community_posts(created_at);
    CREATE INDEX IF NOT EXISTS idx_community_replies_post ON community_replies(post_id);
    CREATE INDEX IF NOT EXISTS idx_chat_conv_buyer ON chat_conversations(buyer_id, last_message_at);
    CREATE INDEX IF NOT EXISTS idx_chat_conv_seller ON chat_conversations(seller_id, last_message_at);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_conv ON chat_messages(conversation_id, id);
    CREATE INDEX IF NOT EXISTS idx_agreements_booking ON storage_agreements(booking_id);
    CREATE INDEX IF NOT EXISTS idx_vouchers_code ON vouchers(code);
    CREATE INDEX IF NOT EXISTS idx_voucher_claims_user ON voucher_claims(user_id);
    CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id, id);
  `);

  ensureDiscountColumns();
  seedInitialData();
  seedCommunityAndChatData();
  seedStorageAgreementsIfEmpty();
  seedVouchersAndDiscounts();
  seedWithdrawalsAndSellerRevenue();
}

function ensureDiscountColumns(): void {
  const productCols = db.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
  if (!productCols.some((c) => c.name === 'discount_percent')) {
    db.exec('ALTER TABLE products ADD COLUMN discount_percent INTEGER NOT NULL DEFAULT 0');
  }

  const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  if (!orderCols.some((c) => c.name === 'subtotal_amount')) {
    db.exec('ALTER TABLE orders ADD COLUMN subtotal_amount INTEGER NOT NULL DEFAULT 0');
    db.exec('UPDATE orders SET subtotal_amount = total_amount WHERE subtotal_amount = 0');
  }
  if (!orderCols.some((c) => c.name === 'discount_amount')) {
    db.exec('ALTER TABLE orders ADD COLUMN discount_amount INTEGER NOT NULL DEFAULT 0');
  }
  if (!orderCols.some((c) => c.name === 'voucher_code')) {
    db.exec("ALTER TABLE orders ADD COLUMN voucher_code TEXT NOT NULL DEFAULT ''");
  }
  if (!orderCols.some((c) => c.name === 'voucher_title')) {
    db.exec("ALTER TABLE orders ADD COLUMN voucher_title TEXT NOT NULL DEFAULT ''");
  }
}

function seedInitialData(): void {
  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role, profile_completed)
    VALUES (?, ?, ?, ?, ?, 1)
  `);

  const demoPass = hashPassword('panensilo123');

  const petaniId = insertUser.run('Budi Santoso', 'petani@panensilo.id', '081234567801', demoPass, 'petani').lastInsertRowid as number;
  const petani2Id = insertUser.run('Siti Aminah', 'siti.tani@panensilo.id', '081234567809', demoPass, 'petani').lastInsertRowid as number;
  const nelayanId = insertUser.run('Hendra Wijaya', 'nelayan@panensilo.id', '081234567802', demoPass, 'nelayan').lastInsertRowid as number;
  const gudangId = insertUser.run('Ratna Kusuma', 'gudang@panensilo.id', '081234567803', demoPass, 'pengelola_gudang').lastInsertRowid as number;
  const pembeliId = insertUser.run('PT Segar Nusantara', 'pembeli@panensilo.id', '081234567804', demoPass, 'pembeli').lastInsertRowid as number;

  // Profiles
  db.prepare(`INSERT INTO farmer_profiles (user_id, farm_name, farm_location, land_area_ha, main_crops, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(petaniId, 'Kelompok Tani Subur Lembang', 'Lembang, Kabupaten Bandung Barat, Jawa Barat', 3.5, 'Cabai Merah Keriting, Tomat Beef, Bawang Merah', -6.8115, 107.6177);
  db.prepare(`INSERT INTO farmer_profiles (user_id, farm_name, farm_location, land_area_ha, main_crops, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(petani2Id, 'Kebun Agro Pangalengan', 'Pangalengan, Kabupaten Bandung, Jawa Barat', 2.2, 'Kubis, Kentang, Bawang Daun', -7.1778, 107.5681);

  db.prepare(`INSERT INTO fisherman_profiles (user_id, vessel_name, fishing_port, fishing_zone, catch_specialty, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(nelayanId, 'KM Bahari Jaya 04', 'Pelabuhan Perikanan Samudera Cilacap', 'WPP-573 Samudra Hindia Selatan Jawa', 'Ikan Tuna Sirip Kuning, Udang Windu, Ikan Bandeng', -7.7325, 109.0205);

  db.prepare(`INSERT INTO warehouse_profiles (user_id, company_name, operational_license, office_address, pic_name) VALUES (?, ?, ?, ?, ?)`)
    .run(gudangId, 'PT Rantai Dingin Agrimaritim', 'SIUP-COLD-2026-0881', 'Jl. Soekarno-Hatta No. 412, Bandung & Pelabuhan Muara Baru', 'Ratna Kusuma');

  db.prepare(`INSERT INTO buyer_profiles (user_id, business_name, business_type, delivery_address, city) VALUES (?, ?, ?, ?, ?)`)
    .run(pembeliId, 'PT Segar Nusantara Distribusi', 'Distributor & Jaringan Ritel Modern', 'Kawasan Industri Pulogadung Kav. 18, Jakarta Timur', 'Jakarta Timur');

  // Product Categories
  const categories = [
    ['Cabai', 'Pertanian'],
    ['Tomat', 'Pertanian'],
    ['Bawang', 'Pertanian'],
    ['Sayuran', 'Pertanian'],
    ['Buah-buahan', 'Pertanian'],
    ['Komoditas Pertanian Lainnya', 'Pertanian'],
    ['Ikan Tuna', 'Perikanan'],
    ['Ikan Nila', 'Perikanan'],
    ['Ikan Bandeng', 'Perikanan'],
    ['Udang', 'Perikanan'],
    ['Kepiting', 'Perikanan'],
    ['Komoditas Perikanan Lainnya', 'Perikanan'],
  ];
  const insertCat = db.prepare('INSERT INTO product_categories (name, sector) VALUES (?, ?)');
  const catMap = new Map<string, number>();
  for (const [name, sector] of categories) {
    const id = insertCat.run(name, sector).lastInsertRowid as number;
    catMap.set(name, id);
  }

  // Warehouses & Capacities
  const insertWarehouse = db.prepare(`
    INSERT INTO warehouses (manager_id, name, sector, photo_url, address, city, latitude, longitude, rating, accepted_commodities, rate_per_kg_day, facilities, operational_status, target_temp_min, target_temp_max)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertCap = db.prepare(`
    INSERT INTO warehouse_capacities (warehouse_id, total_capacity_kg, used_capacity_kg, available_capacity_kg)
    VALUES (?, ?, ?, ?)
  `);

  const wh1Id = insertWarehouse.run(
    gudangId,
    'Silo Dingin Priangan Lembang',
    'Pertanian',
    '/src/assets/images/cold_storage_facility_1796899245389.jpg',
    'Jl. Raya Tangkuban Perahu KM 4, Lembang',
    'Bandung Barat',
    -6.8091,
    107.6305,
    4.9,
    'Cabai, Tomat, Bawang Merah, Sayuran Daun',
    180,
    'Pre-cooling Hydro, Sensor SHT31 & DS18B20, Kontrol Kelembapan Otomatis, Genset Backup',
    'Operasional',
    5.0,
    8.5
  ).lastInsertRowid as number;
  insertCap.run(wh1Id, 15000, 3200, 11800);

  const wh2Id = insertWarehouse.run(
    gudangId,
    'Cold Hub Maritim Muara Baru',
    'Perikanan',
    '/src/assets/images/cold_chain_logistics_1796899248572.jpg',
    'Kawasan Pelabuhan Perikanan Muara Baru Blok C-12',
    'Jakarta Utara',
    -6.1011,
    106.7985,
    4.8,
    'Ikan Tuna, Udang Windu, Ikan Bandeng, Kepiting',
    260,
    'Air Blast Freezer -25°C, Cold Room -18°C, Ice Flake Machine, Monitoring PZEM-004T',
    'Operasional',
    -20.0,
    -16.0
  ).lastInsertRowid as number;
  insertCap.run(wh2Id, 20000, 4800, 15200);

  const wh3Id = insertWarehouse.run(
    gudangId,
    'Sentra Pendingin Pantura Brebes',
    'Hibrida',
    '/src/assets/images/cold_storage_facility_1796899245389.jpg',
    'Jl. Pantura Timur KM 11, Brebes',
    'Brebes',
    -6.8725,
    109.0422,
    4.7,
    'Bawang Merah, Cabai, Ikan Bandeng, Udang Vaname',
    165,
    '2 Zona Terpisah (Chiller +4°C & Freezer -18°C), Docking Truk Berpendingin, QR Gate',
    'Operasional',
    2.0,
    6.0
  ).lastInsertRowid as number;
  insertCap.run(wh3Id, 12000, 2100, 9900);

  // Commodities
  const insertCommodity = db.prepare(`
    INSERT INTO commodities (user_id, name, category, commodity_type, quantity, unit, harvest_date, origin_location, catch_zone, description, quality_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertComImg = db.prepare(`INSERT INTO commodity_images (commodity_id, image_url, is_primary) VALUES (?, ?, 1)`);

  const c1Id = insertCommodity.run(
    petaniId,
    'Cabai Merah Keriting Grade A',
    'Pertanian',
    'Cabai',
    850,
    'kg',
    '2026-12-06',
    'Lembang, Bandung Barat',
    '',
    'Cabai merah keriting hasil panen pagi, tingkat kematangan seragam 90%, bebas bercak antarknosa.',
    'Sangat Baik'
  ).lastInsertRowid as number;
  insertComImg.run(c1Id, '/src/assets/images/commodity_red_chili_1796899245834.jpg');

  const c2Id = insertCommodity.run(
    petaniId,
    'Bawang Merah Super Brebes',
    'Pertanian',
    'Bawang',
    1200,
    'kg',
    '2026-12-08',
    'Lembang, Bandung Barat',
    '',
    'Bawang merah kering simpan kadar air terkontrol, ukuran umbi besar dan padat.',
    'Baik'
  ).lastInsertRowid as number;
  insertComImg.run(c2Id, '/src/assets/images/commodity_red_chili_1796899245834.jpg');

  const c3Id = insertCommodity.run(
    petani2Id,
    'Sayuran Hijau Dataran Tinggi',
    'Pertanian',
    'Sayuran',
    450,
    'kg',
    '2026-12-09',
    'Pangalengan, Bandung',
    '',
    'Campuran brokoli dan bayam segar siap simpan dingin.',
    'Baik'
  ).lastInsertRowid as number;
  insertComImg.run(c3Id, '/src/assets/images/commodity_red_chili_1796899245834.jpg');

  const c4Id = insertCommodity.run(
    nelayanId,
    'Ikan Tuna Sirip Kuning Segar',
    'Perikanan',
    'Ikan Tuna',
    950,
    'kg',
    '2026-12-07',
    'Pelabuhan Cilacap',
    'WPP-573 Samudra Hindia (8.2° LS, 109.1° BT)',
    'Tangkapan pancing ulur langsung ditangani dengan es curai higienis di atas kapal KM Bahari Jaya 04.',
    'Sangat Baik'
  ).lastInsertRowid as number;
  insertComImg.run(c4Id, '/src/assets/images/commodity_tuna_seafood_1796899247219.jpg');

  const c5Id = insertCommodity.run(
    nelayanId,
    'Udang Windu Tambak & Laut',
    'Perikanan',
    'Udang',
    520,
    'kg',
    '2026-12-09',
    'Pelabuhan Cilacap',
    'Pesisir Selatan Cilacap',
    'Ukuran size 25-30 ekor/kg, cangkang utuh dan cerah.',
    'Baik'
  ).lastInsertRowid as number;
  insertComImg.run(c5Id, '/src/assets/images/commodity_tuna_seafood_1796899247219.jpg');

  // Quality Inspections
  const insertInspection = db.prepare(`
    INSERT INTO quality_inspections (commodity_id, inspector_id, warehouse_id, quality_level, inspection_result, notes, checked_weight_kg, inspected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertInspection.run(c1Id, gudangId, wh1Id, 'Sangat Baik', 'Lolos Pra-Simpan — Tekstur keras, warna merah merata, kadar kotoran < 1%.', 'Disarankan suhu chiller 6°C dengan kelembapan 88% untuk menjaga kesegaran.', 850, '2026-12-06 10:15:00');
  insertInspection.run(c2Id, gudangId, wh1Id, 'Baik', 'Lolos Pra-Simpan — Umbi kering bersih, kulit luar utuh.', 'Cocok untuk penyimpanan jangka menengah 14-21 hari.', 1200, '2026-12-08 13:40:00');
  insertInspection.run(c4Id, gudangId, wh2Id, 'Sangat Baik', 'Lolos Uji Organoleptik — Mata jernih, insang merah segar, daging elastis.', 'Langsung masuk ruang beku -18°C setelah sortir.', 950, '2026-12-07 07:30:00');
  insertInspection.run(c5Id, gudangId, wh2Id, 'Baik', 'Lolos Pra-Simpan — Kepala utuh, tidak berbau amonia, es terjaga.', 'Perlu pengawasan suhu inti produk DS18B20 di bawah -16°C.', 520, '2026-12-09 09:10:00');

  // Collective Group (Silo-Booking Collective example: 1 ton target!)
  const grp1Id = db.prepare(`
    INSERT INTO collective_groups (warehouse_id, creator_id, group_name, target_capacity_kg, current_capacity_kg, check_in_date, duration_days, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    wh1Id,
    petani2Id,
    'Koperasi Sayur Priangan — Batch Desember',
    1000,
    450,
    '2026-12-12',
    14,
    'Terbuka',
    'Menggabungkan kuota petani Lembang & Pangalengan menuju target 1 ton agar mendapat efisiensi biaya bongkar.'
  ).lastInsertRowid as number;

  // Bookings & Storage Records
  const insertBooking = db.prepare(`
    INSERT INTO bookings (booking_code, user_id, warehouse_id, commodity_id, collective_group_id, booking_type, check_in_date, duration_days, quantity_kg, estimated_cost, status, manager_notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const b1Id = insertBooking.run('BK-20261206-001', petaniId, wh1Id, c1Id, null, 'Individu', '2026-12-06', 14, 850, 850 * 14 * 180, 'Aktif', 'Ditempatkan di Zona A1 dengan pemantauan SHT31.').lastInsertRowid as number;
  const b2Id = insertBooking.run('BK-20261207-002', nelayanId, wh2Id, c4Id, null, 'Individu', '2026-12-07', 21, 950, 950 * 21 * 260, 'Aktif', 'Ditempatkan di Ruang Beku B2 -18°C.').lastInsertRowid as number;
  const b3Id = insertBooking.run('BK-20261212-003', petani2Id, wh1Id, c3Id, grp1Id, 'Kolektif', '2026-12-12', 14, 450, 450 * 14 * 180, 'Menunggu', 'Menunggu anggota tambahan hingga kapasitas kolektif terpenuhi.').lastInsertRowid as number;

  db.prepare(`INSERT INTO collective_group_members (group_id, user_id, commodity_id, allocated_kg, estimated_share_cost) VALUES (?, ?, ?, ?, ?)`)
    .run(grp1Id, petani2Id, c3Id, 450, 450 * 14 * 180);

  // Storage records
  const sr1Id = db.prepare(`
    INSERT INTO storage_records (booking_id, warehouse_id, commodity_id, entry_date, stored_weight_kg, zone_label, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(b1Id, wh1Id, c1Id, '2026-12-06', 850, 'Zona A1 (Chiller Cabai)', 'Disimpan').lastInsertRowid as number;

  const sr2Id = db.prepare(`
    INSERT INTO storage_records (booking_id, warehouse_id, commodity_id, entry_date, stored_weight_kg, zone_label, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(b2Id, wh2Id, c4Id, '2026-12-07', 950, 'Ruang Beku B2 (Tuna)', 'Disimpan').lastInsertRowid as number;

  // QR Traceabilities (non-guessable hex tokens)
  db.prepare(`INSERT INTO qr_traceabilities (qr_token, storage_record_id, commodity_id, warehouse_id, public_enabled, scan_count) VALUES (?, ?, ?, ?, 1, ?)`)
    .run('ps-qr-' + crypto.randomBytes(8).toString('hex'), sr1Id, c1Id, wh1Id, 18);
  db.prepare(`INSERT INTO qr_traceabilities (qr_token, storage_record_id, commodity_id, warehouse_id, public_enabled, scan_count) VALUES (?, ?, ?, ?, 1, ?)`)
    .run('ps-qr-' + crypto.randomBytes(8).toString('hex'), sr2Id, c4Id, wh2Id, 24);

  // IoT Devices & Sensor Readings
  const dev1Id = db.prepare(`
    INSERT INTO iot_devices (warehouse_id, device_code, device_name, mqtt_topic, commodity_profile, target_temp_min, target_temp_max, hysteresis_delta, target_humidity_min, target_humidity_max, cooling_active, exhaust_fan_active, buzzer_active, door_open, simulation_mode, connection_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, 0, 1, 'Normal')
  `).run(wh1Id, 'ESP32-LBG-01', 'Node Chiller Zona A1 (Cabai & Sayuran)', 'panensilo/wh-1/esp32-lbg-01/telemetry', 'Cabai & Hortikultura', 5.5, 8.5, 1.5, 82, 92).lastInsertRowid as number;

  const dev2Id = db.prepare(`
    INSERT INTO iot_devices (warehouse_id, device_code, device_name, mqtt_topic, commodity_profile, target_temp_min, target_temp_max, hysteresis_delta, target_humidity_min, target_humidity_max, cooling_active, exhaust_fan_active, buzzer_active, door_open, simulation_mode, connection_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, 0, 1, 'Normal')
  `).run(wh2Id, 'ESP32-MRB-02', 'Node Freezer B2 (Ikan Tuna & Udang)', 'panensilo/wh-2/esp32-mrb-02/telemetry', 'Perikanan Beku', -20.0, -16.0, 2.0, 75, 88).lastInsertRowid as number;

  const dev3Id = db.prepare(`
    INSERT INTO iot_devices (warehouse_id, device_code, device_name, mqtt_topic, commodity_profile, target_temp_min, target_temp_max, hysteresis_delta, target_humidity_min, target_humidity_max, cooling_active, exhaust_fan_active, buzzer_active, door_open, simulation_mode, connection_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 1, 'Warning')
  `).run(wh3Id, 'ESP32-BRB-03', 'Node Hibrida Zona C1 (Bawang & Bandeng)', 'panensilo/wh-3/esp32-brb-03/telemetry', 'Umbi & Bandeng Dingin', 2.0, 6.0, 1.5, 65, 78).lastInsertRowid as number;

  // Historical IoT Readings (last 10 points)
  const insertReading = db.prepare(`
    INSERT INTO iot_sensor_readings (device_id, ambient_temp_c, product_temp_c, humidity_pct, door_open, power_watts, voltage_v, cooling_active, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (let i = 9; i >= 0; i--) {
    const ts = new Date(Date.now() - i * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
    insertReading.run(dev1Id, Number((6.4 + Math.sin(i) * 0.5).toFixed(1)), Number((6.8 + Math.sin(i) * 0.3).toFixed(1)), Number((86.5 + Math.cos(i) * 1.8).toFixed(1)), 0, 1420 + (i % 3) * 35, 221.2, 1, ts);
    insertReading.run(dev2Id, Number((-18.2 + Math.sin(i) * 0.6).toFixed(1)), Number((-17.9 + Math.sin(i) * 0.4).toFixed(1)), Number((81.0 + Math.cos(i) * 1.4).toFixed(1)), 0, 2680 + (i % 3) * 50, 220.5, 1, ts);
    insertReading.run(dev3Id, Number((5.8 + (i === 0 ? 1.4 : Math.sin(i) * 0.7)).toFixed(1)), Number((5.9 + (i === 0 ? 0.9 : Math.sin(i) * 0.4)).toFixed(1)), Number((76.2 + (i === 0 ? 4.5 : Math.cos(i) * 2)).toFixed(1)), 0, 1690, 219.8, 1, ts);
  }

  db.prepare(`INSERT INTO iot_alerts (device_id, warehouse_id, severity, alert_type, message, corrective_action, resolved) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(dev3Id, wh3Id, 'Warning', 'Kelembapan Mendekati Batas Atas', 'Kelembapan Ruang C1 mencapai 80.7% (batas ideal bawang 78%).', 'Exhaust fan sirkulasi otomatis diaktifkan untuk menurunkan kelembapan.', 0);

  // Market Prices (DEMO)
  const insertPrice = db.prepare(`INSERT INTO market_prices (commodity_type, category, region, price_per_kg, recorded_date, is_demo) VALUES (?, ?, ?, ?, ?, 1)`);
  const priceSeries = [
    ['Cabai', 'Pertanian', 'Jawa Barat & Jabodetabek', [36500, 38000, 39200, 41000, 42500, 44800]],
    ['Bawang', 'Pertanian', 'Jawa Barat & Brebes', [31000, 31500, 32000, 31800, 32600, 33200]],
    ['Ikan Tuna', 'Perikanan', 'Cilacap & Jakarta', [52000, 53500, 54000, 55800, 56500, 58000]],
    ['Udang', 'Perikanan', 'Pesisir Selatan Jawa', [78000, 77500, 79000, 81000, 82500, 84000]],
  ] as const;

  for (const [ctype, cat, region, vals] of priceSeries) {
    vals.forEach((val, idx) => {
      const day = `2026-12-0${idx + 5}`;
      insertPrice.run(ctype, cat, region, val, day);
    });
  }

  // Initial AI Recommendations
  db.prepare(`
    INSERT INTO ai_recommendations (user_id, commodity_id, recommended_action, optimal_sell_window, price_trend, urgency_level, rationale, action_advice, is_demo_market)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    petaniId,
    c1Id,
    'Tahan Penyimpanan 3–4 Hari Lalu Jual Bertahap',
    '13–15 Desember 2026',
    'Naik +22.7% dalam 6 hari terakhir (Data DEMO)',
    'Prioritas Sedang',
    'Komoditas Cabai Merah Keriting memiliki stok 850 kg dengan kualitas Sangat Baik dan suhu ruang chiller stabil di 6.4°C. Berdasarkan data harga pasar DEMO, tren harga di Jawa Barat terus menanjak menjelang pekan kedua Desember.',
    'Pertahankan penyimpanan di Silo Dingin Priangan sambil membuka penawaran pre-order di Marketplace B2B pada kisaran Rp 44.500–Rp 46.000/kg.'
  );

  db.prepare(`
    INSERT INTO ai_recommendations (user_id, commodity_id, recommended_action, optimal_sell_window, price_trend, urgency_level, rationale, action_advice, is_demo_market)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    nelayanId,
    c4Id,
    'Siap Jual Segera ke Pembeli B2B',
    '10–12 Desember 2026',
    'Menguat +11.5% mendekati puncak musiman (Data DEMO)',
    'Prioritas Tinggi',
    'Ikan Tuna Sirip Kuning 950 kg telah tersimpan optimal pada -18.2°C dengan sertifikasi kualitas Sangat Baik. Permintaan segmen distributor Jakarta meningkat dan harga DEMO saat ini berada di titik menguntungkan Rp 58.000/kg.',
    'Aktifkan stok penuh di Marketplace B2B dan tawarkan pengiriman berpendingin langsung dari Pelabuhan Muara Baru.'
  );

  // Marketplace Products
  const insertProduct = db.prepare(`
    INSERT INTO products (seller_id, commodity_id, category_id, storage_record_id, title, price_per_kg, stock_kg, min_order_kg, location, description, image_url, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const p1Id = insertProduct.run(
    petaniId,
    c1Id,
    catMap.get('Cabai')!,
    sr1Id,
    'Cabai Merah Keriting Lembang — Terjaga Rantai Dingin',
    44500,
    850,
    50,
    'Bandung Barat, Jawa Barat',
    'Cabai merah keriting Grade A tersimpan di Silo Dingin Priangan pada suhu 6.4°C dengan riwayat kualitas Sangat Baik dan QR Traceability terverifikasi.',
    '/src/assets/images/commodity_red_chili_1796899245834.jpg'
  ).lastInsertRowid as number;

  const p2Id = insertProduct.run(
    nelayanId,
    c4Id,
    catMap.get('Ikan Tuna')!,
    sr2Id,
    'Ikan Tuna Sirip Kuning Segar Beku (-18°C)',
    58000,
    950,
    50,
    'Jakarta Utara (Muara Baru)',
    'Tangkapan KM Bahari Jaya 04 dari WPP-573, dibekukan cepat dan dipantau sensor IoT DS18B20 pada suhu -18°C. Siap kirim ke ritel dan pengolahan.',
    '/src/assets/images/commodity_tuna_seafood_1796899247219.jpg'
  ).lastInsertRowid as number;

  insertProduct.run(
    petaniId,
    c2Id,
    catMap.get('Bawang')!,
    null,
    'Bawang Merah Super Kadar Air Terkontrol',
    33000,
    1200,
    100,
    'Bandung Barat, Jawa Barat',
    'Bawang merah panen Desember dengan sortasi bersih, cocok untuk kebutuhan grosir dan industri bumbu.',
    '/src/assets/images/commodity_red_chili_1796899245834.jpg'
  );

  // Seed 1 historical B2B Order + Payment + Shipment
  const ord1Id = db.prepare(`
    INSERT INTO orders (order_number, buyer_id, seller_id, total_amount, shipping_address, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'ORD-20261208-101',
    pembeliId,
    nelayanId,
    58000 * 100,
    'Kawasan Industri Pulogadung Kav. 18, Jakarta Timur',
    'Mohon disertakan sertifikat QR Traceability dan suhu truk minimal -15°C.',
    'Dalam Pengiriman'
  ).lastInsertRowid as number;

  db.prepare(`INSERT INTO order_items (order_id, product_id, quantity_kg, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)`)
    .run(ord1Id, p2Id, 100, 58000, 5800000);

  db.prepare(`INSERT INTO payments (order_id, payment_method, payment_reference, amount, status, paid_at, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(ord1Id, 'Transfer Virtual Account B2B (Simulasi)', 'PAY-SIM-982341', 5800000, 'Terverifikasi', '2026-12-08 14:15:00', '2026-12-08 14:22:00');

  const history = JSON.stringify([
    { status: 'Pesanan Dibuat', timestamp: '2026-12-08 14:00', note: 'Pesanan diterima dari PT Segar Nusantara.' },
    { status: 'Pembayaran Terverifikasi', timestamp: '2026-12-08 14:22', note: 'Pembayaran simulasi B2B telah terkonfirmasi.' },
    { status: 'Diproses', timestamp: '2026-12-09 08:15', note: 'Komoditas dikeluarkan dari Ruang Beku B2 dengan pemindaian QR.' },
    { status: 'Dalam Pengiriman', timestamp: '2026-12-10 06:30', note: 'Armada berpendingin (-17.5°C) menuju Pulogadung, Jakarta Timur.' },
  ]);

  db.prepare(`
    INSERT INTO shipments (order_id, carrier_name, tracking_code, origin_location, destination_address, current_lat, current_lng, dest_lat, dest_lng, estimated_arrival, status_history_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ord1Id,
    'PanenLogistik Cold Fleet (DEMO)',
    'TRK-PS-774920',
    'Pelabuhan Muara Baru, Jakarta Utara',
    'Kawasan Industri Pulogadung Kav. 18, Jakarta Timur',
    -6.1552,
    106.8425,
    -6.2088,
    106.8956,
    '2026-12-10 11:30 WIB',
    history
  );

  // Notifications
  const insertNotif = db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)`);
  insertNotif.run(petaniId, 'Rekomendasi AI Baru', 'AI menyarankan menahan stok Cabai Merah 3-4 hari untuk potensi harga lebih tinggi.', 'ai');
  insertNotif.run(nelayanId, 'Pesanan Dalam Pengiriman', 'Pesanan ORD-20261208-101 (100 kg Tuna Sirip Kuning) sedang dikirim ke PT Segar Nusantara.', 'order');
  insertNotif.run(gudangId, 'Peringatan IoT Ruang C1', 'Kelembapan Sentra Pendingin Brebes meningkat, exhaust fan diaktifkan otomatis.', 'iot');
  insertNotif.run(pembeliId, 'Armada Berpendingin Bergerak', 'Pengiriman TRK-PS-774920 sedang dalam perjalanan menuju Pulogadung.', 'shipment');
}

function seedCommunityAndChatData(): void {
  const petani = db.prepare("SELECT id FROM users WHERE email = 'petani@panensilo.id'").get() as { id: number } | undefined;
  const siti = db.prepare("SELECT id FROM users WHERE email = 'siti.tani@panensilo.id'").get() as { id: number } | undefined;
  const nelayan = db.prepare("SELECT id FROM users WHERE email = 'nelayan@panensilo.id'").get() as { id: number } | undefined;
  const pembeli = db.prepare("SELECT id FROM users WHERE email = 'pembeli@panensilo.id'").get() as { id: number } | undefined;

  const wh1 = db.prepare("SELECT id FROM warehouses WHERE name LIKE '%Priangan%' LIMIT 1").get() as { id: number } | undefined;
  const wh2 = db.prepare("SELECT id FROM warehouses WHERE name LIKE '%Muara Baru%' LIMIT 1").get() as { id: number } | undefined;
  const wh3 = db.prepare("SELECT id FROM warehouses WHERE name LIKE '%Brebes%' LIMIT 1").get() as { id: number } | undefined;
  const grp1 = db.prepare('SELECT id FROM collective_groups ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;

  const postCount = (db.prepare('SELECT COUNT(*) as cnt FROM community_posts').get() as { cnt: number }).cnt;
  if (postCount === 0 && petani && nelayan) {
    const insertPost = db.prepare(`
      INSERT INTO community_posts (user_id, warehouse_id, collective_group_id, category, title, content, target_city, needed_kg, target_date, likes_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertReply = db.prepare(`
      INSERT INTO community_replies (post_id, user_id, content, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const insertLike = db.prepare(`
      INSERT OR IGNORE INTO community_likes (post_id, user_id) VALUES (?, ?)
    `);

    const p1 = insertPost.run(
      petani.id,
      wh1?.id ?? null,
      null,
      'Pengalaman Cold Storage',
      'Pengalaman simpan Cabai Merah Keriting 14 hari di Silo Dingin Priangan Lembang — susut bobot di bawah 3%',
      'Salam rekan petani dan nelayan. Mau berbagi pengalaman setelah 2 minggu memakai ruang chiller Zona A1 di Silo Dingin Priangan Lembang. Suhu dijaga stabil 6.2°C–6.8°C dan kelembapan 86%. Cabai tetap keras, warna cerah, dan kami bisa menahan jual menunggu harga naik +20% di Marketplace. Sangat terbantu dengan pantauan sensor IoT dari HP!',
      'Bandung Barat',
      null,
      null,
      2,
      '2026-12-08 09:15:00'
    ).lastInsertRowid as number;

    if (siti) {
      insertReply.run(
        p1,
        siti.id,
        'Mantap Pak Budi! Apakah sebelum masuk ruang chiller harus lewat pre-cooling hydro dulu supaya tidak mengembun?',
        '2026-12-08 10:05:00'
      );
      insertLike.run(p1, siti.id);
    }
    insertReply.run(
      p1,
      petani.id,
      'Betul Bu Siti, kemarin dibantu tim gudang untuk pre-cooling sekitar 45 menit dulu. Setelah kering permukaan baru masuk keranjang berventilasi.',
      '2026-12-08 10:42:00'
    );
    insertLike.run(p1, nelayan.id);

    const p2 = insertPost.run(
      siti ? siti.id : petani.id,
      wh1?.id ?? null,
      grp1?.id ?? null,
      'Ajakan Sewa Bareng',
      'Cari teman petani Lembang & Pangalengan untuk patungan sewa cold storage 1 ton (kurang 550 kg lagi)',
      'Halo semuanya, kami dari Kelompok Kebun Pangalengan sudah buka batch booking kolektif "Koperasi Sayur Priangan — Batch Desember" untuk tanggal masuk 12 Desember selama 14 hari. Baru terisi 450 kg dari target 1.000 kg. Yuk gabung sewa bareng biar ongkos angkut dan biaya sewa per kg jauh lebih hemat!',
      'Bandung Barat',
      550,
      '2026-12-12',
      1,
      '2026-12-09 13:20:00'
    ).lastInsertRowid as number;

    insertReply.run(
      p2,
      petani.id,
      'Saya ada 300 kg tomat dan cabai yang baru panen lusa, rencana ikut gabung di batch kolektif tersebut ya Bu!',
      '2026-12-09 14:10:00'
    );
    insertLike.run(p2, petani.id);

    const p3 = insertPost.run(
      nelayan.id,
      wh2?.id ?? null,
      null,
      'Ajakan Sewa Bareng',
      'Ajakan patungan ruang freezer -18°C di Muara Baru untuk tangkapan Tuna & Udang pekan ini',
      'Rekan-rekan nelayan Pantura dan Cilacap yang kapal nya sandar di Muara Baru minggu ini, saya rencana booking ruang beku B2 kapasitas 2 ton selama 21 hari. Saat ini muatan saya sekitar 950 kg, masih ada ruang kosong sekitar 1.050 kg kalau mau patungan sewa bareng supaya bisa langsung dapat prioritas bongkar es curai.',
      'Jakarta Utara',
      1050,
      '2026-12-14',
      1,
      '2026-12-10 07:45:00'
    ).lastInsertRowid as number;

    insertLike.run(p3, petani.id);

    insertPost.run(
      nelayan.id,
      wh3?.id ?? null,
      null,
      'Tips Pascapanen',
      'Tips menjaga suhu inti ikan di bawah -16°C sebelum serah terima di gudang pendingin',
      'Berdasarkan pengalaman kirim Tuna Sirip Kuning ke Cold Hub Muara Baru, pastikan perbandingan es curai dan ikan minimal 1:1 sejak di palka kapal, lalu hindari membuka pintu cold room terlalu lama saat bongkar muat agar sensor DS18B20 tetap terbaca aman dan lolos inspeksi Sangat Baik.',
      'Jakarta Utara',
      null,
      null,
      0,
      '2026-12-10 15:10:00'
    );
  }

  const chatCount = (db.prepare('SELECT COUNT(*) as cnt FROM chat_conversations').get() as { cnt: number }).cnt;
  if (chatCount === 0 && pembeli && nelayan && petani) {
    const prodTuna = db.prepare("SELECT id FROM products WHERE title LIKE '%Tuna%' LIMIT 1").get() as { id: number } | undefined;
    const prodCabai = db.prepare("SELECT id FROM products WHERE title LIKE '%Cabai%' LIMIT 1").get() as { id: number } | undefined;
    const ord1 = db.prepare("SELECT id FROM orders WHERE order_number = 'ORD-20261208-101' LIMIT 1").get() as { id: number } | undefined;

    const insertConv = db.prepare(`
      INSERT INTO chat_conversations (buyer_id, seller_id, product_id, order_id, subject, last_message_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMsg = db.prepare(`
      INSERT INTO chat_messages (conversation_id, sender_id, message, is_read, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const conv1 = insertConv.run(
      pembeli.id,
      nelayan.id,
      prodTuna?.id ?? null,
      ord1?.id ?? null,
      'Pesanan ORD-20261208-101 · Ikan Tuna Sirip Kuning Segar Beku',
      '2026-12-10 08:15:00',
      '2026-12-09 16:00:00'
    ).lastInsertRowid as number;

    insertMsg.run(
      conv1,
      pembeli.id,
      'Selamat sore Pak Hendra, untuk pengiriman pesanan ORD-20261208-101 mohon dipastikan suhu boks berpendingin tetap di bawah -16°C sampai Pulogadung ya.',
      1,
      '2026-12-09 16:00:00'
    );
    insertMsg.run(
      conv1,
      nelayan.id,
      'Siap Pak, armada PanenLogistik sudah berangkat dari Muara Baru pagi ini. Suhu kabin terpantau -17.5°C dan label QR Traceability sudah kami tempel di tiap master box.',
      0,
      '2026-12-10 08:15:00'
    );

    const conv2 = insertConv.run(
      pembeli.id,
      petani.id,
      prodCabai?.id ?? null,
      null,
      'Tanya Produk · Cabai Merah Keriting Lembang — Terjaga Rantai Dingin',
      '2026-12-10 09:30:00',
      '2026-12-10 09:20:00'
    ).lastInsertRowid as number;

    insertMsg.run(
      conv2,
      pembeli.id,
      'Halo Pak Budi, apakah stok Cabai Merah Keriting 850 kg siap kirim untuk kebutuhan 200 kg minggu ini ke Jakarta Timur?',
      0,
      '2026-12-10 09:30:00'
    );
  }
}

function seedStorageAgreementsIfEmpty(): void {
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM storage_agreements').get() as { cnt: number }).cnt;
  if (count > 0) return;

  const bookings = db
    .prepare(`
      SELECT b.id, b.booking_code, b.user_id as producer_id, b.quantity_kg, b.status as booking_status,
             w.manager_id, w.rate_per_kg_day, w.target_temp_min, w.target_temp_max,
             c.quality_status
      FROM bookings b
      JOIN warehouses w ON b.warehouse_id = w.id
      JOIN commodities c ON b.commodity_id = c.id
      ORDER BY b.id ASC
    `)
    .all() as Array<{
    id: number;
    booking_code: string;
    producer_id: number;
    quantity_kg: number;
    booking_status: string;
    manager_id: number;
    rate_per_kg_day: number;
    target_temp_min: number;
    target_temp_max: number;
    quality_status: string;
  }>;

  const insertAgr = db.prepare(`
    INSERT INTO storage_agreements (
      agreement_code, booking_id, producer_id, manager_id, agreed_weight_kg, initial_quality,
      target_temp_min, target_temp_max, target_humidity_pct, max_shrinkage_pct,
      agreed_rate_per_kg_day, handling_fee, sla_notes,
      producer_approved, producer_approved_at, manager_approved, manager_approved_at,
      status, last_proposed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  bookings.forEach((b, idx) => {
    const validQuality = ['Sangat Baik', 'Baik', 'Perlu Perhatian'].includes(b.quality_status) ? b.quality_status : 'Baik';
    const isActive = b.booking_status === 'Aktif' || b.booking_status === 'Disetujui';
    const code = `AGR-${b.booking_code.replace(/^BKC?-/, '')}-${100 + idx}`;

    if (isActive) {
      insertAgr.run(
        code,
        b.id,
        b.producer_id,
        b.manager_id,
        b.quantity_kg,
        validQuality,
        b.target_temp_min,
        b.target_temp_max,
        85.0,
        2.5,
        b.rate_per_kg_day,
        50000,
        'Timbangan masuk diverifikasi bersama, wajib menjaga stabilitas suhu sesuai sensor ESP32, dan memberi notifikasi bila terjadi pemeliharaan daya.',
        1,
        '2026-12-07 09:00:00',
        1,
        '2026-12-07 09:15:00',
        'Disepakati Bersama',
        b.manager_id
      );
    } else if (b.booking_status === 'Menunggu') {
      insertAgr.run(
        code,
        b.id,
        b.producer_id,
        b.manager_id,
        b.quantity_kg,
        validQuality,
        b.target_temp_min,
        b.target_temp_max,
        86.0,
        3.0,
        b.rate_per_kg_day,
        35000,
        'Pre-cooling hydro dilakukan sebelum masuk Zona Kolektif. Mohon konfirmasi kesepakatan berat & toleransi susut dari pihak pemilik komoditas.',
        0,
        null,
        1,
        '2026-12-12 08:30:00',
        'Menunggu Persetujuan',
        b.manager_id
      );
    }
  });
}

function seedVouchersAndDiscounts(): void {
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM vouchers').get() as { cnt: number }).cnt;
  if (count === 0) {
    const insertVoucher = db.prepare(`
      INSERT INTO vouchers (
        code, title, description, voucher_type, discount_value, max_discount_amount,
        min_order_amount, min_order_kg, sector_scope, quota_total, quota_used, valid_until, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    insertVoucher.run(
      'PANENBESAR',
      'Diskon Partai Besar 8%',
      'Potongan 8% hingga Rp 500.000 untuk pembelian grosir minimal 50 kg dan Rp 2.000.000.',
      'percentage',
      8,
      500000,
      2000000,
      50,
      'Semua',
      150,
      12,
      '2027-03-31'
    );

    insertVoucher.run(
      'DINGIN150',
      'Subsidi Ongkir Rantai Dingin Rp 150rb',
      'Potongan langsung biaya pengiriman berpendingin Rp 150.000 untuk belanja min. Rp 1.500.000.',
      'shipping',
      150000,
      150000,
      1500000,
      25,
      'Semua',
      100,
      9,
      '2027-03-31'
    );

    insertVoucher.run(
      'SEGARLAUT10',
      'Promo Hasil Laut Segar 10%',
      'Diskon 10% hingga Rp 400.000 khusus komoditas sektor Perikanan minimal 40 kg.',
      'percentage',
      10,
      400000,
      1200000,
      40,
      'Perikanan',
      80,
      5,
      '2027-02-28'
    );

    insertVoucher.run(
      'TANIHEMAT5',
      'Voucher Panen Tani 5%',
      'Diskon 5% hingga Rp 250.000 khusus komoditas sektor Pertanian minimal belanja Rp 1.000.000.',
      'percentage',
      5,
      250000,
      1000000,
      25,
      'Pertanian',
      120,
      7,
      '2027-02-28'
    );
  }

  // Give one seeded item an example "Diskon Cepat Jual" if none have a product discount yet
  const discountedCount = (db.prepare('SELECT COUNT(*) as cnt FROM products WHERE discount_percent > 0').get() as { cnt: number }).cnt;
  if (discountedCount === 0) {
    db.prepare("UPDATE products SET discount_percent = 10 WHERE title LIKE '%Bawang Merah%' AND discount_percent = 0").run();
  }
}

function seedWithdrawalsAndSellerRevenue(): void {
  const petani = db.prepare("SELECT id, name FROM users WHERE email = 'petani@panensilo.id'").get() as { id: number; name: string } | undefined;
  const nelayan = db.prepare("SELECT id, name FROM users WHERE email = 'nelayan@panensilo.id'").get() as { id: number; name: string } | undefined;
  const pembeli = db.prepare("SELECT id FROM users WHERE email = 'pembeli@panensilo.id'").get() as { id: number } | undefined;

  // Ensure petani has 1 completed historical B2B order so wallet balance & WD can be tried immediately
  if (petani && pembeli) {
    const petaniOrderCount = (db.prepare('SELECT COUNT(*) as cnt FROM orders WHERE seller_id = ?').get(petani.id) as { cnt: number }).cnt;
    if (petaniOrderCount === 0) {
      const prodCabai = db.prepare('SELECT id, price_per_kg FROM products WHERE seller_id = ? ORDER BY id ASC LIMIT 1').get(petani.id) as
        | { id: number; price_per_kg: number }
        | undefined;
      if (prodCabai) {
        const qty = 200;
        const unitPrice = prodCabai.price_per_kg;
        const total = qty * unitPrice;
        const ordId = db
          .prepare(`
            INSERT INTO orders (order_number, buyer_id, seller_id, subtotal_amount, discount_amount, total_amount, shipping_address, notes, status)
            VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'Selesai')
          `)
          .run(
            'ORD-20261206-088',
            pembeli.id,
            petani.id,
            total,
            total,
            'Kawasan Industri Pulogadung Kav. 18, Jakarta Timur',
            'Batch panen perdana terverifikasi QR.'
          ).lastInsertRowid as number;

        db.prepare('INSERT INTO order_items (order_id, product_id, quantity_kg, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)').run(
          ordId,
          prodCabai.id,
          qty,
          unitPrice,
          total
        );
        db.prepare(
          `INSERT INTO payments (order_id, payment_method, payment_reference, amount, status, paid_at, verified_at) VALUES (?, ?, ?, ?, 'Terverifikasi', '2026-12-06 10:15:00', '2026-12-06 10:20:00')`
        ).run(ordId, 'Transfer Virtual Account B2B (Simulasi)', 'PAY-SIM-881204', total);
        const hist = JSON.stringify([
          { status: 'Pesanan Dibuat', timestamp: '2026-12-06 10:00', note: 'Pesanan diterima dari PT Segar Nusantara.' },
          { status: 'Pembayaran Terverifikasi', timestamp: '2026-12-06 10:20', note: 'Pembayaran B2B terverifikasi.' },
          { status: 'Diproses', timestamp: '2026-12-06 14:00', note: 'Komoditas disiapkan dari Silo Dingin Priangan.' },
          { status: 'Dalam Pengiriman', timestamp: '2026-12-07 07:00', note: 'Armada berpendingin menuju Jakarta Timur.' },
          { status: 'Selesai', timestamp: '2026-12-07 15:30', note: 'Diterima baik dan transaksi selesai.' },
        ]);
        db.prepare(`
          INSERT INTO shipments (order_id, carrier_name, tracking_code, origin_location, destination_address, current_lat, current_lng, dest_lat, dest_lng, estimated_arrival, status_history_json)
          VALUES (?, 'PanenLogistik Cold Fleet (DEMO)', 'TRK-PS-663108', 'Lembang, Bandung Barat', 'Kawasan Industri Pulogadung Kav. 18, Jakarta Timur', -6.2088, 106.8956, -6.2088, 106.8956, 'Tiba 2026-12-07 15:30 WIB', ?)
        `).run(ordId, hist);
      }
    }
  }

  const wdCount = (db.prepare('SELECT COUNT(*) as cnt FROM withdrawals').get() as { cnt: number }).cnt;
  if (wdCount === 0) {
    const insertWd = db.prepare(`
      INSERT INTO withdrawals (
        withdrawal_code, user_id, amount, admin_fee, net_amount, method_type,
        destination_provider, account_number, account_holder_name, notes, status, created_at, processed_at
      ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'Berhasil', ?, ?)
    `);

    if (petani) {
      insertWd.run(
        'WD-20261209-101',
        petani.id,
        2000000,
        2000000,
        'Transfer Bank',
        'BCA',
        '8210445590',
        petani.name,
        'Pencairan sebagian hasil panen cabai Desember',
        '2026-12-09 10:30:00',
        '2026-12-09 10:35:00'
      );
    }
    if (nelayan) {
      insertWd.run(
        'WD-20261210-102',
        nelayan.id,
        1500000,
        1500000,
        'Transfer Bank',
        'BRI',
        '019283746501',
        nelayan.name,
        'Penarikan dana operasional kapal KM Bahari Jaya 04',
        '2026-12-10 09:15:00',
        '2026-12-10 09:20:00'
      );
    }
  }
}
