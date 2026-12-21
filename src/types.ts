export type UserRole = 'petani' | 'nelayan' | 'pengelola_gudang' | 'pembeli';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  profile_completed: number;
}

export interface Commodity {
  id: number;
  user_id: number;
  owner_name?: string;
  owner_role?: UserRole;
  name: string;
  category: 'Pertanian' | 'Perikanan';
  commodity_type: string;
  quantity: number;
  unit: string;
  harvest_date: string;
  origin_location: string;
  catch_zone: string;
  description: string;
  quality_status: 'Belum Diperiksa' | 'Sangat Baik' | 'Baik' | 'Perlu Perhatian';
  image_url: string;
  created_at: string;
}

export interface QualityInspection {
  id: number;
  commodity_id: number;
  commodity_name: string;
  category: 'Pertanian' | 'Perikanan';
  quantity: number;
  unit: string;
  owner_name: string;
  warehouse_name: string | null;
  inspector_name: string | null;
  quality_level: 'Sangat Baik' | 'Baik' | 'Perlu Perhatian';
  inspection_result: string;
  notes: string;
  checked_weight_kg: number;
  inspected_at: string;
  image_url: string;
}

export interface Warehouse {
  id: number;
  manager_id: number;
  manager_name: string;
  manager_phone: string;
  name: string;
  sector: 'Pertanian' | 'Perikanan' | 'Hibrida';
  photo_url: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  rating: number;
  accepted_commodities: string;
  rate_per_kg_day: number;
  facilities: string;
  operational_status: 'Operasional' | 'Pemeliharaan' | 'Penuh';
  target_temp_min: number;
  target_temp_max: number;
  total_capacity_kg: number;
  used_capacity_kg: number;
  available_capacity_kg: number;
  distance_km: number;
}

export interface Booking {
  id: number;
  booking_code: string;
  user_id: number;
  owner_name: string;
  owner_role?: UserRole;
  owner_phone?: string;
  warehouse_id: number;
  warehouse_name: string;
  warehouse_city?: string;
  commodity_id: number;
  commodity_name: string;
  category: 'Pertanian' | 'Perikanan';
  quality_status: string;
  collective_group_id: number | null;
  group_name: string | null;
  booking_type: 'Individu' | 'Kolektif';
  check_in_date: string;
  duration_days: number;
  quantity_kg: number;
  estimated_cost: number;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak' | 'Aktif' | 'Selesai' | 'Dibatalkan';
  manager_notes: string;
  created_at: string;
  agreement_id?: number | null;
  agreement_code?: string | null;
  agreement_status?: 'Menunggu Persetujuan' | 'Disepakati Bersama' | 'Revisi Diminta' | 'Dibatalkan' | null;
  producer_approved?: number;
  manager_approved?: number;
}

export interface CollectiveGroup {
  id: number;
  warehouse_id: number;
  warehouse_name: string;
  warehouse_city: string;
  warehouse_address?: string;
  warehouse_sector?: 'Pertanian' | 'Perikanan' | 'Hibrida';
  category?: 'Pertanian' | 'Perikanan';
  rate_per_kg_day: number;
  target_temp_min?: number;
  target_temp_max?: number;
  warehouse_available_kg?: number;
  creator_id: number;
  creator_name: string;
  group_name: string;
  target_capacity_kg: number;
  current_capacity_kg: number;
  check_in_date: string;
  duration_days: number;
  status: string;
  notes: string;
  members: Array<{
    id: number;
    user_id?: number;
    member_name: string;
    member_role: UserRole;
    member_phone?: string;
    commodity_name: string;
    commodity_type?: string;
    quality_status?: string;
    allocated_kg: number;
    estimated_share_cost: number;
  }>;
}

export interface StorageRecord {
  id: number;
  booking_id: number;
  warehouse_id: number;
  warehouse_name: string;
  commodity_id: number;
  commodity_name: string;
  category: 'Pertanian' | 'Perikanan';
  quality_status: string;
  owner_name: string;
  entry_date: string;
  exit_date: string | null;
  stored_weight_kg: number;
  zone_label: string;
  status: 'Disimpan' | 'Siap Keluar' | 'Keluar';
  qr_token: string | null;
  scan_count: number;
}

