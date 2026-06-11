const db = require("../db/database");

function getVehicles(options = {}) {
  const { status, routeId, page = 1, pageSize = 20 } = options;

  let countQuery = "SELECT COUNT(*) as total FROM vehicles WHERE 1=1";
  let dataQuery = `
    SELECT v.*, r.route_name, r.route_code
    FROM vehicles v
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE 1=1
  `;
  const params = [];
  const countParams = [];

  if (status) {
    dataQuery += " AND v.status = ?";
    countQuery += " AND status = ?";
    params.push(status);
    countParams.push(status);
  }

  if (routeId) {
    dataQuery += " AND v.route_id = ?";
    countQuery += " AND route_id = ?";
    params.push(routeId);
    countParams.push(routeId);
  }

  dataQuery += " ORDER BY v.id ASC LIMIT ? OFFSET ?";
  params.push(pageSize, (page - 1) * pageSize);

  const total = db.prepare(countQuery).get(...countParams).total;
  const list = db.prepare(dataQuery).all(...params);

  return {
    list,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

function getVehicleById(vehicleId) {
  return db
    .prepare(
      `
    SELECT v.*, r.route_name, r.route_code, r.speed_limit
    FROM vehicles v
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.id = ?
  `,
    )
    .get(vehicleId);
}

function getVehicleByPlateNo(plateNo) {
  return db
    .prepare(
      `
    SELECT v.*, r.route_name, r.route_code
    FROM vehicles v
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.plate_no = ?
  `,
    )
    .get(plateNo);
}

function createVehicle(data) {
  const stmt = db.prepare(`
    INSERT INTO vehicles (plate_no, driver_name, driver_phone, route_id, status)
    VALUES (?, ?, ?, ?, 'active')
  `);

  const result = stmt.run(
    data.plate_no,
    data.driver_name || null,
    data.driver_phone || null,
    data.route_id || null,
  );

  return getVehicleById(result.lastInsertRowid);
}

function updateVehicle(vehicleId, data) {
  const fields = [];
  const params = [];

  if (data.driver_name !== undefined) {
    fields.push("driver_name = ?");
    params.push(data.driver_name);
  }
  if (data.driver_phone !== undefined) {
    fields.push("driver_phone = ?");
    params.push(data.driver_phone);
  }
  if (data.route_id !== undefined) {
    fields.push("route_id = ?");
    params.push(data.route_id);
  }
  if (data.status !== undefined) {
    fields.push("status = ?");
    params.push(data.status);
  }

  if (fields.length === 0) {
    return getVehicleById(vehicleId);
  }

  params.push(vehicleId);

  db.prepare(`UPDATE vehicles SET ${fields.join(", ")} WHERE id = ?`).run(
    ...params,
  );

  return getVehicleById(vehicleId);
}

function getRoutes() {
  return db.prepare("SELECT * FROM routes ORDER BY id ASC").all();
}

function getRouteById(routeId) {
  return db.prepare("SELECT * FROM routes WHERE id = ?").get(routeId);
}

function getRouteWithStops(routeId) {
  const route = getRouteById(routeId);
  if (!route) return null;

  const stops = db
    .prepare(
      `
    SELECT rs.*, s.stop_name, s.latitude, s.longitude
    FROM route_stops rs
    JOIN stops s ON rs.stop_id = s.id
    WHERE rs.route_id = ?
    ORDER BY rs.stop_order ASC
  `,
    )
    .all(routeId);

  const pathPoints = db
    .prepare(
      `
    SELECT * FROM route_path_points 
    WHERE route_id = ? 
    ORDER BY point_order ASC
  `,
    )
    .all(routeId);

  return {
    ...route,
    stops,
    path_points: pathPoints,
  };
}

function createRoute(data) {
  const stmt = db.prepare(`
    INSERT INTO routes (route_name, route_code, start_stop, end_stop, speed_limit, total_distance)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    data.route_name,
    data.route_code,
    data.start_stop,
    data.end_stop,
    data.speed_limit || 60,
    data.total_distance || 0,
  );

  return getRouteById(result.lastInsertRowid);
}

function getStops() {
  return db.prepare("SELECT * FROM stops ORDER BY id ASC").all();
}

function getStopById(stopId) {
  return db.prepare("SELECT * FROM stops WHERE id = ?").get(stopId);
}

function createStop(data) {
  const stmt = db.prepare(`
    INSERT INTO stops (stop_name, latitude, longitude)
    VALUES (?, ?, ?)
  `);

  const result = stmt.run(data.stop_name, data.latitude, data.longitude);

  return getStopById(result.lastInsertRowid);
}

function addStopToRoute(routeId, stopId, stopOrder, scheduledArrivalOffset) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO route_stops (route_id, stop_id, stop_order, scheduled_arrival_offset)
    VALUES (?, ?, ?, ?)
  `);

  stmt.run(routeId, stopId, stopOrder, scheduledArrivalOffset || 0);

  return getRouteWithStops(routeId);
}

function addRoutePathPoint(routeId, pointOrder, latitude, longitude) {
  const stmt = db.prepare(`
    INSERT INTO route_path_points (route_id, point_order, latitude, longitude)
    VALUES (?, ?, ?, ?)
  `);

  const result = stmt.run(routeId, pointOrder, latitude, longitude);

  return result.lastInsertRowid;
}

module.exports = {
  getVehicles,
  getVehicleById,
  getVehicleByPlateNo,
  createVehicle,
  updateVehicle,
  getRoutes,
  getRouteById,
  getRouteWithStops,
  createRoute,
  getStops,
  getStopById,
  createStop,
  addStopToRoute,
  addRoutePathPoint,
};
