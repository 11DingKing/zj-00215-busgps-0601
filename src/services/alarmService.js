const db = require("../db/database");
const {
  haversineDistance,
  distanceToRoutePath,
  getAlarmLevelByType,
} = require("../utils/geo");
const fenceService = require("./fenceService");
const dutyService = require("./dutyService");

const DEVIATION_THRESHOLD = 50;
const LATE_THRESHOLD_MINUTES = 5;
const OFFLINE_THRESHOLD_SECONDS = 30;
const ALARM_COOLDOWN_SECONDS = 60;
const FENCE_ALARM_COOLDOWN_SECONDS = 300;
const OFF_HOURS_COOLDOWN_SECONDS = 600;

function checkSpeeding(vehicleId, speed, timestamp) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle || !vehicle.route_id) return null;

  const route = db
    .prepare("SELECT * FROM routes WHERE id = ?")
    .get(vehicle.route_id);
  if (!route || !route.speed_limit) return null;

  if (speed > route.speed_limit) {
    const recentAlarm = db
      .prepare(
        `
      SELECT id FROM alarms 
      WHERE vehicle_id = ? AND alarm_type = 'speeding'
      AND (julianday(?) - julianday(trigger_time)) * 86400 < ?
    `,
      )
      .get(vehicleId, timestamp, ALARM_COOLDOWN_SECONDS);

    if (recentAlarm) return null;

    const alarmLevel = speed > route.speed_limit * 1.2 ? "serious" : "warning";

    return {
      vehicle_id: vehicleId,
      alarm_type: "speeding",
      alarm_level: alarmLevel,
      title: `车辆超速 - ${vehicle.plate_no}`,
      description: `当前速度 ${speed.toFixed(1)} km/h，限速 ${route.speed_limit} km/h`,
      speed: speed,
      speed_limit: route.speed_limit,
      trigger_time: timestamp,
    };
  }

  return null;
}

function checkDeviation(vehicleId, lat, lng, timestamp) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle || !vehicle.route_id) return null;

  const pathPoints = db
    .prepare(
      `
    SELECT latitude, longitude, point_order 
    FROM route_path_points 
    WHERE route_id = ? 
    ORDER BY point_order
  `,
    )
    .all(vehicle.route_id);

  if (pathPoints.length < 2) return null;

  const { distance } = distanceToRoutePath(lat, lng, pathPoints);

  if (distance > DEVIATION_THRESHOLD) {
    const recentAlarm = db
      .prepare(
        `
      SELECT id FROM alarms 
      WHERE vehicle_id = ? AND alarm_type = 'deviation'
      AND (julianday(?) - julianday(trigger_time)) * 86400 < ?
    `,
      )
      .get(vehicleId, timestamp, ALARM_COOLDOWN_SECONDS);

    if (recentAlarm) return null;

    let alarmLevel;
    if (distance > DEVIATION_THRESHOLD * 4) {
      alarmLevel = "critical";
    } else if (distance > DEVIATION_THRESHOLD * 2) {
      alarmLevel = "serious";
    } else {
      alarmLevel = "warning";
    }

    const levelDesc = {
      warning: "轻度偏航",
      serious: "中度偏航",
      critical: "严重偏航",
    };

    return {
      vehicle_id: vehicleId,
      alarm_type: "deviation",
      alarm_level: alarmLevel,
      title: `车辆${levelDesc[alarmLevel]} - ${vehicle.plate_no}`,
      description: `偏离规划路线 ${distance.toFixed(1)} 米，阈值 ${DEVIATION_THRESHOLD} 米`,
      latitude: lat,
      longitude: lng,
      deviation_distance: distance,
      trigger_time: timestamp,
    };
  }

  return null;
}

