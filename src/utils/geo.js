function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function pointToLineDistance(px, py, x1, y1, x2, y2) {
  const A = px - x1;
  const B = py - y1;
  const C = x2 - x1;
  const D = y2 - y1;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;

  if (lenSq !== 0) param = dot / lenSq;

  let nearestLat, nearestLng;

  if (param < 0) {
    nearestLat = x1;
    nearestLng = y1;
  } else if (param > 1) {
    nearestLat = x2;
    nearestLng = y2;
  } else {
    nearestLat = x1 + param * C;
    nearestLng = y1 + param * D;
  }

  return haversineDistance(px, py, nearestLat, nearestLng);
}

function distanceToRoutePath(lat, lng, pathPoints) {
  if (!pathPoints || pathPoints.length < 2) {
    return { distance: Infinity, nearestPoint: null };
  }

  let minDistance = Infinity;
  let nearestPoint = null;

  for (let i = 0; i < pathPoints.length - 1; i++) {
    const p1 = pathPoints[i];
    const p2 = pathPoints[i + 1];

    const dist = pointToLineDistance(
      lat,
      lng,
      p1.latitude,
      p1.longitude,
      p2.latitude,
      p2.longitude,
    );

    if (dist < minDistance) {
      minDistance = dist;
      nearestPoint = p1;
    }
  }

  return { distance: minDistance, nearestPoint };
}

function getAlarmLevelByType(alarmType) {
  const levels = {
    speeding: "warning",
    deviation: "warning",
    late_arrival: "normal",
    camera_offline: "serious",
    gps_offline: "serious",
    vehicle_offline: "critical",
  };
  return levels[alarmType] || "normal";
}

module.exports = {
  haversineDistance,
  pointToLineDistance,
  distanceToRoutePath,
  getAlarmLevelByType,
};
