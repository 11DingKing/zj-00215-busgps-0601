const db = require("./db/database");
const fleetService = require("./services/fleetService");
const trajectoryService = require("./services/trajectoryService");
const alarmService = require("./services/alarmService");
const fenceService = require("./services/fenceService");
const dutyService = require("./services/dutyService");

function safeDelete(tableName) {
  try {
    db.exec(`DELETE FROM ${tableName}`);
  } catch (e) {
    // 表不存在时忽略错误
  }
}

const hangzhouBaseLat = 30.2741;
const hangzhouBaseLng = 120.1551;

function generateOffset(baseLat, baseLng, metersLat, metersLng) {
  const latOffset = metersLat / 111000;
  const lngOffset = metersLng / (111000 * Math.cos((baseLat * Math.PI) / 180));
  return {
    latitude: baseLat + latOffset,
    longitude: baseLng + lngOffset,
  };
}

function generateRoute1() {
  const route = fleetService.createRoute({
    route_name: "1路公交",
    route_code: "BUS001",
    start_stop: "汽车东站",
    end_stop: "西湖景区",
    speed_limit: 50,
    total_distance: 12.5,
  });

  const stops = [
    { name: "汽车东站", offsetLat: 500, offsetLng: -2000, arrival: 0 },
    { name: "艮山门", offsetLat: 300, offsetLng: -1500, arrival: 5 },
    { name: "武林广场", offsetLat: 100, offsetLng: -800, arrival: 12 },
    { name: "延安新村", offsetLat: -100, offsetLng: -300, arrival: 18 },
    { name: "湖滨", offsetLat: -300, offsetLng: 200, arrival: 25 },
    { name: "解百", offsetLat: -500, offsetLng: 600, arrival: 30 },
    { name: "吴山广场", offsetLat: -800, offsetLng: 1000, arrival: 38 },
    { name: "西湖景区", offsetLat: -1200, offsetLng: 1500, arrival: 45 },
  ];

  const stopIds = [];
  for (let i = 0; i < stops.length; i++) {
    const pos = generateOffset(
      hangzhouBaseLat,
      hangzhouBaseLng,
      stops[i].offsetLat,
      stops[i].offsetLng,
    );
    const stop = fleetService.createStop({
      stop_name: stops[i].name,
      latitude: pos.latitude,
      longitude: pos.longitude,
    });
    stopIds.push(stop.id);
    fleetService.addStopToRoute(route.id, stop.id, i + 1, stops[i].arrival);
  }

  const pathPoints = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const start = stops[i];
    const end = stops[i + 1];
    const steps = 15;
    for (let j = 0; j <= steps; j++) {
      const ratio = j / steps;
      const lat = start.offsetLat + (end.offsetLat - start.offsetLat) * ratio;
      const lng = start.offsetLng + (end.offsetLng - start.offsetLng) * ratio;
      const pos = generateOffset(hangzhouBaseLat, hangzhouBaseLng, lat, lng);
      pathPoints.push({
        order: pathPoints.length + 1,
        lat: pos.latitude,
        lng: pos.longitude,
      });
    }
  }

  for (const point of pathPoints) {
    fleetService.addRoutePathPoint(route.id, point.order, point.lat, point.lng);
  }

  return { route, stopIds, pathPoints };
}