function checkLateArrival(vehicleId, timestamp) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle || !vehicle.route_id) return null;

  const vehicleStatus = db
    .prepare("SELECT * FROM vehicle_status WHERE vehicle_id = ?")
    .get(vehicleId);
  if (!vehicleStatus || !vehicleStatus.next_stop_id) return null;

  const nextStop = db
    .prepare(
      `
    SELECT rs.*, s.stop_name, s.latitude, s.longitude
    FROM route_stops rs 
    JOIN stops s ON rs.stop_id = s.id 
    WHERE rs.route_id = ? AND rs.stop_id = ?
  `,
    )
    .get(vehicle.route_id, vehicleStatus.next_stop_id);

  if (!nextStop) return null;

  const latestTraj = db
    .prepare(
      `
    SELECT * FROM trajectories 
    WHERE vehicle_id = ? 
    ORDER BY timestamp DESC 
    LIMIT 1
  `,
    )
    .get(vehicleId);

  if (!latestTraj) return null;

  const distanceToStop = haversineDistance(
    latestTraj.latitude,
    latestTraj.longitude,
    nextStop.latitude,
    nextStop.longitude,
  );

  if (distanceToStop < 50) return null;

  const tripStartTime = db
    .prepare(
      `
    SELECT MIN(timestamp) as start_time 
    FROM trajectories 
    WHERE vehicle_id = ? 
    AND timestamp >= date(?)
  `,
    )
    .get(vehicleId, timestamp);

  if (!tripStartTime || !tripStartTime.start_time) return null;

  const startDate = new Date(tripStartTime.start_time).getTime();
  const nowDate = new Date(timestamp).getTime();
  const elapsedMinutes = (nowDate - startDate) / 60000;
  const lateMinutes = elapsedMinutes - nextStop.scheduled_arrival_offset;

  if (lateMinutes > LATE_THRESHOLD_MINUTES) {
    const recentAlarm = db
      .prepare(
        `
      SELECT id FROM alarms 
      WHERE vehicle_id = ? AND alarm_type = 'late_arrival' AND stop_id = ? AND status = 'pending'
    `,
      )
      .get(vehicleId, nextStop.stop_id);

    if (recentAlarm) return null;

    return {
      vehicle_id: vehicleId,
      alarm_type: "late_arrival",
      alarm_level: "normal",
      title: `车辆晚点 - ${vehicle.plate_no}`,
      description: `预计到达 ${nextStop.stop_name} 晚点 ${lateMinutes.toFixed(1)} 分钟`,
      stop_id: nextStop.stop_id,
      stop_name: nextStop.stop_name,
      late_minutes: lateMinutes,
      trigger_time: timestamp,
    };
  }

  return null;
}

function checkFenceBreach(vehicleId, lat, lng, timestamp) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle) return null;

  const fences = vehicle.route_id
    ? fenceService.getFencesByRoute(vehicle.route_id)
    : fenceService.getAllEnabledFences();

  const alarms = [];

  for (const fence of fences) {
    const isInside = fenceService.checkPointInFence(lat, lng, fence);
    const prevState = fenceService.getVehicleFenceState(vehicleId, fence.id);
    const wasInside = prevState ? prevState.is_inside === 1 : false;

    fenceService.setVehicleFenceState(vehicleId, fence.id, isInside, timestamp);

    if (isInside && !wasInside) {
      const recentAlarm = db
        .prepare(
          `
        SELECT id FROM alarms 
        WHERE vehicle_id = ? AND alarm_type = 'fence_breach' AND fence_id = ?
        AND (julianday(?) - julianday(trigger_time)) * 86400 < ?
      `,
        )
        .get(vehicleId, fence.id, timestamp, FENCE_ALARM_COOLDOWN_SECONDS);

      if (recentAlarm) continue;

      alarms.push({
        vehicle_id: vehicleId,
        alarm_type: "fence_breach",
        alarm_level: "serious",
        title: `车辆闯入禁行区域 - ${vehicle.plate_no}`,
        description: `车辆 ${vehicle.plate_no} 闯入禁行区域「${fence.fence_name}」`,
        latitude: lat,
        longitude: lng,
        fence_id: fence.id,
        fence_name: fence.fence_name,
        trigger_time: timestamp,
      });
    }
  }

  return alarms.length > 0 ? alarms : null;
}

function checkOffHoursOperation(vehicleId, timestamp, speed) {
  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle) return null;

  if (speed === undefined || speed <= 1) return null;

  const result = fenceService.isVehicleInRestrictedTime(vehicleId, timestamp);
  if (!result.inPeriod || !result.period) return null;

  const recentAlarm = db
    .prepare(
      `
    SELECT id FROM alarms 
    WHERE vehicle_id = ? AND alarm_type = 'off_hours_operation' AND time_period_id = ?
    AND (julianday(?) - julianday(trigger_time)) * 86400 < ?
  `,
    )
    .get(vehicleId, result.period.id, timestamp, OFF_HOURS_COOLDOWN_SECONDS);

  if (recentAlarm) return null;

  return {
    vehicle_id: vehicleId,
    alarm_type: "off_hours_operation",
    alarm_level: "warning",
    title: `车辆禁行时段运行 - ${vehicle.plate_no}`,
    description: `车辆 ${vehicle.plate_no} 在禁行时段「${result.period.period_name}」(${result.period.start_time}-${result.period.end_time})内运行`,
    time_period_id: result.period.id,
    time_period_name: result.period.period_name,
    trigger_time: timestamp,
  };
}

