const db = require("../db/database");

function getDailyAlarmStats(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const vehicleStats = db
    .prepare(
      `
    SELECT 
      v.id as vehicle_id,
      v.plate_no,
      v.route_id,
      r.route_name,
      COUNT(a.id) as total_alarms,
      SUM(CASE WHEN a.alarm_type = 'speeding' THEN 1 ELSE 0 END) as speeding_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' THEN 1 ELSE 0 END) as deviation_count,
      SUM(CASE WHEN a.alarm_type = 'late_arrival' THEN 1 ELSE 0 END) as late_count,
      SUM(CASE WHEN a.alarm_type = 'camera_offline' THEN 1 ELSE 0 END) as camera_offline_count,
      SUM(CASE WHEN a.alarm_type = 'fence_breach' THEN 1 ELSE 0 END) as fence_breach_count,
      SUM(CASE WHEN a.alarm_type = 'off_hours_operation' THEN 1 ELSE 0 END) as off_hours_count,
      SUM(CASE WHEN a.alarm_level = 'critical' THEN 1 ELSE 0 END) as critical_count,
      SUM(CASE WHEN a.alarm_level = 'serious' THEN 1 ELSE 0 END) as serious_count,
      SUM(CASE WHEN a.alarm_level = 'warning' THEN 1 ELSE 0 END) as warning_count,
      MAX(CASE WHEN a.alarm_type = 'deviation' THEN a.deviation_distance ELSE 0 END) as max_deviation_distance,
      AVG(CASE WHEN a.alarm_type = 'deviation' THEN a.deviation_distance ELSE NULL END) as avg_deviation_distance,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'critical' THEN 1 ELSE 0 END) as deviation_critical_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'serious' THEN 1 ELSE 0 END) as deviation_serious_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'warning' THEN 1 ELSE 0 END) as deviation_warning_count
    FROM vehicles v
    LEFT JOIN alarms a ON v.id = a.vehicle_id 
      AND date(a.trigger_time) = date(?)
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.status = 'active'
    GROUP BY v.id
    ORDER BY total_alarms DESC
  `,
    )
    .all(targetDate);

  return vehicleStats.map((s) => ({
    ...s,
    max_deviation_distance: s.max_deviation_distance
      ? parseFloat(s.max_deviation_distance.toFixed(1))
      : 0,
    avg_deviation_distance: s.avg_deviation_distance
      ? parseFloat(s.avg_deviation_distance.toFixed(1))
      : 0,
  }));
}

function getRouteAlarmStats(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const routeStats = db
    .prepare(
      `
    SELECT 
      r.id as route_id,
      r.route_name,
      r.route_code,
      COUNT(DISTINCT v.id) as vehicle_count,
      COUNT(a.id) as total_alarms,
      SUM(CASE WHEN a.alarm_type = 'speeding' THEN 1 ELSE 0 END) as speeding_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' THEN 1 ELSE 0 END) as deviation_count,
      SUM(CASE WHEN a.alarm_type = 'late_arrival' THEN 1 ELSE 0 END) as late_count,
      SUM(CASE WHEN a.alarm_type = 'fence_breach' THEN 1 ELSE 0 END) as fence_breach_count,
      SUM(CASE WHEN a.alarm_type = 'off_hours_operation' THEN 1 ELSE 0 END) as off_hours_count,
      SUM(CASE WHEN a.alarm_level = 'critical' THEN 1 ELSE 0 END) as critical_count,
      SUM(CASE WHEN a.alarm_level = 'serious' THEN 1 ELSE 0 END) as serious_count,
      MAX(CASE WHEN a.alarm_type = 'deviation' THEN a.deviation_distance ELSE 0 END) as max_deviation_distance,
      AVG(CASE WHEN a.alarm_type = 'deviation' THEN a.deviation_distance ELSE NULL END) as avg_deviation_distance,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'critical' THEN 1 ELSE 0 END) as deviation_critical_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'serious' THEN 1 ELSE 0 END) as deviation_serious_count
    FROM routes r
    LEFT JOIN vehicles v ON r.id = v.route_id AND v.status = 'active'
    LEFT JOIN alarms a ON v.id = a.vehicle_id 
      AND date(a.trigger_time) = date(?)
    GROUP BY r.id
    ORDER BY total_alarms DESC
  `,
    )
    .all(targetDate);

  return routeStats.map((s) => ({
    ...s,
    max_deviation_distance: s.max_deviation_distance
      ? parseFloat(s.max_deviation_distance.toFixed(1))
      : 0,
    avg_deviation_distance: s.avg_deviation_distance
      ? parseFloat(s.avg_deviation_distance.toFixed(1))
      : 0,
  }));
}

