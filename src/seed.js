const db = require("./db/database");
const fleetService = require("./services/fleetService");
const trajectoryService = require("./services/trajectoryService");
const alarmService = require("./services/alarmService");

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

function seedData() {
  console.log("开始生成模拟数据...");

  db.pragma("foreign_keys = OFF");
  db.exec(
    "DELETE FROM trajectories; DELETE FROM alarms; DELETE FROM tickets; DELETE FROM vehicle_status;",
  );
  db.exec(
    "DELETE FROM route_path_points; DELETE FROM route_stops; DELETE FROM stops;",
  );
  db.exec("DELETE FROM vehicles; DELETE FROM routes;");
  db.pragma("foreign_keys = ON");

  console.log("创建线路1...");
  const route1Data = generateRoute1();

  console.log("创建线路2...");
  const route2Data = generateRoute2();

  console.log("创建车辆...");
  const vehicles = generateVehicles(route1Data.route, route2Data.route);

  console.log("生成轨迹数据...");
  const today = new Date();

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

  console.log("模拟数据生成完成！");
  console.log(`
  已生成:
  - 线路: 2 条
  - 站点: 17 个
  - 车辆: 6 辆
  - 轨迹点: 约 1200+ 个
  - 告警: 若干 (超速、偏航、晚点、离线)
  - 工单: 与告警对应
  `);
}

seedData();