function generateRoute2() {
  const route = fleetService.createRoute({
    route_name: "2路公交",
    route_code: "BUS002",
    start_stop: "火车东站",
    end_stop: "灵隐寺",
    speed_limit: 55,
    total_distance: 18.2,
  });

  const stops = [
    { name: "火车东站", offsetLat: 2000, offsetLng: 1000, arrival: 0 },
    { name: "新塘路", offsetLat: 1500, offsetLng: 500, arrival: 8 },
    { name: "庆春广场", offsetLat: 800, offsetLng: 0, arrival: 15 },
    { name: "凤起路", offsetLat: 200, offsetLng: -500, arrival: 22 },
    { name: "孩儿巷", offsetLat: -200, offsetLng: -800, arrival: 28 },
    { name: "武林门", offsetLat: -600, offsetLng: -1200, arrival: 35 },
    { name: "黄龙体育中心", offsetLat: -1000, offsetLng: -1800, arrival: 45 },
    { name: "浙大玉泉", offsetLat: -1400, offsetLng: -2200, arrival: 52 },
    { name: "灵隐寺", offsetLat: -1800, offsetLng: -2600, arrival: 60 },
  ];

  const stopIds = [];
  for (let i = 0; i < stops.length; i++) {
    const pos = generateOffset(
      hangzhouBaseLat,
      hangzhouBaseLng,
      stops[i].offsetLat,
      stops[i].offsetLng,
    );
    const stop = fleetService.createStop({
      stop_name: stops[i].name,
      latitude: pos.latitude,
      longitude: pos.longitude,
    });
    stopIds.push(stop.id);
    fleetService.addStopToRoute(route.id, stop.id, i + 1, stops[i].arrival);
  }

  const pathPoints = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const start = stops[i];
    const end = stops[i + 1];
    const steps = 15;
    for (let j = 0; j <= steps; j++) {
      const ratio = j / steps;
      const lat = start.offsetLat + (end.offsetLat - start.offsetLat) * ratio;
      const lng = start.offsetLng + (end.offsetLng - start.offsetLng) * ratio;
      const pos = generateOffset(hangzhouBaseLat, hangzhouBaseLng, lat, lng);
      pathPoints.push({
        order: pathPoints.length + 1,
        lat: pos.latitude,
        lng: pos.longitude,
      });
    }
  }

  for (const point of pathPoints) {
    fleetService.addRoutePathPoint(route.id, point.order, point.lat, point.lng);
  }

  return { route, stopIds, pathPoints };
}

function generateVehicles(route1, route2) {
  const vehicles = [
    {
      plate: "浙A·12345",
      driver: "张师傅",
      phone: "13800001234",
      routeId: route1.id,
    },
    {
      plate: "浙A·23456",
      driver: "李师傅",
      phone: "13800002345",
      routeId: route1.id,
    },
    {
      plate: "浙A·34567",
      driver: "王师傅",
      phone: "13800003456",
      routeId: route1.id,
    },
    {
      plate: "浙A·45678",
      driver: "赵师傅",
      phone: "13800004567",
      routeId: route2.id,
    },
    {
      plate: "浙A·56789",
      driver: "刘师傅",
      phone: "13800005678",
      routeId: route2.id,
    },
    {
      plate: "浙A·67890",
      driver: "陈师傅",
      phone: "13800006789",
      routeId: route2.id,
    },
  ];

  const result = [];
  for (const v of vehicles) {
    const vehicle = fleetService.createVehicle({
      plate_no: v.plate,
      driver_name: v.driver,
      driver_phone: v.phone,
      route_id: v.routeId,
    });
    result.push(vehicle);
  }

  return result;
}

function generateTrajectoriesForVehicle(
  vehicle,
  pathPoints,
  startDate,
  speedingDeviation,
  deviationDeviation,
) {
  const totalPoints = pathPoints.length;
  const tripDurationMinutes = 50;
  const pointIntervalSeconds = (tripDurationMinutes * 60) / totalPoints;

  let currentTime = new Date(startDate);
  currentTime.setHours(8, 0, 0, 0);

  for (let i = 0; i < totalPoints; i++) {
    const point = pathPoints[i];
    let lat = point.lat;
    let lng = point.lng;
    let speed = 25 + Math.random() * 20;
    let cameraOnline = 1;
    let gpsSignal = 1;

    if (speedingDeviation && i > 20 && i < 35) {
      speed = 55 + Math.random() * 15;
    }

    if (deviationDeviation && i > 40 && i < 55) {
      const offset = 60 + Math.random() * 40;
      const angle = Math.random() * Math.PI * 2;
      const latOffset = (offset * Math.cos(angle)) / 111000;
      const lngOffset =
        (offset * Math.sin(angle)) / (111000 * Math.cos((lat * Math.PI) / 180));
      lat += latOffset;
      lng += lngOffset;
    }

    if (vehicle.id === 4 && i > 70 && i < 80) {
      cameraOnline = 0;
    }

    const timestamp = new Date(
      currentTime.getTime() + i * pointIntervalSeconds * 1000,
    );

    trajectoryService.reportTrajectory(vehicle.id, {
      latitude: lat,
      longitude: lng,
      speed: speed,
      heading: 90 + Math.random() * 10 - 5,
      timestamp: timestamp.toISOString(),
      gps_signal: gpsSignal,
      camera_online: cameraOnline,
    });
  }

  currentTime.setHours(14, 0, 0, 0);
  for (let i = totalPoints - 1; i >= 0; i--) {
    const point = pathPoints[i];
    let lat = point.lat;
    let lng = point.lng;
    let speed = 25 + Math.random() * 20;
    let cameraOnline = 1;

    const idx = totalPoints - 1 - i;
    if (speedingDeviation && idx > 30 && idx < 50) {
      speed = 58 + Math.random() * 12;
    }

    const timestamp = new Date(
      currentTime.getTime() + idx * pointIntervalSeconds * 1000,
    );

    trajectoryService.reportTrajectory(vehicle.id, {
      latitude: lat,
      longitude: lng,
      speed: speed,
      heading: 270 + Math.random() * 10 - 5,
      timestamp: timestamp.toISOString(),
      gps_signal: 1,
      camera_online: cameraOnline,
    });
  }
}