function getAverageSpeed(vehicleId, date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const result = db
    .prepare(
      `
    SELECT 
      AVG(speed) as avg_speed,
      MAX(speed) as max_speed,
      COUNT(*) as point_count
    FROM trajectories
    WHERE vehicle_id = ? AND date(timestamp) = date(?) AND speed > 0
  `,
    )
    .get(vehicleId, targetDate);

  return result || { avg_speed: 0, max_speed: 0, point_count: 0 };
}

function getVehicleSpeedStats(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const stats = db
    .prepare(
      `
    SELECT 
      v.id as vehicle_id,
      v.plate_no,
      r.route_name,
      AVG(t.speed) as avg_speed,
      MAX(t.speed) as max_speed,
      COUNT(t.id) as trajectory_count
    FROM vehicles v
    LEFT JOIN trajectories t ON v.id = t.vehicle_id 
      AND date(t.timestamp) = date(?) AND t.speed > 0
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.status = 'active'
    GROUP BY v.id
    ORDER BY avg_speed DESC
  `,
    )
    .all(targetDate);

  return stats;
}

function getOnTimeRate(vehicleId, date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const lateCount = db
    .prepare(
      `
    SELECT COUNT(*) as count 
    FROM alarms 
    WHERE vehicle_id = ? 
      AND alarm_type = 'late_arrival' 
      AND date(trigger_time) = date(?)
  `,
    )
    .get(vehicleId, targetDate).count;

  const vehicle = db
    .prepare("SELECT * FROM vehicles WHERE id = ?")
    .get(vehicleId);
  if (!vehicle || !vehicle.route_id) {
    return { on_time_rate: 100, late_count: 0, total_stops: 0 };
  }

  const totalStops = db
    .prepare(
      `
    SELECT COUNT(*) as count 
    FROM route_stops 
    WHERE route_id = ?
  `,
    )
    .get(vehicle.route_id).count;

  const scheduledTrips = 2;
  const totalScheduledStops = totalStops * scheduledTrips;
  const onTimeStops = Math.max(0, totalScheduledStops - lateCount);
  const onTimeRate =
    totalScheduledStops > 0 ? (onTimeStops / totalScheduledStops) * 100 : 100;

  return {
    on_time_rate: parseFloat(onTimeRate.toFixed(1)),
    late_count: lateCount,
    total_stops: totalScheduledStops,
  };
}

function getOnTimeStats(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const vehicles = db
    .prepare(
      `
    SELECT v.id as vehicle_id, v.plate_no, r.route_name
    FROM vehicles v
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.status = 'active'
  `,
    )
    .all();

  const stats = vehicles.map((v) => {
    const rate = getOnTimeRate(v.vehicle_id, targetDate);
    return {
      vehicle_id: v.vehicle_id,
      plate_no: v.plate_no,
      route_name: v.route_name,
      ...rate,
    };
  });

  stats.sort((a, b) => a.on_time_rate - b.on_time_rate);

  return stats;
}