export interface IotReading {
  id: number;
  device_id: number;
  ambient_temp_c: number;
  product_temp_c: number;
  humidity_pct: number;
  door_open: number;
  power_watts: number;
  voltage_v: number;
  cooling_active: number;
  recorded_at: string;
}

export interface IotAlert {
  id: number;
  device_id: number;
  severity: 'Warning' | 'Critical' | 'Offline';
  alert_type: string;
  message: string;
  corrective_action: string;
  resolved: number;
  created_at: string;
}

export interface IotDevice {
  id: number;
  warehouse_id: number;
  warehouse_name: string;
  warehouse_city: string;
  device_code: string;
  device_name: string;
  mqtt_topic: string;
  commodity_profile: string;
  target_temp_min: number;
  target_temp_max: number;
  hysteresis_delta: number;
  target_humidity_min: number;
  target_humidity_max: number;
  cooling_active: number;
  contactor_locked: number;
  exhaust_fan_active: number;
  buzzer_active: number;
  door_open: number;
  simulation_mode: number;
  connection_status: 'Normal' | 'Warning' | 'Critical' | 'Offline';
  last_heartbeat: string;
  readings: IotReading[];
  alerts: IotAlert[];
}

export interface AiRecommendation {
  id: number;
  commodity_id: number;
  commodity_name: string;
  category: 'Pertanian' | 'Perikanan';
  commodity_type: string;
  stock_kg: number;
  quality_status: string;
  recommended_action: string;
  optimal_sell_window: string;
  price_trend: string;
  urgency_level: 'Prioritas Tinggi' | 'Prioritas Sedang' | 'Prioritas Rendah';
  rationale: string;
  action_advice: string;
  is_demo_market: number;
  created_at: string;
}

export interface MarketplaceCategory {
  id: number;
  name: string;
  sector: 'Pertanian' | 'Perikanan';
}

export interface MarketplaceProduct {
  id: number;
  seller_id: number;
  seller_name: string;
  seller_phone: string;
  seller_role: UserRole;
  commodity_id: number;
  category_id: number;
  category_name: string;
  sector: 'Pertanian' | 'Perikanan';
  storage_record_id: number | null;
  warehouse_name: string | null;
  qr_token: string | null;
  title: string;
  price_per_kg: number;
  discount_percent?: number;
  stock_kg: number;
  min_order_kg: number;
  location: string;
  description: string;
  image_url: string;
  quality_status: string;
  origin_location: string;
  harvest_date: string;
  is_active: number;
}

export interface Order {
  id: number;
  order_number: string;
  buyer_id: number;
  buyer_name: string;
  buyer_phone?: string;
  seller_id: number;
  seller_name: string;
  seller_phone?: string;
  subtotal_amount?: number;
  discount_amount?: number;
  voucher_code?: string;
  voucher_title?: string;
  total_amount: number;
  shipping_address: string;
  notes: string;
  status:
    | 'Pesanan Dibuat'
    | 'Menunggu Pembayaran'
    | 'Pembayaran Terverifikasi'
    | 'Diproses'
    | 'Dalam Pengiriman'
    | 'Diterima'
    | 'Selesai'
    | 'Dibatalkan';
  payment_method: string;
  payment_reference: string;
  payment_status: string;
  paid_at: string | null;
  tracking_code: string;
  carrier_name: string;
  origin_location: string;
  destination_address: string;
  current_lat: number;
  current_lng: number;
  dest_lat: number;
  dest_lng: number;
  estimated_arrival: string;
  status_history_json: string;
  created_at: string;
  items: Array<{
    id: number;
    product_id: number;
    product_title: string;
    image_url: string;
    qr_token: string | null;
    quantity_kg: number;
    unit_price: number;
    subtotal: number;
  }>;
}

