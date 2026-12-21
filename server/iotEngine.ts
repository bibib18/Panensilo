import { db } from './db.ts';

export interface TelemetryIngestInput {
  device_code: string;
  ambient_temp_c: number;
  product_temp_c: number;
  humidity_pct: number;
  door_open: boolean;
  power_watts: number;
  voltage_v?: number;
}

export interface IotDeviceRow {
  id: number;
  warehouse_id: number;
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
  last_contactor_switch: string;
  exhaust_fan_active: number;
  buzzer_active: number;
  door_open: number;
  door_opened_at: string | null;
  simulation_mode: number;
  connection_status: 'Normal' | 'Warning' | 'Critical' | 'Offline';
  last_heartbeat: string;
}

/**
 * Evaluates AKSI - MONITOR - AKSI rules:
 * 1. AKSI PERTAMA: Hysteresis cooling control + contactor cooldown protection.
 * 2. MONITOR: Persists SHT31, DS18B20, Reed Switch, PZEM-004T readings.
 * 3. AKSI KEDUA: Automatic protection (buzzer, exhaust fan, alert log, manager notification).
 */
export function processDeviceTelemetry(deviceId: number, reading: Omit<TelemetryIngestInput, 'device_code'>, forceDoorSeconds = 0) {
  const device = db.prepare('SELECT * FROM iot_devices WHERE id = ?').get(deviceId) as IotDeviceRow | undefined;
  if (!device) {
    throw new Error('Perangkat IoT tidak ditemukan.');
  }

  const warehouse = db.prepare('SELECT id, name, manager_id FROM warehouses WHERE id = ?').get(device.warehouse_id) as {
    id: number;
    name: string;
    manager_id: number;
  };

  let coolingActive = device.cooling_active === 1;
  let contactorLocked = false;
  let exhaustFanActive = device.exhaust_fan_active === 1;
  let buzzerActive = false;
  let nextStatus: 'Normal' | 'Warning' | 'Critical' | 'Offline' = 'Normal';

  // Contactor protection: prevent rapid compressor switching (< 15 seconds between toggles)
  const lastSwitchMs = new Date(device.last_contactor_switch.replace(' ', 'T') + 'Z').getTime();
  const secondsSinceSwitch = Math.max(0, (Date.now() - lastSwitchMs) / 1000);
  const canSwitchContactor = Number.isNaN(lastSwitchMs) || secondsSinceSwitch >= 15;

  // AKSI PERTAMA: Hysteresis Automatic Cooling Control
  const upperTrigger = device.target_temp_max + device.hysteresis_delta;
  const lowerTrigger = device.target_temp_min;

  let switched = false;
  if (!coolingActive && reading.ambient_temp_c >= upperTrigger) {
    if (canSwitchContactor) {
      coolingActive = true;
      switched = true;
    } else {
      contactorLocked = true;
    }
  } else if (coolingActive && reading.ambient_temp_c <= lowerTrigger) {
    if (canSwitchContactor) {
      coolingActive = false;
      switched = true;
    } else {
      contactorLocked = true;
    }
  }

  // Humidity regulation via exhaust fan
  if (reading.humidity_pct > device.target_humidity_max) {
    exhaustFanActive = true;
  } else if (reading.humidity_pct <= device.target_humidity_max - 3) {
    exhaustFanActive = false;
  }

  // Door open duration tracking
  let doorOpenedAt = device.door_opened_at;
  if (reading.door_open) {
    if (!doorOpenedAt) {
      doorOpenedAt = new Date().toISOString();
    }
  } else {
    doorOpenedAt = null;
  }

  const doorOpenDurationSec =
    forceDoorSeconds > 0
      ? forceDoorSeconds
      : doorOpenedAt
      ? (Date.now() - new Date(doorOpenedAt).getTime()) / 1000
      : 0;

  // AKSI KEDUA: Automatic Protection & Alert
  const tempOverCritical = reading.ambient_temp_c >= device.target_temp_max + 4.0;
  const tempWarning = reading.ambient_temp_c > device.target_temp_max && !tempOverCritical;
  const doorOpenTooLong = reading.door_open && doorOpenDurationSec >= 120;

  const alertsToCreate: Array<{ severity: 'Warning' | 'Critical'; type: string; message: string; action: string }> = [];

  if (tempOverCritical) {
    nextStatus = 'Critical';
    buzzerActive = true;
    if (canSwitchContactor && !coolingActive) {
      coolingActive = true;
      switched = true;
    }
    alertsToCreate.push({
      severity: 'Critical',
      type: 'Lonjakan Suhu Kritis',
      message: `Suhu udara ${reading.ambient_temp_c.toFixed(1)}°C melampaui ambang batas aman (${device.target_temp_max}°C) pada ${device.device_name}.`,
      action: 'Contactor pendingin diaktifkan penuh, buzzer alarm menyala, notifikasi dikirim ke pengelola gudang.',
    });
  } else if (doorOpenTooLong) {
    nextStatus = 'Warning';
    buzzerActive = true;
    alertsToCreate.push({
      severity: 'Warning',
      type: 'Pintu Gudang Terbuka Terlalu Lama',
      message: `Reed switch mendeteksi pintu terbuka selama ${Math.round(doorOpenDurationSec)} detik di ${device.device_name}.`,
      action: 'Buzzer peringatan diaktifkan dan pengelola gudang diminta segera menutup pintu ruang pendingin.',
    });
  } else if (tempWarning || reading.humidity_pct > device.target_humidity_max + 3) {
    nextStatus = 'Warning';
    alertsToCreate.push({
      severity: 'Warning',
      type: tempWarning ? 'Suhu Di Atas Target Ideal' : 'Kelembapan Tinggi',
      message: tempWarning
        ? `Suhu ruang ${reading.ambient_temp_c.toFixed(1)}°C di atas batas atas ${device.target_temp_max}°C.`
        : `Kelembapan SHT31 ${reading.humidity_pct.toFixed(1)}% melampaui batas ideal ${device.target_humidity_max}%.`,
      action: tempWarning
        ? 'Hysteresis controller mengaktifkan siklus pendinginan tambahan.'
        : 'Exhaust fan sirkulasi udara diaktifkan untuk menstabilkan kelembapan.',
    });
  }

  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Persist reading (MONITOR)
  db.prepare(`
    INSERT INTO iot_sensor_readings (device_id, ambient_temp_c, product_temp_c, humidity_pct, door_open, power_watts, voltage_v, cooling_active, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    device.id,
    Number(reading.ambient_temp_c.toFixed(1)),
    Number(reading.product_temp_c.toFixed(1)),
    Number(reading.humidity_pct.toFixed(1)),
    reading.door_open ? 1 : 0,
    Math.round(reading.power_watts),
    Number((reading.voltage_v ?? 220.5).toFixed(1)),
    coolingActive ? 1 : 0,
    nowIso
  );

  // Update device state
  db.prepare(`
    UPDATE iot_devices
    SET cooling_active = ?,
        contactor_locked = ?,
        last_contactor_switch = CASE WHEN ? = 1 THEN ? ELSE last_contactor_switch END,
        exhaust_fan_active = ?,
        buzzer_active = ?,
        door_open = ?,
        door_opened_at = ?,
        connection_status = ?,
        last_heartbeat = ?
    WHERE id = ?
  `).run(
    coolingActive ? 1 : 0,
    contactorLocked ? 1 : 0,
    switched ? 1 : 0,
    nowIso,
    exhaustFanActive ? 1 : 0,
    buzzerActive ? 1 : 0,
    reading.door_open ? 1 : 0,
    doorOpenedAt,
    nextStatus,
    nowIso,
    device.id
  );

  // Insert alerts + notifications
  const insertAlert = db.prepare(`
    INSERT INTO iot_alerts (device_id, warehouse_id, severity, alert_type, message, corrective_action, resolved, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type)
    VALUES (?, ?, ?, 'iot')
  `);

  for (const a of alertsToCreate) {
    insertAlert.run(device.id, warehouse.id, a.severity, a.type, a.message, a.action, nowIso);
    insertNotif.run(warehouse.manager_id, `${a.severity}: ${a.type} (${warehouse.name})`, `${a.message} Tindakan: ${a.action}`);
  }

  return {
    device_id: device.id,
    device_code: device.device_code,
    mqtt_topic: device.mqtt_topic,
    status: nextStatus,
    cooling_active: coolingActive,
    contactor_locked: contactorLocked,
    exhaust_fan_active: exhaustFanActive,
    buzzer_active: buzzerActive,
    reading: {
      ...reading,
      recorded_at: nowIso,
    },
    alerts_triggered: alertsToCreate,
  };
}

export function simulateScenario(deviceId: number, scenario: 'normal' | 'suhu_naik' | 'pintu_terbuka' | 'offline' | 'auto_tick') {
  const device = db.prepare('SELECT * FROM iot_devices WHERE id = ?').get(deviceId) as IotDeviceRow | undefined;
  if (!device) {
    throw new Error('Perangkat IoT tidak ditemukan.');
  }

  const latest = db
    .prepare('SELECT * FROM iot_sensor_readings WHERE device_id = ? ORDER BY id DESC LIMIT 1')
    .get(deviceId) as { ambient_temp_c: number; product_temp_c: number; humidity_pct: number; power_watts: number } | undefined;

  if (scenario === 'offline') {
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    db.prepare(`UPDATE iot_devices SET connection_status = 'Offline', buzzer_active = 1 WHERE id = ?`).run(deviceId);
    const wh = db.prepare('SELECT name, manager_id FROM warehouses WHERE id = ?').get(device.warehouse_id) as { name: string; manager_id: number };
    db.prepare(`
      INSERT INTO iot_alerts (device_id, warehouse_id, severity, alert_type, message, corrective_action, resolved, created_at)
      VALUES (?, ?, 'Offline', 'Koneksi ESP32 Terputus', ?, ?, 0, ?)
    `).run(
      deviceId,
      device.warehouse_id,
      `Perangkat ${device.device_code} (${device.device_name}) tidak mengirim heartbeat MQTT.`,
      'Periksa catu daya ESP32, koneksi WiFi/MQTT broker, dan aktifkan pendingin cadangan manual bila perlu.',
      nowIso
    );
    db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'iot')`).run(
      wh.manager_id,
      `Offline: ${device.device_code} (${wh.name})`,
      `Heartbeat MQTT terhenti. Segera periksa panel kontrol gudang.`
    );
    return { device_id: deviceId, status: 'Offline', message: 'Simulasi perangkat offline dijalankan.' };
  }

  const midTemp = (device.target_temp_min + device.target_temp_max) / 2;
  const midHum = (device.target_humidity_min + device.target_humidity_max) / 2;

  if (scenario === 'normal') {
    return processDeviceTelemetry(deviceId, {
      ambient_temp_c: Number((midTemp + (Math.random() * 0.6 - 0.3)).toFixed(1)),
      product_temp_c: Number((midTemp + 0.2).toFixed(1)),
      humidity_pct: Number((midHum + (Math.random() * 1.5 - 0.7)).toFixed(1)),
      door_open: false,
      power_watts: device.target_temp_min < 0 ? 2580 : 1380,
      voltage_v: 221.0,
    });
  }

  if (scenario === 'suhu_naik') {
    const spikeTemp = Number((device.target_temp_max + 4.8).toFixed(1));
    return processDeviceTelemetry(deviceId, {
      ambient_temp_c: spikeTemp,
      product_temp_c: Number((spikeTemp - 0.9).toFixed(1)),
      humidity_pct: Number((device.target_humidity_max + 4.0).toFixed(1)),
      door_open: false,
      power_watts: device.target_temp_min < 0 ? 3120 : 1890,
      voltage_v: 218.4,
    });
  }

  if (scenario === 'pintu_terbuka') {
    const warmTemp = Number((device.target_temp_max + 2.1).toFixed(1));
    return processDeviceTelemetry(
      deviceId,
      {
        ambient_temp_c: warmTemp,
        product_temp_c: Number((device.target_temp_max + 0.4).toFixed(1)),
        humidity_pct: Number((device.target_humidity_max + 2.5).toFixed(1)),
        door_open: true,
        power_watts: device.target_temp_min < 0 ? 2950 : 1680,
        voltage_v: 219.6,
      },
      180 // Simulates 180 seconds open door
    );
  }

  // auto_tick: natural thermal drift depending on cooling_active
  const baseTemp = latest?.ambient_temp_c ?? midTemp;
  const baseProd = latest?.product_temp_c ?? midTemp;
  const baseHum = latest?.humidity_pct ?? midHum;
  const delta = device.cooling_active ? -0.6 : 0.7;
  const nextTemp = Number((baseTemp + delta + (Math.random() * 0.4 - 0.2)).toFixed(1));
  const nextProd = Number((baseProd + delta * 0.5).toFixed(1));
  const nextHum = Number(Math.min(96, Math.max(55, baseHum + (Math.random() * 1.4 - 0.7))).toFixed(1));
  const watts = device.cooling_active ? (device.target_temp_min < 0 ? 2640 : 1440) : 185;

  return processDeviceTelemetry(deviceId, {
    ambient_temp_c: nextTemp,
    product_temp_c: nextProd,
    humidity_pct: nextHum,
    door_open: device.door_open === 1,
    power_watts: watts,
    voltage_v: 220.8,
  });
}
