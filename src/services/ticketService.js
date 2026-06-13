const db = require("../db/database");
const dutyService = require("./dutyService");

function getTickets(options = {}) {
  const {
    status,
    vehicleId,
    alarmType,
    assignedStaffId,
    dutyLevel,
    escalated,
    page = 1,
    pageSize = 20,
  } = options;

  let countQuery = "SELECT COUNT(*) as total FROM tickets WHERE 1=1";
  let dataQuery = `
    SELECT t.*, v.plate_no,
           dst.staff_name as assigned_staff_name,
           dst.phone as assigned_staff_phone,
           fst.staff_name as first_assigned_staff_name
    FROM tickets t
    JOIN vehicles v ON t.vehicle_id = v.id
    LEFT JOIN duty_staff dst ON t.assigned_staff_id = dst.id
    LEFT JOIN duty_staff fst ON t.first_assigned_staff_id = fst.id
    WHERE 1=1
  `;
  const params = [];
  const countParams = [];

  if (status) {
    dataQuery += " AND t.status = ?";
    countQuery += " AND status = ?";
    params.push(status);
    countParams.push(status);
  }

  if (vehicleId) {
    dataQuery += " AND t.vehicle_id = ?";
    countQuery += " AND vehicle_id = ?";
    params.push(vehicleId);
    countParams.push(vehicleId);
  }

  if (alarmType) {
    dataQuery += " AND t.alarm_type = ?";
    countQuery += " AND alarm_type = ?";
    params.push(alarmType);
    countParams.push(alarmType);
  }

  if (assignedStaffId) {
    dataQuery +=
      " AND (t.assigned_staff_id = ? OR t.first_assigned_staff_id = ?)";
    countQuery += " AND (assigned_staff_id = ? OR first_assigned_staff_id = ?)";
    params.push(assignedStaffId, assignedStaffId);
    countParams.push(assignedStaffId, assignedStaffId);
  }

  if (dutyLevel !== undefined) {
    dataQuery += " AND t.duty_level = ?";
    countQuery += " AND duty_level = ?";
    params.push(dutyLevel);
    countParams.push(dutyLevel);
  }

  if (escalated !== undefined) {
    dataQuery += " AND t.escalated = ?";
    countQuery += " AND escalated = ?";
    const escVal = escalated ? 1 : 0;
    params.push(escVal);
    countParams.push(escVal);
  }

  dataQuery += " ORDER BY t.created_at DESC LIMIT ? OFFSET ?";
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

function getTicketById(ticketId) {
  const ticket = db
    .prepare(
      `
    SELECT t.*, v.plate_no, v.driver_name, v.driver_phone,
           a.description, a.latitude, a.longitude,
           a.speed, a.speed_limit, a.deviation_distance, a.stop_name, a.late_minutes,
           a.fence_id, a.fence_name, a.time_period_id, a.time_period_name,
           a.trigger_time,
           dst.staff_name as assigned_staff_name,
           dst.phone as assigned_staff_phone,
           dst.email as assigned_staff_email,
           fst.staff_name as first_assigned_staff_name
    FROM tickets t
    JOIN vehicles v ON t.vehicle_id = v.id
    JOIN alarms a ON t.alarm_id = a.id
    LEFT JOIN duty_staff dst ON t.assigned_staff_id = dst.id
    LEFT JOIN duty_staff fst ON t.first_assigned_staff_id = fst.id
    WHERE t.id = ?
  `,
    )
    .get(ticketId);

  if (ticket) {
    ticket.escalation_history = dutyService.getEscalationHistory(ticketId);
  }

  return ticket;
}

function handleTicket(ticketId, handlerName, handleResult) {
  const ticket = db.prepare("SELECT * FROM tickets WHERE id = ?").get(ticketId);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  if (ticket.status !== "open") {
    throw new Error("工单状态不是待处理，无法处置");
  }

  const now = new Date().toISOString();

  db.prepare(
    `
    UPDATE tickets 
    SET status = 'processing', handler_name = ?, handle_result = ?, handle_time = ?
    WHERE id = ?
  `,
  ).run(handlerName, handleResult, now, ticketId);

  db.prepare(
    `
    UPDATE alarms 
    SET status = 'processing'
    WHERE id = ?
  `,
  ).run(ticket.alarm_id);

  return getTicketById(ticketId);
}

function closeTicket(ticketId, handleResult) {
  const ticket = db.prepare("SELECT * FROM tickets WHERE id = ?").get(ticketId);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  const now = new Date().toISOString();

  db.prepare(
    `
    UPDATE tickets 
    SET status = 'closed', handle_result = ?, closed_at = ?
    WHERE id = ?
  `,
  ).run(handleResult || ticket.handle_result, now, ticketId);

  db.prepare(
    `
    UPDATE alarms 
    SET status = 'resolved'
    WHERE id = ?
  `,
  ).run(ticket.alarm_id);

  return getTicketById(ticketId);
}

function getAlarms(options = {}) {
  const {
    status,
    vehicleId,
    alarmType,
    alarmLevel,
    page = 1,
    pageSize = 20,
  } = options;

  let countQuery = "SELECT COUNT(*) as total FROM alarms WHERE 1=1";
  let dataQuery = `
    SELECT a.*, v.plate_no 
    FROM alarms a
    JOIN vehicles v ON a.vehicle_id = v.id
    WHERE 1=1
  `;
  const params = [];
  const countParams = [];

  if (status) {
    dataQuery += " AND a.status = ?";
    countQuery += " AND status = ?";
    params.push(status);
    countParams.push(status);
  }

  if (vehicleId) {
    dataQuery += " AND a.vehicle_id = ?";
    countQuery += " AND vehicle_id = ?";
    params.push(vehicleId);
    countParams.push(vehicleId);
  }

  if (alarmType) {
    dataQuery += " AND a.alarm_type = ?";
    countQuery += " AND alarm_type = ?";
    params.push(alarmType);
    countParams.push(alarmType);
  }

  if (alarmLevel) {
    dataQuery += " AND a.alarm_level = ?";
    countQuery += " AND alarm_level = ?";
    params.push(alarmLevel);
    countParams.push(alarmLevel);
  }

  dataQuery += " ORDER BY a.trigger_time DESC LIMIT ? OFFSET ?";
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

function getAlarmById(alarmId) {
  const alarm = db
    .prepare(
      `
    SELECT a.*, v.plate_no, v.driver_name, v.driver_phone
    FROM alarms a
    JOIN vehicles v ON a.vehicle_id = v.id
    WHERE a.id = ?
  `,
    )
    .get(alarmId);

  return alarm;
}

function getTicketStats() {
  const stats = db
    .prepare(
      `
    SELECT 
      status,
      COUNT(*) as count
    FROM tickets
    GROUP BY status
  `,
    )
    .all();

  const result = {
    open: 0,
    processing: 0,
    closed: 0,
    total: 0,
  };

  for (const s of stats) {
    result[s.status] = s.count;
    result.total += s.count;
  }

  return result;
}

module.exports = {
  getTickets,
  getTicketById,
  handleTicket,
  closeTicket,
  getAlarms,
  getAlarmById,
  getTicketStats,
};