export interface TraceabilityData {
  qr_token: string;
  commodity_id: number;
  commodity_name: string;
  category: 'Pertanian' | 'Perikanan';
  commodity_type: string;
  harvest_date: string;
  origin_location: string;
  quality_status: string;
  owner_name: string;
  warehouse_name: string;
  warehouse_address: string;
  warehouse_city: string;
  entry_date: string;
  exit_date: string | null;
  stored_weight_kg: number;
  zone_label: string;
  storage_status: string;
  scan_count: number;
  image_url: string;
  inspections: Array<{
    quality_level: string;
    inspection_result: string;
    notes: string;
    checked_weight_kg: number;
    inspected_at: string;
  }>;
  telemetryHistory: Array<{
    ambient_temp_c: number;
    product_temp_c: number;
    humidity_pct: number;
    recorded_at: string;
  }>;
}

export type CommunityCategory =
  | 'Pengalaman Cold Storage'
  | 'Ajakan Sewa Bareng'
  | 'Tips Pascapanen'
  | 'Info Pasar & Logistik';

export interface CommunityPost {
  id: number;
  user_id: number;
  author_name: string;
  author_role: UserRole;
  warehouse_id: number | null;
  warehouse_name: string | null;
  warehouse_city: string | null;
  collective_group_id: number | null;
  collective_group_name: string | null;
  collective_current_kg: number | null;
  collective_target_kg: number | null;
  category: CommunityCategory;
  title: string;
  content: string;
  target_city: string;
  needed_kg: number | null;
  target_date: string | null;
  likes_count: number;
  reply_count: number;
  liked_by_me: number;
  created_at: string;
}

export interface CommunityReply {
  id: number;
  post_id: number;
  user_id: number;
  author_name: string;
  author_role: UserRole;
  content: string;
  created_at: string;
}

export interface ChatConversation {
  id: number;
  buyer_id: number;
  buyer_name: string;
  buyer_role: UserRole;
  seller_id: number;
  seller_name: string;
  seller_role: UserRole;
  product_id: number | null;
  product_title: string | null;
  product_image: string | null;
  product_price: number | null;
  order_id: number | null;
  order_number: string | null;
  order_status: string | null;
  subject: string;
  last_message: string | null;
  last_sender_id: number | null;
  unread_count: number;
  last_message_at: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender_name: string;
  sender_role: UserRole;
  message: string;
  is_read: number;
  created_at: string;
}

export interface StorageAgreement {
  id: number;
  agreement_code: string;
  booking_id: number;
  booking_code: string;
  booking_type: 'Individu' | 'Kolektif';
  booking_status: string;
  check_in_date: string;
  duration_days: number;
  booked_weight_kg: number;
  commodity_name: string;
  category: 'Pertanian' | 'Perikanan';
  warehouse_name: string;
  warehouse_city: string;
  producer_id: number;
  producer_name: string;
  producer_role: UserRole;
  manager_id: number;
  manager_name: string;
  agreed_weight_kg: number;
  initial_quality: 'Sangat Baik' | 'Baik' | 'Perlu Perhatian';
  target_temp_min: number;
  target_temp_max: number;
  target_humidity_pct: number;
  max_shrinkage_pct: number;
  agreed_rate_per_kg_day: number;
  handling_fee: number;
  sla_notes: string;
  producer_approved: number;
  producer_approved_at: string | null;
  manager_approved: number;
  manager_approved_at: string | null;
  status: 'Menunggu Persetujuan' | 'Disepakati Bersama' | 'Revisi Diminta' | 'Dibatalkan';
  last_proposed_by: number | null;
  revision_reason: string;
  created_at: string;
  updated_at: string;
}

export interface Voucher {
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
  claimed_by_me: number;
  used_by_me: number;
}

export interface WithdrawalSummary {
  grossEarned: number;
  pendingIncoming: number;
  totalWithdrawn: number;
  processingWithdrawal: number;
  availableBalance: number;
  minWithdrawal: number;
  adminFee: number;
  revenueSourceLabel: string;
}

export interface WithdrawalItem {
  id: number;
  withdrawal_code: string;
  user_id: number;
  amount: number;
  admin_fee: number;
  net_amount: number;
  method_type: 'Transfer Bank' | 'E-Wallet';
  destination_provider: string;
  account_number: string;
  account_holder_name: string;
  notes: string;
  status: 'Menunggu Verifikasi' | 'Diproses' | 'Berhasil' | 'Dibatalkan';
  created_at: string;
  processed_at: string | null;
}