function checkOfflineStatus() {
  const now = new Date();
  const thresholdTime = new Date(
    now.getTime() - OFFLINE_THRESHOLD_SECONDS * 1000,
  ).toISOString();

  const vehicles = db
    .prepare(
      `
    SELECT v.*, vs.last_update, vs.online 
    FROM vehicles v
    LEFT JOIN vehicle_status vs ON v.id = vs.vehicle_id
    WHERE v.status = 'active'
  `,
    )
    .all();

  const newAlarms = [];

  for (const vehicle of vehicles) {
    if (!vehicle.last_update) continue;

    const lastUpdate = new Date(vehicle.last_update);
    const isOffline = lastUpdate < new Date(thresholdTime);

    if (isOffline && vehicle.online) {
      db.prepare(
        "UPDATE vehicle_status SET online = 0 WHERE vehicle_id = ?",
      ).run(vehicle.id);

      const existingAlarm = db
        .prepare(
          `
        SELECT id FROM alarms 
        WHERE vehicle_id = ? AND alarm_type = 'vehicle_offline' AND status = 'pending'
      `,
        )
        .get(vehicle.id);

      if (!existingAlarm) {
        newAlarms.push({
          vehicle_id: vehicle.id,
          alarm_type: "vehicle_offline",
          alarm_level: "critical",
          title: `车辆离线 - ${vehicle.plate_no}`,
          description: `车辆 ${vehicle.plate_no} 已超过 ${OFFLINE_THRESHOLD_SECONDS} 秒未上报数据`,
          trigger_time: now.toISOString(),
        });
      }
    }
  }

  return newAlarms;
}

function createAlarm(alarmData) {
  const stmt = db.prepare(`
    INSERT INTO alarms 
    (vehicle_id, alarm_type, alarm_level, title, description, latitude, longitude, 
     speed, speed_limit, deviation_distance, stop_id, stop_name, late_minutes,
     fence_id, fence_name, time_period_id, time_period_name, trigger_time, status)
    VALUES 
    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `);

  const result = stmt.run(
    alarmData.vehicle_id,
    alarmData.alarm_type,
    alarmData.alarm_level || "normal",
    alarmData.title,
    alarmData.description || null,
    alarmData.latitude || null,
    alarmData.longitude || null,
    alarmData.speed || null,
    alarmData.speed_limit || null,
    alarmData.deviation_distance || null,
    alarmData.stop_id || null,
    alarmData.stop_name || null,
    alarmData.late_minutes || null,
    alarmData.fence_id || null,
    alarmData.fence_name || null,
    alarmData.time_period_id || null,
    alarmData.time_period_name || null,
    alarmData.trigger_time,
  );
  const alarmId = result.lastInsertRowid;

  createTicketFromAlarm(alarmId);

  return alarmId;
}

function createTicketFromAlarm(alarmId) {
  const alarm = db.prepare("SELECT * FROM alarms WHERE id = ?").get(alarmId);
  if (!alarm) return null;

  const onDuty = dutyService.findOnDutyStaff(
    alarm.trigger_time,
    alarm.alarm_type,
    alarm.alarm_level,
  );

  const stmt = db.prepare(`
    INSERT INTO tickets 
    (alarm_id, vehicle_id, alarm_type, alarm_level, title, status,
     assigned_staff_id, handler_name, assigned_at, duty_level,
     first_assigned_staff_id, last_escalated_at)
    VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, NULL)
  `);

  const staffId = onDuty ? onDuty.staff_id : null;
  const handlerName = onDuty ? onDuty.staff_name : null;
  const dutyLevel = onDuty ? onDuty.duty_level : 1;
  const now = new Date().toISOString();

  const result = stmt.run(
    alarm.id,
    alarm.vehicle_id,
    alarm.alarm_type,
    alarm.alarm_level,
    alarm.title,
    staffId,
    handlerName,
    now,
    dutyLevel,
    staffId,
  );

  const ticketId = result.lastInsertRowid;

  db.prepare("UPDATE alarms SET ticket_id = ? WHERE id = ?").run(
    ticketId,
    alarmId,
  );

  if (onDuty) {
    dutyService.recordEscalation(
      ticketId,
      null,
      onDuty.staff_id,
      null,
      onDuty.duty_level,
      "自动派单：匹配到当班人员",
    );
  }

  return ticketId;
}

function processAlarmsFromTrajectory(vehicleId, trajectory) {
  const alarms = [];

  const speedingAlarm = checkSpeeding(
    vehicleId,
    trajectory.speed || 0,
    trajectory.timestamp,
  );
  if (speedingAlarm) alarms.push(speedingAlarm);

  const deviationAlarm = checkDeviation(
    vehicleId,
    trajectory.latitude,
    trajectory.longitude,
    trajectory.timestamp,
  );
  if (deviationAlarm) alarms.push(deviationAlarm);

  const lateAlarm = checkLateArrival(vehicleId, trajectory.timestamp);
  if (lateAlarm) alarms.push(lateAlarm);

  const fenceAlarms = checkFenceBreach(
    vehicleId,
    trajectory.latitude,
    trajectory.longitude,
    trajectory.timestamp,
  );
  if (fenceAlarms) {
    for (const fa of fenceAlarms) {
      alarms.push(fa);
    }
  }

  const offHoursAlarm = checkOffHoursOperation(
    vehicleId,
    trajectory.timestamp,
    trajectory.speed || 0,
  );
  if (offHoursAlarm) alarms.push(offHoursAlarm);

  for (const alarm of alarms) {
    createAlarm(alarm);
  }

  return alarms;
}