function generateAdditionalAlarms() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const lateAlarms = [
    { plate: "浙A·23456", stopIdx: 3, lateMinutes: 8 },
    { plate: "浙A·34567", stopIdx: 5, lateMinutes: 12 },
    { plate: "浙A·56789", stopIdx: 4, lateMinutes: 6 },
  ];

  for (const alarm of lateAlarms) {
    const vehicle = fleetService.getVehicleByPlateNo(alarm.plate);
    if (!vehicle || !vehicle.route_id) continue;
    const route = fleetService.getRouteWithStops(vehicle.route_id);
    if (route && route.stops && route.stops[alarm.stopIdx]) {
      const stop = route.stops[alarm.stopIdx];
      alarmService.createAlarm({
        vehicle_id: vehicle.id,
        alarm_type: "late_arrival",
        alarm_level: "warning",
        title: `车辆晚点 - ${vehicle.plate_no}`,
        description: `到达 ${stop.stop_name} 晚点 ${alarm.lateMinutes} 分钟`,
        stop_id: stop.stop_id,
        stop_name: stop.stop_name,
        late_minutes: alarm.lateMinutes,
        trigger_time: new Date(
          today.getTime() + 9 * 3600000 + alarm.stopIdx * 5 * 60000,
        ).toISOString(),
      });
    }
  }

  const offlineVehicle = fleetService.getVehicleByPlateNo("浙A·67890");
  if (offlineVehicle) {
    const offlineAlarmTime = new Date(today.getTime() + 11 * 3600000);
    alarmService.createAlarm({
      vehicle_id: offlineVehicle.id,
      alarm_type: "vehicle_offline",
      alarm_level: "critical",
      title: `车辆离线 - ${offlineVehicle.plate_no}`,
      description: "车辆GPS信号丢失超过30秒，请立即联系司机确认",
      trigger_time: offlineAlarmTime.toISOString(),
    });
  }
}

