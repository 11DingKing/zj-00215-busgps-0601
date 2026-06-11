const db = require("../db/database");
const { haversineDistance } = require("../utils/geo");
const alarmService = require("./alarmService");

function reportTrajectory(vehicleId, data) {
  const timestamp = data.timestamp || new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO trajectories 
    (vehicle_id, latitude, longitude, speed, heading, timestamp, gps_signal, camera_online)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    vehicleId,
    data.latitude,
    data.longitude,
    data.speed || 0,
    data.heading || 0,
    timestamp,
    data.gps_signal !== undefined ? data.gps_signal : 1,
    data.camera_online !== undefined ? data.camera_online : 1,
  );

  updateVehicleStatus(vehicleId, data, timestamp);

  const trajectory = {
    vehicle_id: vehicleId,
    latitude: data.latitude,
    longitude: data.longitude,
    speed: data.speed || 0,
    heading: data.heading || 0,
    timestamp: timestamp,
    gps_signal: data.gps_signal !== undefined ? data.gps_signal : 1,
    camera_online: data.camera_online !== undefined ? data.camera_online : 1,
  };

  const alarms = alarmService.processAlarmsFromTrajectory(
    vehicleId,
    trajectory,
  );

  if (data.camera_online === 0) {
    const existingAlarm = db
      .prepare(
        `
      SELECT id FROM alarms 
      WHERE vehicle_id = ? AND alarm_type = 'camera_offline' AND status = 'pending'
    `,
      )
      .get(vehicleId);

    if (!existingAlarm) {
      alarmService.createAlarm({
        vehicle_id: vehicleId,
        alarm_type: "camera_offline",
        alarm_level: "serious",
        title: "车载摄像头离线",
        description: "车载摄像头信号中断，请检查设备",
        latitude: data.latitude,
        longitude: data.longitude,
        trigger_time: timestamp,
      });
    }
  }

  return { success: true, alarms: alarms.length };
}

function updateVehicleStatus(vehicleId, data, timestamp) {
  const existing = db
    .prepare("SELECT vehicle_id FROM vehicle_status WHERE vehicle_id = ?")
    .get(vehicleId);

  if (existing) {
    db.prepare(
      `
      UPDATE vehicle_status 
      SET last_latitude = ?, last_longitude = ?, last_speed = ?, last_heading = ?,
          last_gps_signal = ?, last_camera_online = ?, last_update = ?, online = 1
      WHERE vehicle_id = ?
    `,
    ).run(
      data.latitude,
      data.longitude,
      data.speed || 0,
      data.heading || 0,
      data.gps_signal !== undefined ? data.gps_signal : 1,
      data.camera_online !== undefined ? data.camera_online : 1,
      timestamp,
      vehicleId,
    );
  } else {
    db.prepare(
      `
      INSERT INTO vehicle_status 
      (vehicle_id, last_latitude, last_longitude, last_speed, last_heading,
       last_gps_signal, last_camera_online, last_update, online)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `,
    ).run(
      vehicleId,
      data.latitude,
      data.longitude,
      data.speed || 0,
      data.heading || 0,
      data.gps_signal !== undefined ? data.gps_signal : 1,
      data.camera_online !== undefined ? data.camera_online : 1,
      timestamp,
    );
  }

  updateNextStop(vehicleId, data.latitude, data.longitude);
}

function updateNextStop(vehicleId, lat, lng) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle || !vehicle.route_id) return;

  const routeStops = db
    .prepare(
      `
    SELECT rs.*, s.stop_name, s.latitude, s.longitude
    FROM route_stops rs
    JOIN stops s ON rs.stop_id = s.id
    WHERE rs.route_id = ?
    ORDER BY rs.stop_order
  `,
    )
    .all(vehicle.route_id);

  if (routeStops.length === 0) return;

  let minDistance = Infinity;
  let nearestStopIndex = 0;

  for (let i = 0; i < routeStops.length; i++) {
    const dist = haversineDistance(
      lat,
      lng,
      routeStops[i].latitude,
      routeStops[i].longitude,
    );
    if (dist < minDistance) {
      minDistance = dist;
      nearestStopIndex = i;
    }
  }

  const currentStatus = db
    .prepare("SELECT * FROM vehicle_status WHERE vehicle_id = ?")
    .get(vehicleId);
  const lastStopId = currentStatus ? currentStatus.last_stop_id : null;

  if (minDistance < 30) {
    const nextIndex = Math.min(nearestStopIndex + 1, routeStops.length - 1);
    const nextStop = routeStops[nextIndex];
    const currentStop = routeStops[nearestStopIndex];

    db.prepare(
      `
      UPDATE vehicle_status 
      SET last_stop_id = ?, next_stop_id = ?
      WHERE vehicle_id = ?
    `,
    ).run(currentStop.stop_id, nextStop.stop_id, vehicleId);
  }
}

function getVehicleTrajectory(vehicleId, startTime, endTime) {
  let query = "SELECT * FROM trajectories WHERE vehicle_id = ?";
  const params = [vehicleId];

  if (startTime) {
    query += " AND timestamp >= ?";
    params.push(startTime);
  }
  if (endTime) {
    query += " AND timestamp <= ?";
    params.push(endTime);
  }

  query += " ORDER BY timestamp ASC";

  return db.prepare(query).all(...params);
}

function getLatestTrajectories() {
  return db
    .prepare(
      `
    SELECT vs.*, v.plate_no, v.route_id, r.route_name
    FROM vehicle_status vs
    JOIN vehicles v ON vs.vehicle_id = v.id
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.status = 'active'
  `,
    )
    .all();
}

function getVehicleLatestPosition(vehicleId) {
  return db
    .prepare(
      `
    SELECT vs.*, v.plate_no, v.route_id, r.route_name
    FROM vehicle_status vs
    JOIN vehicles v ON vs.vehicle_id = v.id
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE vs.vehicle_id = ?
  `,
    )
    .get(vehicleId);
}

module.exports = {
  reportTrajectory,
  getVehicleTrajectory,
  getLatestTrajectories,
  getVehicleLatestPosition,
  updateVehicleStatus,
};