function escalateOverdueTickets() {
  const now = new Date();
  const nowStr = now.toISOString();

  const openTickets = db
    .prepare(
      `
    SELECT t.*, a.trigger_time, a.alarm_level
    FROM tickets t
    JOIN alarms a ON t.alarm_id = a.id
    WHERE t.status IN ('open', 'processing')
  `,
    )
    .all();

  let escalatedCount = 0;

  for (const ticket of openTickets) {
    const baseTime =
      ticket.last_escalated_at || ticket.assigned_at || ticket.trigger_time;
    if (!baseTime) continue;

    const currentLevel = ticket.duty_level || 1;
    const timeoutMinutes = dutyService.getEscalationTimeoutForLevel(
      currentLevel,
      ticket.alarm_level,
    );

    const timeDiffMs = now.getTime() - new Date(baseTime).getTime();
    const timeDiffMinutes = timeDiffMs / 60000;

    if (timeDiffMinutes >= timeoutMinutes) {
      const nextStaff = dutyService.findNextEscalationStaff(
        ticket.id,
        currentLevel,
        nowStr,
      );

      if (nextStaff) {
        const fromStaffId = ticket.assigned_staff_id;
        const toStaffId = nextStaff.staff_id;
        const fromLevel = currentLevel;
        const toLevel = nextStaff.duty_level;

        db.prepare(
          `
          UPDATE tickets
          SET assigned_staff_id = ?,
              handler_name = ?,
              duty_level = ?,
              escalation_count = escalation_count + 1,
              last_escalated_at = ?,
              escalated = 1,
              alarm_level = CASE
                WHEN alarm_level = 'normal' THEN 'warning'
                WHEN alarm_level = 'warning' THEN 'serious'
                WHEN alarm_level = 'serious' THEN 'critical'
                ELSE 'critical'
              END
          WHERE id = ?
        `,
        ).run(toStaffId, nextStaff.staff_name, toLevel, nowStr, ticket.id);

        db.prepare(
          `
          UPDATE alarms
          SET alarm_level = CASE
            WHEN alarm_level = 'normal' THEN 'warning'
            WHEN alarm_level = 'warning' THEN 'serious'
            WHEN alarm_level = 'serious' THEN 'critical'
            ELSE 'critical'
          END
          WHERE id = ?
        `,
        ).run(ticket.alarm_id);

        dutyService.recordEscalation(
          ticket.id,
          fromStaffId,
          toStaffId,
          fromLevel,
          toLevel,
          `超时升级：处置超过 ${timeoutMinutes} 分钟未完成（已超时 ${timeDiffMinutes.toFixed(
            1,
          )} 分钟）`,
        );

        escalatedCount++;
      } else {
        db.prepare(
          `
          UPDATE tickets
          SET escalation_count = escalation_count + 1,
              last_escalated_at = ?,
              escalated = 1,
              alarm_level = CASE
                WHEN alarm_level = 'normal' THEN 'warning'
                WHEN alarm_level = 'warning' THEN 'serious'
                WHEN alarm_level = 'serious' THEN 'critical'
                ELSE 'critical'
              END
          WHERE id = ?
        `,
        ).run(nowStr, ticket.id);

        db.prepare(
          `
          UPDATE alarms
          SET alarm_level = CASE
            WHEN alarm_level = 'normal' THEN 'warning'
            WHEN alarm_level = 'warning' THEN 'serious'
            WHEN alarm_level = 'serious' THEN 'critical'
            ELSE 'critical'
          END
          WHERE id = ?
        `,
        ).run(ticket.alarm_id);

        dutyService.recordEscalation(
          ticket.id,
          ticket.assigned_staff_id,
          null,
          currentLevel,
          currentLevel + 1,
          `超时告警：处置超过 ${timeoutMinutes} 分钟未完成，但无更高等级值班人员可派`,
        );

        escalatedCount++;
      }
    }
  }

  return escalatedCount;
}

module.exports = {
  processAlarmsFromTrajectory,
  checkOfflineStatus,
  createAlarm,
  escalateOverdueTickets,
  DEVIATION_THRESHOLD,
  LATE_THRESHOLD_MINUTES,
  OFFLINE_THRESHOLD_SECONDS,
  FENCE_ALARM_COOLDOWN_SECONDS,
  OFF_HOURS_COOLDOWN_SECONDS,
  checkFenceBreach,
  checkOffHoursOperation,
};
