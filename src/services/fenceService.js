const db = require("../db/database");
const {
  isPointInPolygon,
  isPointInCircle,
  isTimeInPeriod,
} = require("../utils/geo");

function getFences(options = {}) {
  const { routeId, enabled, page = 1, pageSize = 20 } = options;

  let countQuery = "SELECT COUNT(*) as total FROM electronic_fences WHERE 1=1";
  let dataQuery = `
    SELECT ef.*, r.route_name, r.route_code
    FROM electronic_fences ef
    LEFT JOIN routes r ON ef.route_id = r.id
    WHERE 1=1
  `;
  const params = [];
  const countParams = [];

  if (routeId !== undefined) {
    dataQuery += " AND ef.route_id = ?";
    countQuery += " AND route_id = ?";
    params.push(routeId);
    countParams.push(routeId);
  }

  if (enabled !== undefined) {
    dataQuery += " AND ef.enabled = ?";
    countQuery += " AND enabled = ?";
    params.push(enabled ? 1 : 0);
    countParams.push(enabled ? 1 : 0);
  }

  dataQuery += " ORDER BY ef.id DESC LIMIT ? OFFSET ?";
  params.push(pageSize, (page - 1) * pageSize);

  const total = db.prepare(countQuery).get(...countParams).total;
  const list = db
    .prepare(dataQuery)
    .all(...params)
    .map(parseFenceCoordinates);

  return {
    list,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

function getFenceById(fenceId) {
  const fence = db
    .prepare(
      `
    SELECT ef.*, r.route_name, r.route_code
    FROM electronic_fences ef
    LEFT JOIN routes r ON ef.route_id = r.id
    WHERE ef.id = ?
  `,
    )
    .get(fenceId);
  return fence ? parseFenceCoordinates(fence) : null;
}

function getFencesByRoute(routeId) {
  const fences = db
    .prepare(
      `
    SELECT * FROM electronic_fences 
    WHERE route_id = ? AND enabled = 1
    ORDER BY id ASC
  `,
    )
    .all(routeId);
  return fences.map(parseFenceCoordinates);
}

function getAllEnabledFences() {
  const fences = db
    .prepare("SELECT * FROM electronic_fences WHERE enabled = 1")
    .all();
  return fences.map(parseFenceCoordinates);
}

function parseFenceCoordinates(fence) {
  if (!fence) return null;
  try {
    return {
      ...fence,
      coordinates: JSON.parse(fence.coordinates),
    };
  } catch (e) {
    return fence;
  }
}

function createFence(data) {
  const coordinates =
    typeof data.coordinates === "string"
      ? data.coordinates
      : JSON.stringify(data.coordinates);

  const stmt = db.prepare(`
    INSERT INTO electronic_fences 
    (route_id, fence_name, fence_type, coordinates, radius, enabled, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    data.route_id || null,
    data.fence_name,
    data.fence_type || "forbidden",
    coordinates,
    data.radius || null,
    data.enabled !== undefined ? (data.enabled ? 1 : 0) : 1,
    data.description || null,
  );

  return getFenceById(result.lastInsertRowid);
}

function updateFence(fenceId, data) {
  const fields = [];
  const params = [];

  if (data.route_id !== undefined) {
    fields.push("route_id = ?");
    params.push(data.route_id);
  }
  if (data.fence_name !== undefined) {
    fields.push("fence_name = ?");
    params.push(data.fence_name);
  }
  if (data.fence_type !== undefined) {
    fields.push("fence_type = ?");
    params.push(data.fence_type);
  }
  if (data.coordinates !== undefined) {
    fields.push("coordinates = ?");
    params.push(
      typeof data.coordinates === "string"
        ? data.coordinates
        : JSON.stringify(data.coordinates),
    );
  }
  if (data.radius !== undefined) {
    fields.push("radius = ?");
    params.push(data.radius);
  }
  if (data.enabled !== undefined) {
    fields.push("enabled = ?");
    params.push(data.enabled ? 1 : 0);
  }
  if (data.description !== undefined) {
    fields.push("description = ?");
    params.push(data.description);
  }

  if (fields.length === 0) {
    return getFenceById(fenceId);
  }

  params.push(fenceId);
  db.prepare(
    `UPDATE electronic_fences SET ${fields.join(", ")} WHERE id = ?`,
  ).run(...params);

  return getFenceById(fenceId);
}

function deleteFence(fenceId) {
  const result = db
    .prepare("DELETE FROM electronic_fences WHERE id = ?")
    .run(fenceId);
  return result.changes > 0;
}

function checkPointInFence(lat, lng, fence) {
  if (fence.fence_type === "circle" && fence.radius) {
    const center = fence.coordinates[0] || fence.coordinates;
    return isPointInCircle(
      lat,
      lng,
      center.latitude,
      center.longitude,
      fence.radius,
    );
  }

  return isPointInPolygon(lat, lng, fence.coordinates);
}

function getVehicleFenceState(vehicleId, fenceId) {
  return db
    .prepare(
      "SELECT * FROM vehicle_fence_states WHERE vehicle_id = ? AND fence_id = ?",
    )
    .get(vehicleId, fenceId);
}

function setVehicleFenceState(vehicleId, fenceId, isInside, timestamp) {
  const existing = db
    .prepare(
      "SELECT * FROM vehicle_fence_states WHERE vehicle_id = ? AND fence_id = ?",
    )
    .get(vehicleId, fenceId);

  if (existing) {
    db.prepare(
      `
      UPDATE vehicle_fence_states 
      SET is_inside = ?, last_checked = ? 
      WHERE vehicle_id = ? AND fence_id = ?
    `,
    ).run(isInside ? 1 : 0, timestamp, vehicleId, fenceId);
  } else {
    db.prepare(
      `
      INSERT INTO vehicle_fence_states 
      (vehicle_id, fence_id, is_inside, last_checked)
      VALUES (?, ?, ?, ?)
    `,
    ).run(vehicleId, fenceId, isInside ? 1 : 0, timestamp);
  }
}

function getTimePeriods(options = {}) {
  const { routeId, enabled, page = 1, pageSize = 20 } = options;

  let countQuery =
    "SELECT COUNT(*) as total FROM restricted_time_periods WHERE 1=1";
  let dataQuery = `
    SELECT rtp.*, r.route_name, r.route_code
    FROM restricted_time_periods rtp
    LEFT JOIN routes r ON rtp.route_id = r.id
    WHERE 1=1
  `;
  const params = [];
  const countParams = [];

  if (routeId !== undefined) {
    dataQuery += " AND rtp.route_id = ?";
    countQuery += " AND route_id = ?";
    params.push(routeId);
    countParams.push(routeId);
  }

  if (enabled !== undefined) {
    dataQuery += " AND rtp.enabled = ?";
    countQuery += " AND enabled = ?";
    params.push(enabled ? 1 : 0);
    countParams.push(enabled ? 1 : 0);
  }

  dataQuery += " ORDER BY rtp.id DESC LIMIT ? OFFSET ?";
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

function getTimePeriodById(periodId) {
  return db
    .prepare(
      `
    SELECT rtp.*, r.route_name, r.route_code
    FROM restricted_time_periods rtp
    LEFT JOIN routes r ON rtp.route_id = r.id
    WHERE rtp.id = ?
  `,
    )
    .get(periodId);
}

function getTimePeriodsByRoute(routeId) {
  return db
    .prepare(
      `
    SELECT * FROM restricted_time_periods 
    WHERE route_id = ? AND enabled = 1
    ORDER BY id ASC
  `,
    )
    .all(routeId);
}

function getAllEnabledTimePeriods() {
  return db
    .prepare("SELECT * FROM restricted_time_periods WHERE enabled = 1")
    .all();
}

function createTimePeriod(data) {
  const stmt = db.prepare(`
    INSERT INTO restricted_time_periods 
    (route_id, period_name, start_time, end_time, days_of_week, enabled, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    data.route_id || null,
    data.period_name,
    data.start_time,
    data.end_time,
    data.days_of_week || "0,1,2,3,4,5,6",
    data.enabled !== undefined ? (data.enabled ? 1 : 0) : 1,
    data.description || null,
  );

  return getTimePeriodById(result.lastInsertRowid);
}

function updateTimePeriod(periodId, data) {
  const fields = [];
  const params = [];

  if (data.route_id !== undefined) {
    fields.push("route_id = ?");
    params.push(data.route_id);
  }
  if (data.period_name !== undefined) {
    fields.push("period_name = ?");
    params.push(data.period_name);
  }
  if (data.start_time !== undefined) {
    fields.push("start_time = ?");
    params.push(data.start_time);
  }
  if (data.end_time !== undefined) {
    fields.push("end_time = ?");
    params.push(data.end_time);
  }
  if (data.days_of_week !== undefined) {
    fields.push("days_of_week = ?");
    params.push(data.days_of_week);
  }
  if (data.enabled !== undefined) {
    fields.push("enabled = ?");
    params.push(data.enabled ? 1 : 0);
  }
  if (data.description !== undefined) {
    fields.push("description = ?");
    params.push(data.description);
  }

  if (fields.length === 0) {
    return getTimePeriodById(periodId);
  }

  params.push(periodId);
  db.prepare(
    `UPDATE restricted_time_periods SET ${fields.join(", ")} WHERE id = ?`,
  ).run(...params);

  return getTimePeriodById(periodId);
}

function deleteTimePeriod(periodId) {
  const result = db
    .prepare("DELETE FROM restricted_time_periods WHERE id = ?")
    .run(periodId);
  return result.changes > 0;
}

function isVehicleInRestrictedTime(vehicleId, timestamp) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle || !vehicle.route_id) return { inPeriod: false, period: null };

  const periods = getTimePeriodsByRoute(vehicle.route_id);

  for (const period of periods) {
    if (
      isTimeInPeriod(
        timestamp,
        period.start_time,
        period.end_time,
        period.days_of_week,
      )
    ) {
      return { inPeriod: true, period };
    }
  }

  return { inPeriod: false, period: null };
}

module.exports = {
  getFences,
  getFenceById,
  getFencesByRoute,
  getAllEnabledFences,
  createFence,
  updateFence,
  deleteFence,
  checkPointInFence,
  getVehicleFenceState,
  setVehicleFenceState,
  getTimePeriods,
  getTimePeriodById,
  getTimePeriodsByRoute,
  getAllEnabledTimePeriods,
  createTimePeriod,
  updateTimePeriod,
  deleteTimePeriod,
  isVehicleInRestrictedTime,
};
