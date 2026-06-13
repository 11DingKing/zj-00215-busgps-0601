const express = require("express");
const router = express.Router();
const dutyService = require("../services/dutyService");

router.get("/staff", (req, res) => {
  try {
    const { status } = req.query;
    const options = {};
    if (status !== undefined) {
      options.status = parseInt(status);
    }
    const staff = dutyService.getAllStaff(options);
    res.json(staff);
  } catch (error) {
    console.error("获取值班人员列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/staff/:id", (req, res) => {
  try {
    const staffId = parseInt(req.params.id);
    const staff = dutyService.getStaffById(staffId);
    if (!staff) {
      return res.status(404).json({ error: "值班人员不存在" });
    }
    res.json(staff);
  } catch (error) {
    console.error("获取值班人员详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/staff", (req, res) => {
  try {
    const { staff_name, phone, email, role, status } = req.body;
    if (!staff_name) {
      return res.status(400).json({ error: "请提供值班人员姓名" });
    }
    const staff = dutyService.createStaff({
      staff_name,
      phone,
      email,
      role,
      status,
    });
    res.json({ success: true, staff });
  } catch (error) {
    console.error("创建值班人员失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.put("/staff/:id", (req, res) => {
  try {
    const staffId = parseInt(req.params.id);
    const { staff_name, phone, email, role, status } = req.body;
    const staff = dutyService.updateStaff(staffId, {
      staff_name,
      phone,
      email,
      role,
      status,
    });
    if (!staff) {
      return res.status(404).json({ error: "值班人员不存在" });
    }
    res.json({ success: true, staff });
  } catch (error) {
    console.error("更新值班人员失败:", error);
    res.status(500).json({ error: "更新失败", message: error.message });
  }
});

router.delete("/staff/:id", (req, res) => {
  try {
    const staffId = parseInt(req.params.id);
    dutyService.deleteStaff(staffId);
    res.json({ success: true });
  } catch (error) {
    console.error("删除值班人员失败:", error);
    res.status(500).json({ error: "删除失败", message: error.message });
  }
});

router.get("/schedules", (req, res) => {
  try {
    const { staffId, startDate, endDate, dutyDate, dutyLevel } = req.query;
    const options = {
      staffId: staffId ? parseInt(staffId) : undefined,
      startDate,
      endDate,
      dutyDate,
      dutyLevel: dutyLevel !== undefined ? parseInt(dutyLevel) : undefined,
    };
    const schedules = dutyService.getSchedules(options);
    res.json(schedules);
  } catch (error) {
    console.error("获取值班计划列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/schedules/:id", (req, res) => {
  try {
    const scheduleId = parseInt(req.params.id);
    const schedule = dutyService.getScheduleById(scheduleId);
    if (!schedule) {
      return res.status(404).json({ error: "值班计划不存在" });
    }
    res.json(schedule);
  } catch (error) {
    console.error("获取值班计划详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/schedules", (req, res) => {
  try {
    const {
      staff_id,
      duty_date,
      start_time,
      end_time,
      duty_level,
      alarm_types,
      alarm_levels,
      notes,
    } = req.body;

    if (!staff_id || !duty_date || !start_time || !end_time) {
      return res
        .status(400)
        .json({ error: "请提供值班人员、日期、开始和结束时间" });
    }

    const schedule = dutyService.createSchedule({
      staff_id,
      duty_date,
      start_time,
      end_time,
      duty_level,
      alarm_types,
      alarm_levels,
      notes,
    });
    res.json({ success: true, schedule });
  } catch (error) {
    console.error("创建值班计划失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.post("/schedules/batch", (req, res) => {
  try {
    const { schedules } = req.body;
    if (!Array.isArray(schedules) || schedules.length === 0) {
      return res.status(400).json({ error: "请提供值班计划数组" });
    }

    const results = [];
    for (const sched of schedules) {
      if (
        !sched.staff_id ||
        !sched.duty_date ||
        !sched.start_time ||
        !sched.end_time
      ) {
        continue;
      }
      const schedule = dutyService.createSchedule(sched);
      results.push(schedule);
    }

    res.json({ success: true, count: results.length, schedules: results });
  } catch (error) {
    console.error("批量创建值班计划失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.put("/schedules/:id", (req, res) => {
  try {
    const scheduleId = parseInt(req.params.id);
    const {
      staff_id,
      duty_date,
      start_time,
      end_time,
      duty_level,
      alarm_types,
      alarm_levels,
      notes,
    } = req.body;

    const schedule = dutyService.updateSchedule(scheduleId, {
      staff_id,
      duty_date,
      start_time,
      end_time,
      duty_level,
      alarm_types,
      alarm_levels,
      notes,
    });
    if (!schedule) {
      return res.status(404).json({ error: "值班计划不存在" });
    }
    res.json({ success: true, schedule });
  } catch (error) {
    console.error("更新值班计划失败:", error);
    res.status(500).json({ error: "更新失败", message: error.message });
  }
});

router.delete("/schedules/:id", (req, res) => {
  try {
    const scheduleId = parseInt(req.params.id);
    dutyService.deleteSchedule(scheduleId);
    res.json({ success: true });
  } catch (error) {
    console.error("删除值班计划失败:", error);
    res.status(500).json({ error: "删除失败", message: error.message });
  }
});

router.get("/on-duty", (req, res) => {
  try {
    const { timestamp, alarmType, alarmLevel } = req.query;
    const ts = timestamp || new Date().toISOString();
    const staff = dutyService.findOnDutyStaff(ts, alarmType, alarmLevel);
    res.json({ on_duty: staff !== null, staff });
  } catch (error) {
    console.error("查询当班人员失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/escalation-chains", (req, res) => {
  try {
    const chains = dutyService.getAllEscalationChains();
    res.json(chains);
  } catch (error) {
    console.error("获取升级链列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/escalation-chains", (req, res) => {
  try {
    const { chain_name, from_level, to_level, timeout_minutes, priority } =
      req.body;
    if (
      !chain_name ||
      from_level === undefined ||
      to_level === undefined ||
      !timeout_minutes
    ) {
      return res
        .status(400)
        .json({ error: "请提供升级链名称、起始等级、目标等级和超时时间" });
    }

    const chain = dutyService.createEscalationChain({
      chain_name,
      from_level,
      to_level,
      timeout_minutes,
      priority,
    });
    res.json({ success: true, chain });
  } catch (error) {
    console.error("创建升级链失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.put("/escalation-chains/:id", (req, res) => {
  try {
    const chainId = parseInt(req.params.id);
    const { chain_name, from_level, to_level, timeout_minutes, priority } =
      req.body;
    const chain = dutyService.updateEscalationChain(chainId, {
      chain_name,
      from_level,
      to_level,
      timeout_minutes,
      priority,
    });
    if (!chain) {
      return res.status(404).json({ error: "升级链不存在" });
    }
    res.json({ success: true, chain });
  } catch (error) {
    console.error("更新升级链失败:", error);
    res.status(500).json({ error: "更新失败", message: error.message });
  }
});

router.delete("/escalation-chains/:id", (req, res) => {
  try {
    const chainId = parseInt(req.params.id);
    dutyService.deleteEscalationChain(chainId);
    res.json({ success: true });
  } catch (error) {
    console.error("删除升级链失败:", error);
    res.status(500).json({ error: "删除失败", message: error.message });
  }
});

router.get("/tickets/:ticketId/escalation-history", (req, res) => {
  try {
    const ticketId = parseInt(req.params.ticketId);
    const history = dutyService.getEscalationHistory(ticketId);
    res.json(history);
  } catch (error) {
    console.error("获取升级历史失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

module.exports = router;
