const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dataDir = path.join(__dirname, "..", "..", "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "busgps.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plate_no TEXT NOT NULL UNIQUE,
      driver_name TEXT,
      driver_phone TEXT,
      route_id INTEGER,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (route_id) REFERENCES routes(id)
    );

    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_name TEXT NOT NULL,
      route_code TEXT NOT NULL UNIQUE,
      start_stop TEXT NOT NULL,
      end_stop TEXT NOT NULL,
      speed_limit REAL DEFAULT 60,
      total_distance REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stop_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS route_stops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER NOT NULL,
      stop_id INTEGER NOT NULL,
      stop_order INTEGER NOT NULL,
      scheduled_arrival_offset INTEGER DEFAULT 0,
      FOREIGN KEY (route_id) REFERENCES routes(id),
      FOREIGN KEY (stop_id) REFERENCES stops(id),
      UNIQUE(route_id, stop_order)
    );

    CREATE TABLE IF NOT EXISTS route_path_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER NOT NULL,
      point_order INTEGER NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      FOREIGN KEY (route_id) REFERENCES routes(id)
    );

    CREATE TABLE IF NOT EXISTS trajectories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      speed REAL DEFAULT 0,
      heading REAL DEFAULT 0,
      timestamp DATETIME NOT NULL,
      gps_signal INTEGER DEFAULT 1,
      camera_online INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
    );

    CREATE INDEX IF NOT EXISTS idx_trajectories_vehicle_time ON trajectories(vehicle_id, timestamp);

    CREATE TABLE IF NOT EXISTS alarms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL,
      alarm_type TEXT NOT NULL,
      alarm_level TEXT NOT NULL DEFAULT 'normal',
      title TEXT NOT NULL,
      description TEXT,
      latitude REAL,
      longitude REAL,
      speed REAL,
      speed_limit REAL,
      deviation_distance REAL,
      stop_id INTEGER,
      stop_name TEXT,
      late_minutes REAL,
      trigger_time DATETIME NOT NULL,
      status TEXT DEFAULT 'pending',
      ticket_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id)
    );

    CREATE INDEX IF NOT EXISTS idx_alarms_vehicle_time ON alarms(vehicle_id, trigger_time);
    CREATE INDEX IF NOT EXISTS idx_alarms_status ON alarms(status);

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alarm_id INTEGER NOT NULL,
      vehicle_id INTEGER NOT NULL,
      alarm_type TEXT NOT NULL,
      alarm_level TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      handler_name TEXT,
      handle_result TEXT,
      handle_time DATETIME,
      escalated INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      closed_at DATETIME,
      FOREIGN KEY (alarm_id) REFERENCES alarms(id),
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_vehicle ON tickets(vehicle_id);

    CREATE TABLE IF NOT EXISTS vehicle_status (
      vehicle_id INTEGER PRIMARY KEY,
      last_latitude REAL,
      last_longitude REAL,
      last_speed REAL,
      last_heading REAL,
      last_gps_signal INTEGER DEFAULT 1,
      last_camera_online INTEGER DEFAULT 1,
      last_update DATETIME,
      online INTEGER DEFAULT 1,
      current_route_id INTEGER,
      next_stop_id INTEGER,
      last_stop_id INTEGER,
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
    );
  `);
}

initDb();

module.exports = db;
