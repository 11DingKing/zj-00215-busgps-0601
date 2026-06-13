const express = require("express");
const router = express.Router();
const statsService = require("../services/statsService");

router.get("/dashboard", (req, res) => {
  try {
    const { date } = req.query;
    const stats = statsService.getDashboardStats(date);
    res.json(stats);
  } catch (error) {
    console.error("获取仪表盘统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/alarms/vehicle", (req, res) => {
  try {
    const { date } = req.query;
    const stats = statsService.getDailyAlarmStats(date);
    res.json(stats);
  } catch (error) {
    console.error("获取车辆告警统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/alarms/route", (req, res) => {
  try {
    const { date } = req.query;
    const stats = statsService.getRouteAlarmStats(date);
    res.json(stats);
  } catch (error) {
    console.error("获取线路告警统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/alarms/types", (req, res) => {
  try {
    const { date } = req.query;
    const distribution = statsService.getAlarmTypeDistribution(date);
    res.json(distribution);
  } catch (error) {
    console.error("获取告警类型分布失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/speed", (req, res) => {
  try {
    const { date } = req.query;
    const stats = statsService.getVehicleSpeedStats(date);
    res.json(stats);
  } catch (error) {
    console.error("获取速度统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/speed/:vehicleId", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.vehicleId);
    const { date } = req.query;
    const stats = statsService.getAverageSpeed(vehicleId, date);
    res.json(stats);
  } catch (error) {
    console.error("获取车辆速度统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/on-time", (req, res) => {
  try {
    const { date } = req.query;
    const stats = statsService.getOnTimeStats(date);
    res.json(stats);
  } catch (error) {
    console.error("获取准点率统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/on-time/:vehicleId", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.vehicleId);
    const { date } = req.query;
    const stats = statsService.getOnTimeRate(vehicleId, date);
    res.json(stats);
  } catch (error) {
    console.error("获取车辆准点率失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/problem-vehicles", (req, res) => {
  try {
    const { date } = req.query;
    const result = statsService.getProblemVehicles(date);
    res.json(result);
  } catch (error) {
    console.error("获取问题车辆失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/duty/staff", (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const stats = statsService.getDutyStaffStats(startDate, endDate);
    res.json(stats);
  } catch (error) {
    console.error("获取值班人员统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/duty/monthly", (req, res) => {
  try {
    const { year, month } = req.query;
    const y = year ? parseInt(year) : undefined;
    const m = month ? parseInt(month) : undefined;
    const stats = statsService.getDutyMonthlyStats(y, m);
    res.json(stats);
  } catch (error) {
    console.error("获取月度值班统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

module.exports = router;