function generateFences(route1, route2) {
  console.log("创建电子围栏...");

  const westLakeFenceCoords = [
    {
      latitude: hangzhouBaseLat - 1000 / 111000,
      longitude:
        hangzhouBaseLng +
        1000 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
    {
      latitude: hangzhouBaseLat - 1000 / 111000,
      longitude:
        hangzhouBaseLng +
        2500 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
    {
      latitude: hangzhouBaseLat - 2500 / 111000,
      longitude:
        hangzhouBaseLng +
        2500 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
    {
      latitude: hangzhouBaseLat - 2500 / 111000,
      longitude:
        hangzhouBaseLng +
        1000 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
  ];

  fenceService.createFence({
    route_id: route1.id,
    fence_name: "西湖景区禁行区",
    fence_type: "forbidden",
    coordinates: westLakeFenceCoords,
    enabled: 1,
    description: "西湖景区核心区域，公交车禁止进入",
  });

  const wulinFenceCoords = [
    {
      latitude: hangzhouBaseLat - 200 / 111000,
      longitude:
        hangzhouBaseLng -
        1200 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
    {
      latitude: hangzhouBaseLat - 200 / 111000,
      longitude:
        hangzhouBaseLng -
        500 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
    {
      latitude: hangzhouBaseLat + 500 / 111000,
      longitude:
        hangzhouBaseLng -
        500 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
    {
      latitude: hangzhouBaseLat + 500 / 111000,
      longitude:
        hangzhouBaseLng -
        1200 / (111000 * Math.cos((hangzhouBaseLat * Math.PI) / 180)),
    },
  ];

  fenceService.createFence({
    route_id: route2.id,
    fence_name: "武林商圈禁行区",
    fence_type: "forbidden",
    coordinates: wulinFenceCoords,
    enabled: 1,
    description: "武林商圈高峰期禁行区域",
  });

  console.log("  已创建 2 个电子围栏");
}

function generateTimePeriods(route1, route2) {
  console.log("创建禁行时段...");

  fenceService.createTimePeriod({
    route_id: route1.id,
    period_name: "午间休息时段",
    start_time: "12:00",
    end_time: "13:30",
    days_of_week: "0,1,2,3,4,5,6",
    enabled: 1,
    description: "午间司机休息时间，车辆应在停车场待命",
  });

  fenceService.createTimePeriod({
    route_id: route2.id,
    period_name: "夜间禁行时段",
    start_time: "22:00",
    end_time: "05:30",
    days_of_week: "0,1,2,3,4,5,6",
    enabled: 1,
    description: "夜间车辆停运时段",
  });

  fenceService.createTimePeriod({
    route_id: route1.id,
    period_name: "早高峰前禁行",
    start_time: "00:00",
    end_time: "06:00",
    days_of_week: "0,1,2,3,4,5,6",
    enabled: 1,
    description: "早班发车前的禁行时段",
  });

  console.log("  已创建 3 个禁行时段");
}

function generateFenceAndTimeAlarms(today) {
  console.log("生成围栏越界和禁行时段告警...");

  const fenceBreachAlarms = [
    { plate: "浙A·12345", fence_idx: 0, count: 2 },
    { plate: "浙A·56789", fence_idx: 1, count: 1 },
  ];

  for (const alarmConfig of fenceBreachAlarms) {
    const vehicle = fleetService.getVehicleByPlateNo(alarmConfig.plate);
    if (!vehicle) continue;

    const fences = fenceService.getFencesByRoute(vehicle.route_id);
    if (!fences || !fences[alarmConfig.fence_idx]) continue;

    const fence = fences[alarmConfig.fence_idx];

    for (let i = 0; i < alarmConfig.count; i++) {
      const alarmTime = new Date(
        today.getTime() + 9 * 3600000 + i * 7200000 + 1800000,
      );
      alarmService.createAlarm({
        vehicle_id: vehicle.id,
        alarm_type: "fence_breach",
        alarm_level: "serious",
        title: `车辆闯入禁行区域 - ${vehicle.plate_no}`,
        description: `车辆 ${vehicle.plate_no} 闯入禁行区域「${fence.fence_name}」`,
        fence_id: fence.id,
        fence_name: fence.fence_name,
        latitude: fence.coordinates[0] ? fence.coordinates[0].latitude : 0,
        longitude: fence.coordinates[0] ? fence.coordinates[0].longitude : 0,
        trigger_time: alarmTime.toISOString(),
      });
    }
  }

  const offHoursAlarms = [
    { plate: "浙A·34567", period_idx: 0, count: 1 },
    { plate: "浙A·45678", period_idx: 0, count: 2 },
  ];

  for (const alarmConfig of offHoursAlarms) {
    const vehicle = fleetService.getVehicleByPlateNo(alarmConfig.plate);
    if (!vehicle) continue;

    const periods = fenceService.getTimePeriodsByRoute(vehicle.route_id);
    if (!periods || !periods[alarmConfig.period_idx]) continue;

    const period = periods[alarmConfig.period_idx];

    for (let i = 0; i < alarmConfig.count; i++) {
      const alarmTime = new Date(
        today.getTime() + 12 * 3600000 + i * 1800000 + 900000,
      );
      alarmService.createAlarm({
        vehicle_id: vehicle.id,
        alarm_type: "off_hours_operation",
        alarm_level: "warning",
        title: `车辆禁行时段运行 - ${vehicle.plate_no}`,
        description: `车辆 ${vehicle.plate_no} 在禁行时段「${period.period_name}」(${period.start_time}-${period.end_time})内运行`,
        time_period_id: period.id,
        time_period_name: period.period_name,
        trigger_time: alarmTime.toISOString(),
      });
    }
  }

  console.log("  已生成围栏越界和禁行时段告警");
}

function generateDutyData(today) {
  console.log("生成值班人员数据...");

  const staffData = [
    {
      name: "王调度",
      phone: "13900000001",
      email: "wang@bus.com",
      role: "dispatcher",
    },
    {
      name: "李调度",
      phone: "13900000002",
      email: "li@bus.com",
      role: "dispatcher",
    },
    {
      name: "张组长",
      phone: "13900000003",
      email: "zhang@bus.com",
      role: "supervisor",
    },
    {
      name: "刘组长",
      phone: "13900000004",
      email: "liu@bus.com",
      role: "supervisor",
    },
    {
      name: "陈主管",
      phone: "13900000005",
      email: "chen@bus.com",
      role: "manager",
    },
    {
      name: "赵总监",
      phone: "13900000006",
      email: "zhao@bus.com",
      role: "director",
    },
  ];

  const staff = [];
  for (const s of staffData) {
    staff.push(
      dutyService.createStaff({
        staff_name: s.name,
        phone: s.phone,
        email: s.email,
        role: s.role,
        status: 1,
      }),
    );
  }
  console.log(`  已创建 ${staff.length} 名值班人员`);

  console.log("生成值班升级链配置...");
  const chains = [
    { name: "标准升级链-1到2", from: 1, to: 2, timeout: 30, priority: 1 },
    { name: "标准升级链-2到3", from: 2, to: 3, timeout: 20, priority: 1 },
    { name: "标准升级链-3到4", from: 3, to: 4, timeout: 15, priority: 1 },
    { name: "快速升级-紧急", from: 1, to: 3, timeout: 10, priority: 2 },
  ];
  for (const c of chains) {
    dutyService.createEscalationChain({
      chain_name: c.name,
      from_level: c.from,
      to_level: c.to,
      timeout_minutes: c.timeout,
      priority: c.priority,
    });
  }
  console.log(`  已创建 ${chains.length} 条升级链规则`);

  console.log("生成今日值班排班...");
  const todayStr = today.toISOString().split("T")[0];

  const schedules = [
    {
      staff_idx: 0,
      level: 1,
      start: "06:00",
      end: "14:00",
      types: ["speeding", "deviation", "late_arrival", "off_hours_operation"],
      levels: ["normal", "warning"],
    },
    {
      staff_idx: 1,
      level: 1,
      start: "14:00",
      end: "22:00",
      types: ["speeding", "deviation", "late_arrival", "off_hours_operation"],
      levels: ["normal", "warning"],
    },
    {
      staff_idx: 0,
      level: 1,
      start: "22:00",
      end: "06:00",
      types: ["speeding", "deviation", "late_arrival", "off_hours_operation"],
      levels: ["normal", "warning"],
    },
    {
      staff_idx: 2,
      level: 2,
      start: "06:00",
      end: "18:00",
      types: ["speeding", "deviation", "fence_breach", "vehicle_offline"],
      levels: ["warning", "serious"],
    },
    {
      staff_idx: 3,
      level: 2,
      start: "18:00",
      end: "06:00",
      types: ["speeding", "deviation", "fence_breach", "vehicle_offline"],
      levels: ["warning", "serious"],
    },
    {
      staff_idx: 4,
      level: 3,
      start: "08:00",
      end: "20:00",
      types: ["vehicle_offline", "fence_breach", "deviation"],
      levels: ["serious", "critical"],
    },
    {
      staff_idx: 3,
      level: 3,
      start: "20:00",
      end: "08:00",
      types: ["vehicle_offline", "fence_breach", "deviation"],
      levels: ["serious", "critical"],
    },
    {
      staff_idx: 5,
      level: 4,
      start: "00:00",
      end: "23:59",
      types: ["vehicle_offline", "fence_breach"],
      levels: ["critical"],
    },
  ];

  for (const sched of schedules) {
    dutyService.createSchedule({
      staff_id: staff[sched.staff_idx].id,
      duty_date: todayStr,
      start_time: sched.start,
      end_time: sched.end,
      duty_level: sched.level,
      alarm_types: sched.types,
      alarm_levels: sched.levels,
      notes: `等级${sched.level}值班 - ${sched.start} ~ ${sched.end}`,
    });
  }

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split("T")[0];
  for (let i = 0; i < 4; i++) {
    dutyService.createSchedule({
      staff_id: staff[i % 2].id,
      duty_date: yesterdayStr,
      start_time: i < 2 ? "06:00" : "14:00",
      end_time: i < 2 ? "14:00" : "22:00",
      duty_level: 1,
      alarm_types: [
        "speeding",
        "deviation",
        "late_arrival",
        "off_hours_operation",
      ],
      alarm_levels: ["normal", "warning"],
      notes: `昨日1级值班`,
    });
  }
  console.log(`  已创建 ${schedules.length + 4} 条值班排班记录`);
}

function seedData() {
  console.log("开始生成模拟数据...");

  db.pragma("foreign_keys = OFF");
  safeDelete("trajectories");
  safeDelete("alarms");
  safeDelete("tickets");
  safeDelete("vehicle_status");
  safeDelete("route_path_points");
  safeDelete("route_stops");
  safeDelete("stops");
  safeDelete("vehicles");
  safeDelete("routes");
  safeDelete("electronic_fences");
  safeDelete("restricted_time_periods");
  safeDelete("vehicle_fence_states");
  safeDelete("ticket_escalation_history");
  safeDelete("duty_schedule");
  safeDelete("duty_escalation_chain");
  safeDelete("duty_staff");
  db.pragma("foreign_keys = ON");

  console.log("创建线路1...");
  const route1Data = generateRoute1();

  console.log("创建线路2...");
  const route2Data = generateRoute2();

  generateFences(route1Data.route, route2Data.route);
  generateTimePeriods(route1Data.route, route2Data.route);

  console.log("创建车辆...");
  const vehicles = generateVehicles(route1Data.route, route2Data.route);

  console.log("生成轨迹数据...");
  const today = new Date();

  generateDutyData(today);

  const vehicleConfigs = [
    { idx: 0, speeding: false, deviation: false },
    { idx: 1, speeding: true, deviation: false },
    { idx: 2, speeding: false, deviation: true },
    { idx: 3, speeding: false, deviation: false },
    { idx: 4, speeding: true, deviation: true },
    { idx: 5, speeding: false, deviation: false },
  ];

  for (let i = 0; i < 6; i++) {
    const vehicle = vehicles[i];
    const config = vehicleConfigs[i];
    const pathPoints = i < 3 ? route1Data.pathPoints : route2Data.pathPoints;

    const formattedPath = pathPoints.map((p) => ({ lat: p.lat, lng: p.lng }));

    console.log(`  生成车辆 ${vehicle.plate_no} 的轨迹...`);
    generateTrajectoriesForVehicle(
      vehicle,
      formattedPath,
      today,
      config.speeding,
      config.deviation,
    );
  }

  console.log("生成额外告警数据...");
  generateAdditionalAlarms();
  generateFenceAndTimeAlarms(today);

  console.log("模拟数据生成完成！");
  console.log(`
  已生成:
  - 线路: 2 条
  - 站点: 17 个
  - 车辆: 6 辆
  - 电子围栏: 2 个
  - 禁行时段: 3 个
  - 值班人员: 6 名
  - 值班升级链: 4 条
  - 值班排班: 约 12 条
  - 轨迹点: 约 1200+ 个
  - 告警: 若干 (超速、偏航、晚点、离线、围栏越界、禁行时段运行)
  - 工单: 与告警对应(已自动派单给当班人员)
  `);
}

seedData();
