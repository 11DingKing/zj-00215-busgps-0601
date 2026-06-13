const db = require("../db/database");

function createStaff(data) {
  const stmt = db.prepare(`
    INSERT INTO duty_staff (staff_name, phone, email, role, status)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.staff_name,
    data.phone || null,
    data.email || null,
    data.role || "dispatcher",
    data.status !== undefined ? data.status : 1,
  );
  return getStaffById(result.lastInsertRowid);
}

function getStaffById(staffId) {
  return db.prepare("SELECT * FROM duty_staff WHERE id = ?").get(staffId);
}

function getAllStaff(options = {}) {
  const { status } = options;
  let query = "SELECT * FROM duty_staff WHERE 1=1";
  const params = [];
  if (status !== undefined) {
    query += " AND status = ?";
    params.push(status);
  }
  query += " ORDER BY id ASC";
  return db.prepare(query).all(...params);
}

function updateStaff(staffId, data) {
  const fields = [];
  const params = [];
  if (data.staff_name !== undefined) {
    fields.push("staff_name = ?");
    params.push(data.staff_name);
  }
  if (data.phone !== undefined) {
    fields.push("phone = ?");
    params.push(data.phone);
  }
  if (data.email !== undefined) {
    fields.push("email = ?");
    params.push(data.email);
  }
  if (data.role !== undefined) {
    fields.push("role = ?");
    params.push(data.role);
  }
  if (data.status !== undefined) {
    fields.push("status = ?");
    params.push(data.status);
  }
  if (fields.length === 0) return getStaffById(staffId);
  params.push(staffId);
  db.prepare(`UPDATE duty_staff SET ${fields.join(", ")} WHERE id = ?`).run(
    ...params,
  );
  return getStaffById(staffId);
}

function deleteStaff(staffId) {
  db.prepare("DELETE FROM duty_staff WHERE id = ?").run(staffId);
  return { success: true };
}

function createSchedule(data) {
  const stmt = db.prepare(`
    INSERT INTO duty_schedule
    (staff_id, duty_date, start_time, end_time, duty_level, alarm_types, alarm_levels, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.staff_id,
    data.duty_date,
    data.start_time,
    data.end_time,
    data.duty_level || 1,
    data.alarm_types ? data.alarm_types.join(",") : null,
    data.alarm_levels ? data.alarm_levels.join(",") : null,
    data.notes || null,
  );
  return getScheduleById(result.lastInsertRowid);
}

function getScheduleById(scheduleId) {
  const row = db
    .prepare(
      `
    SELECT ds.*, dst.staff_name, dst.phone, dst.email, dst.role
    FROM duty_schedule ds
    JOIN duty_staff dst ON ds.staff_id = dst.id
    WHERE ds.id = ?
  `,
    )
    .get(scheduleId);
  if (row) {
    return formatScheduleRow(row);
  }
  return null;
}

function formatScheduleRow(row) {
  return {
    ...row,
    alarm_types: row.alarm_types ? row.alarm_types.split(",") : null,
    alarm_levels: row.alarm_levels ? row.alarm_levels.split(",") : null,
  };
}

function getSchedules(options = {}) {
  const { staffId, startDate, endDate, dutyDate, dutyLevel } = options;
  let query = `
    SELECT ds.*, dst.staff_name, dst.phone, dst.email, dst.role
    FROM duty_schedule ds
    JOIN duty_staff dst ON ds.staff_id = dst.id
    WHERE 1=1
  `;
  const params = [];
  if (staffId) {
    query += " AND ds.staff_id = ?";
    params.push(staffId);
  }
  if (dutyDate) {
    query += " AND ds.duty_date = ?";
    params.push(dutyDate);
  }
  if (startDate) {
    query += " AND ds.duty_date >= ?";
    params.push(startDate);
  }
  if (endDate) {
    query += " AND ds.duty_date <= ?";
    params.push(endDate);
  }
  if (dutyLevel !== undefined) {
    query += " AND ds.duty_level = ?";
    params.push(dutyLevel);
  }
  query += " ORDER BY ds.duty_date ASC, ds.start_time ASC, ds.duty_level ASC";
  const rows = db.prepare(query).all(...params);
  return rows.map(formatScheduleRow);
}

function updateSchedule(scheduleId, data) {
  const fields = [];
  const params = [];
  if (data.staff_id !== undefined) {
    fields.push("staff_id = ?");
    params.push(data.staff_id);
  }
  if (data.duty_date !== undefined) {
    fields.push("duty_date = ?");
    params.push(data.duty_date);
  }
  if (data.start_time !== undefined) {
    fields.push("start_time = ?");
    params.push(data.start_time);
  }
  if (data.end_time !== undefined) {
    fields.push("end_time = ?");
    params.push(data.end_time);
  }
  if (data.duty_level !== undefined) {
    fields.push("duty_level = ?");
    params.push(data.duty_level);
  }
  if (data.alarm_types !== undefined) {
    fields.push("alarm_types = ?");
    params.push(
      Array.isArray(data.alarm_types) ? data.alarm_types.join(",") : null,
    );
  }
  if (data.alarm_levels !== undefined) {
    fields.push("alarm_levels = ?");
    params.push(
      Array.isArray(data.alarm_levels) ? data.alarm_levels.join(",") : null,
    );
  }
  if (data.notes !== undefined) {
    fields.push("notes = ?");
    params.push(data.notes);
  }
  if (fields.length === 0) return getScheduleById(scheduleId);
  params.push(scheduleId);
  db.prepare(`UPDATE duty_schedule SET ${fields.join(", ")} WHERE id = ?`).run(
    ...params,
  );
  return getScheduleById(scheduleId);
}

function deleteSchedule(scheduleId) {
  db.prepare("DELETE FROM duty_schedule WHERE id = ?").run(scheduleId);
  return { success: true };
}

function createEscalationChain(data) {
  const stmt = db.prepare(`
    INSERT INTO duty_escalation_chain
    (chain_name, from_level, to_level, timeout_minutes, priority)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.chain_name,
    data.from_level,
    data.to_level,
    data.timeout_minutes,
    data.priority || 1,
  );
  return getEscalationChainById(result.lastInsertRowid);
}

function getEscalationChainById(chainId) {
  return db
    .prepare("SELECT * FROM duty_escalation_chain WHERE id = ?")
    .get(chainId);
}

function getAllEscalationChains() {
  return db
    .prepare(
      "SELECT * FROM duty_escalation_chain ORDER BY priority ASC, from_level ASC, timeout_minutes ASC",
    )
    .all();
}

function updateEscalationChain(chainId, data) {
  const fields = [];
  const params = [];
  if (data.chain_name !== undefined) {
    fields.push("chain_name = ?");
    params.push(data.chain_name);
  }
  if (data.from_level !== undefined) {
    fields.push("from_level = ?");
    params.push(data.from_level);
  }
  if (data.to_level !== undefined) {
    fields.push("to_level = ?");
    params.push(data.to_level);
  }
  if (data.timeout_minutes !== undefined) {
    fields.push("timeout_minutes = ?");
    params.push(data.timeout_minutes);
  }
  if (data.priority !== undefined) {
    fields.push("priority = ?");
    params.push(data.priority);
  }
  if (fields.length === 0) return getEscalationChainById(chainId);
  params.push(chainId);
  db
    .prepare(
      `UPDATE duty_escalation_chain SET ${fields.join(", ")} WHERE id = ?`,
    )
    .run(...params);
  return getEscalationChainById(chainId);
}

function deleteEscalationChain(chainId) {
  db.prepare("DELETE FROM duty_escalation_chain WHERE id = ?").run(chainId);
  return { success: true };
}

function findOnDutyStaff(timestamp, alarmType, alarmLevel) {
  const date = new Date(timestamp);
  const dutyDate = date.toISOString().split("T")[0];
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const currentTime = `${hours}:${minutes}`;

  const schedules = db
    .prepare(
      `
    SELECT ds.*, dst.staff_name, dst.phone, dst.email, dst.role
    FROM duty_schedule ds
    JOIN duty_staff dst ON ds.staff_id = dst.id
    WHERE ds.duty_date = ?
      AND dst.status = 1
      AND ds.start_time <= ?
      AND ds.end_time > ?
    ORDER BY ds.duty_level ASC
  `,
    )
    .all(dutyDate, currentTime, currentTime);

  if (schedules.length === 0) return null;

  for (const sched of schedules) {
    const matchType =
      !sched.alarm_types ||
      sched.alarm_types.split(",").includes(alarmType);
    const matchLevel =
      !sched.alarm_levels ||
      sched.alarm_levels.split(",").includes(alarmLevel);
    if (matchType && matchLevel) {
      return formatScheduleRow(sched);
    }
  }

  return formatScheduleRow(schedules[0]);
}

function findNextEscalationStaff(ticketId, currentLevel, timestamp) {
  const chains = getAllEscalationChains();
  const applicableChains = chains.filter(
    (c) => c.from_level <= currentLevel && c.to_level > currentLevel,
  );
  applicableChains.sort(
    (a, b) => a.from_level - b.from_level || b.priority - a.priority,
  );
  if (applicableChains.length === 0) return null;

  const selectedChain = applicableChains[0];
  const targetLevel = selectedChain.to_level;

  const date = new Date(timestamp);
  const dutyDate = date.toISOString().split("T")[0];
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const currentTime = `${hours}:${minutes}`;

  const staff = db
    .prepare(
      `
    SELECT ds.*, dst.staff_name, dst.phone, dst.email, dst.role
    FROM duty_schedule ds
    JOIN duty_staff dst ON ds.staff_id = dst.id
    WHERE ds.duty_date = ?
      AND dst.status = 1
      AND ds.duty_level = ?
      AND ds.start_time <= ?
      AND ds.end_time > ?
    ORDER BY ds.id ASC
    LIMIT 1
  `,
    )
    .get(dutyDate, targetLevel, currentTime, currentTime);

  if (!staff) {
    const fallback = db
      .prepare(
        `
      SELECT ds.*, dst.staff_name, dst.phone, dst.email, dst.role
      FROM duty_schedule ds
      JOIN duty_staff dst ON ds.staff_id = dst.id
      WHERE ds.duty_date = ?
        AND dst.status = 1
        AND ds.duty_level >= ?
        AND ds.start_time <= ?
        AND ds.end_time > ?
      ORDER BY ds.duty_level ASC, ds.id ASC
      LIMIT 1
    `,
      )
      .get(dutyDate, targetLevel, currentTime, currentTime);
    return fallback ? formatScheduleRow(fallback) : null;
  }

  return formatScheduleRow(staff);
}

function recordEscalation(
  ticketId,
  fromStaffId,
  toStaffId,
  fromLevel,
  toLevel,
  reason,
) {
  const stmt = db.prepare(`
    INSERT INTO ticket_escalation_history
    (ticket_id, from_staff_id, to_staff_id, from_level, to_level, reason)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    ticketId,
    fromStaffId || null,
    toStaffId,
    fromLevel || null,
    toLevel,
    reason || null,
  );
  return result.lastInsertRowid;
}

function getEscalationHistory(ticketId) {
  return db
    .prepare(
      `
    SELECT teh.*,
           fs.staff_name as from_staff_name,
           ts.staff_name as to_staff_name
    FROM ticket_escalation_history teh
    LEFT JOIN duty_staff fs ON teh.from_staff_id = fs.id
    LEFT JOIN duty_staff ts ON teh.to_staff_id = ts.id
    WHERE teh.ticket_id = ?
    ORDER BY teh.escalated_at ASC
  `,
    )
    .all(ticketId);
}

function getEscalationTimeoutForLevel(currentLevel, alarmLevel) {
  const chains = getAllEscalationChains();
  const applicable = chains.filter(
    (c) => c.from_level <= currentLevel && c.to_level > currentLevel,
  );
  if (applicable.length === 0) return 30;

  let minTimeout = Math.min(...applicable.map((c) => c.timeout_minutes));

  if (alarmLevel === "critical") minTimeout = Math.max(5, minTimeout / 3);
  else if (alarmLevel === "serious") minTimeout = Math.max(10, minTimeout / 2);
  else if (alarmLevel === "warning") minTimeout = Math.max(15, minTimeout);

  return Math.round(minTimeout);
}

module.exports = {
  createStaff,
  getStaffById,
  getAllStaff,
  updateStaff,
  deleteStaff,
  createSchedule,
  getScheduleById,
  getSchedules,
  updateSchedule,
  deleteSchedule,
  createEscalationChain,
  getEscalationChainById,
  getAllEscalationChains,
  updateEscalationChain,
  deleteEscalationChain,
  findOnDutyStaff,
  findNextEscalationStaff,
  recordEscalation,
  getEscalationHistory,
  getEscalationTimeoutForLevel,
};
