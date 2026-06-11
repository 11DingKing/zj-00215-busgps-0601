const express = require("express");
const router = express.Router();
const ticketService = require("../services/ticketService");

router.get("/", (req, res) => {
  try {
    const { status, vehicleId, alarmType, alarmLevel, page, pageSize } =
      req.query;

    const options = {
      status,
      vehicleId: vehicleId ? parseInt(vehicleId) : undefined,
      alarmType,
      alarmLevel,
      page: page ? parseInt(page) : 1,
      pageSize: pageSize ? parseInt(pageSize) : 20,
    };

    const result = ticketService.getAlarms(options);
    res.json(result);
  } catch (error) {
    console.error("获取告警列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/:id", (req, res) => {
  try {
    const alarmId = parseInt(req.params.id);
    const alarm = ticketService.getAlarmById(alarmId);

    if (!alarm) {
      return res.status(404).json({ error: "告警不存在" });
    }

    res.json(alarm);
  } catch (error) {
    console.error("获取告警详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

module.exports = router;