function getProblemVehicles(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const vehicles = db
    .prepare(
      `
    SELECT 
      v.id as vehicle_id,
      v.plate_no,
      r.route_name,
      r.id as route_id,
      COUNT(a.id) as total_alarms,
      SUM(CASE WHEN a.alarm_type = 'speeding' THEN 1 ELSE 0 END) as speeding_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' THEN 1 ELSE 0 END) as deviation_count,
      SUM(CASE WHEN a.alarm_type = 'fence_breach' THEN 1 ELSE 0 END) as fence_breach_count,
      SUM(CASE WHEN a.alarm_type = 'off_hours_operation' THEN 1 ELSE 0 END) as off_hours_count,
      MAX(CASE WHEN a.alarm_type = 'deviation' THEN a.deviation_distance ELSE 0 END) as max_deviation_distance,
      AVG(CASE WHEN a.alarm_type = 'deviation' THEN a.deviation_distance ELSE NULL END) as avg_deviation_distance,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'critical' THEN 1 ELSE 0 END) as deviation_critical_count,
      SUM(CASE WHEN a.alarm_type = 'deviation' AND a.alarm_level = 'serious' THEN 1 ELSE 0 END) as deviation_serious_count
    FROM vehicles v
    LEFT JOIN alarms a ON v.id = a.vehicle_id 
      AND date(a.trigger_time) = date(?)
    LEFT JOIN routes r ON v.route_id = r.id
    WHERE v.status = 'active'
    GROUP BY v.id
    HAVING total_alarms > 0
    ORDER BY total_alarms DESC
    LIMIT 10
  `,
    )
    .all(targetDate);

  const speedingRank = vehicles
    .filter((v) => v.speeding_count > 0)
    .sort((a, b) => b.speeding_count - a.speeding_count)
    .slice(0, 5);

  const deviationRank = vehicles
    .filter((v) => v.deviation_count > 0)
    .sort((a, b) => {
      if (b.deviation_critical_count !== a.deviation_critical_count) {
        return b.deviation_critical_count - a.deviation_critical_count;
      }
      if (b.deviation_serious_count !== a.deviation_serious_count) {
        return b.deviation_serious_count - a.deviation_serious_count;
      }
      if (b.max_deviation_distance !== a.max_deviation_distance) {
        return b.max_deviation_distance - a.max_deviation_distance;
      }
      return b.deviation_count - a.deviation_count;
    })
    .slice(0, 5)
    .map((v) => ({
      ...v,
      max_deviation_distance: v.max_deviation_distance
        ? parseFloat(v.max_deviation_distance.toFixed(1))
        : 0,
      avg_deviation_distance: v.avg_deviation_distance
        ? parseFloat(v.avg_deviation_distance.toFixed(1))
        : 0,
    }));

  const fenceBreachRank = vehicles
    .filter((v) => v.fence_breach_count > 0)
    .sort((a, b) => b.fence_breach_count - a.fence_breach_count)
    .slice(0, 5);

  const offHoursRank = vehicles
    .filter((v) => v.off_hours_count > 0)
    .sort((a, b) => b.off_hours_count - a.off_hours_count)
    .slice(0, 5);

  const formattedVehicles = vehicles.map((v) => ({
    ...v,
    max_deviation_distance: v.max_deviation_distance
      ? parseFloat(v.max_deviation_distance.toFixed(1))
      : 0,
    avg_deviation_distance: v.avg_deviation_distance
      ? parseFloat(v.avg_deviation_distance.toFixed(1))
      : 0,
  }));

  return {
    total_problem_vehicles: vehicles.length,
    speeding_rank: speedingRank,
    deviation_rank: deviationRank,
    fence_breach_rank: fenceBreachRank,
    off_hours_rank: offHoursRank,
    all_problem_vehicles: formattedVehicles,
  };
}

function getDashboardStats(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const totalVehicles = db
    .prepare(
      `
    SELECT COUNT(*) as count FROM vehicles WHERE status = 'active'
  `,
    )
    .get().count;

  const onlineVehicles = db
    .prepare(
      `
    SELECT COUNT(*) as count 
    FROM vehicle_status vs
    JOIN vehicles v ON vs.vehicle_id = v.id
    WHERE v.status = 'active' AND vs.online = 1
  `,
    )
    .get().count;

  const todayAlarms = db
    .prepare(
      `
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN alarm_level = 'critical' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN alarm_level = 'serious' THEN 1 ELSE 0 END) as serious,
      SUM(CASE WHEN alarm_level = 'warning' THEN 1 ELSE 0 END) as warning,
      SUM(CASE WHEN alarm_level = 'normal' THEN 1 ELSE 0 END) as normal
    FROM alarms 
    WHERE date(trigger_time) = date(?)
  `,
    )
    .get(targetDate);

  const openTickets = db
    .prepare(
      `
    SELECT COUNT(*) as count FROM tickets WHERE status = 'open'
  `,
    )
    .get().count;

  const avgSpeed =
    db
      .prepare(
        `
    SELECT AVG(speed) as avg_speed 
    FROM trajectories 
    WHERE date(timestamp) = date(?) AND speed > 0
  `,
      )
      .get(targetDate).avg_speed || 0;

  return {
    date: targetDate,
    total_vehicles: totalVehicles,
    online_vehicles: onlineVehicles,
    offline_vehicles: totalVehicles - onlineVehicles,
    online_rate:
      totalVehicles > 0
        ? parseFloat(((onlineVehicles / totalVehicles) * 100).toFixed(1))
        : 0,
    today_alarms: todayAlarms,
    open_tickets: openTickets,
    avg_speed: parseFloat(avgSpeed.toFixed(1)),
  };
}

function getAlarmTypeDistribution(date) {
  const targetDate = date || new Date().toISOString().split("T")[0];

  const distribution = db
    .prepare(
      `
    SELECT 
      alarm_type,
      COUNT(*) as count
    FROM alarms 
    WHERE date(trigger_time) = date(?)
    GROUP BY alarm_type
    ORDER BY count DESC
  `,
    )
    .all(targetDate);

  return distribution;
}

module.exports = {
  getDailyAlarmStats,
  getRouteAlarmStats,
  getAverageSpeed,
  getVehicleSpeedStats,
  getOnTimeRate,
  getOnTimeStats,
  getProblemVehicles,
  getDashboardStats,
  getAlarmTypeDistribution,
};
