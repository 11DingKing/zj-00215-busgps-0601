const express = require("express");
const router = express.Router();
const trajectoryService = require("../services/trajectoryService");
const fleetService = require("../services/fleetService");

router.post("/report", (req, res) => {
  try {
    const {
      plate_no,
      latitude,
      longitude,
      speed,
      heading,
      timestamp,
      gps_signal,
      camera_online,
    } = req.body;

    if (!plate_no || latitude === undefined || longitude === undefined) {
      return res
        .status(400)
        .json({ error: "缺少必要参数: plate_no, latitude, longitude" });
    }

    const vehicle = fleetService.getVehicleByPlateNo(plate_no);
    if (!vehicle) {
      return res.status(404).json({ error: "车辆不存在" });
    }

    const result = trajectoryService.reportTrajectory(vehicle.id, {
      latitude,
      longitude,
      speed: speed || 0,
      heading: heading || 0,
      timestamp: timestamp || new Date().toISOString(),
      gps_signal: gps_signal !== undefined ? gps_signal : 1,
      camera_online: camera_online !== undefined ? camera_online : 1,
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error("轨迹上报失败:", error);
    res.status(500).json({ error: "上报失败", message: error.message });
  }
});

router.post("/report/:vehicleId", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.vehicleId);
    const {
      latitude,
      longitude,
      speed,
      heading,
      timestamp,
      gps_signal,
      camera_online,
    } = req.body;

    if (latitude === undefined || longitude === undefined) {
      return res
        .status(400)
        .json({ error: "缺少必要参数: latitude, longitude" });
    }

    const vehicle = fleetService.getVehicleById(vehicleId);
    if (!vehicle) {
      return res.status(404).json({ error: "车辆不存在" });
    }

    const result = trajectoryService.reportTrajectory(vehicleId, {
      latitude,
      longitude,
      speed: speed || 0,
      heading: heading || 0,
      timestamp: timestamp || new Date().toISOString(),
      gps_signal: gps_signal !== undefined ? gps_signal : 1,
      camera_online: camera_online !== undefined ? camera_online : 1,
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error("轨迹上报失败:", error);
    res.status(500).json({ error: "上报失败", message: error.message });
  }
});

router.get("/latest", (req, res) => {
  try {
    const trajectories = trajectoryService.getLatestTrajectories();
    res.json(trajectories);
  } catch (error) {
    console.error("获取实时轨迹失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/vehicle/:vehicleId", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.vehicleId);
    const { startTime, endTime } = req.query;

    const trajectories = trajectoryService.getVehicleTrajectory(
      vehicleId,
      startTime,
      endTime,
    );
    res.json(trajectories);
  } catch (error) {
    console.error("获取车辆轨迹失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/vehicle/:vehicleId/latest", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.vehicleId);
    const position = trajectoryService.getVehicleLatestPosition(vehicleId);

    if (!position) {
      return res.status(404).json({ error: "车辆位置信息不存在" });
    }

    res.json(position);
  } catch (error) {
    console.error("获取车辆最新位置失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

module.exports = router;
