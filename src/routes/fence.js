const express = require("express");
const router = express.Router();
const fenceService = require("../services/fenceService");

router.get("/fences", (req, res) => {
  try {
    const { routeId, enabled, page, pageSize } = req.query;

    const options = {
      routeId: routeId !== undefined ? parseInt(routeId) : undefined,
      enabled:
        enabled !== undefined
          ? enabled === "true" || enabled === "1"
          : undefined,
      page: page ? parseInt(page) : 1,
      pageSize: pageSize ? parseInt(pageSize) : 20,
    };

    const result = fenceService.getFences(options);
    res.json(result);
  } catch (error) {
    console.error("获取围栏列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/fences/:id", (req, res) => {
  try {
    const fenceId = parseInt(req.params.id);
    const fence = fenceService.getFenceById(fenceId);

    if (!fence) {
      return res.status(404).json({ error: "围栏不存在" });
    }

    res.json(fence);
  } catch (error) {
    console.error("获取围栏详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/fences", (req, res) => {
  try {
    const {
      route_id,
      fence_name,
      fence_type,
      coordinates,
      radius,
      enabled,
      description,
    } = req.body;

    if (!fence_name) {
      return res.status(400).json({ error: "围栏名称不能为空" });
    }
    if (!coordinates) {
      return res.status(400).json({ error: "围栏坐标不能为空" });
    }

    const fence = fenceService.createFence({
      route_id,
      fence_name,
      fence_type,
      coordinates,
      radius,
      enabled,
      description,
    });

    res.json({ success: true, fence });
  } catch (error) {
    console.error("创建围栏失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.put("/fences/:id", (req, res) => {
  try {
    const fenceId = parseInt(req.params.id);
    const fence = fenceService.updateFence(fenceId, req.body);

    if (!fence) {
      return res.status(404).json({ error: "围栏不存在" });
    }

    res.json({ success: true, fence });
  } catch (error) {
    console.error("更新围栏失败:", error);
    res.status(500).json({ error: "更新失败", message: error.message });
  }
});

router.delete("/fences/:id", (req, res) => {
  try {
    const fenceId = parseInt(req.params.id);
    const success = fenceService.deleteFence(fenceId);

    if (!success) {
      return res.status(404).json({ error: "围栏不存在" });
    }

    res.json({ success: true, message: "删除成功" });
  } catch (error) {
    console.error("删除围栏失败:", error);
    res.status(500).json({ error: "删除失败", message: error.message });
  }
});

router.get("/time-periods", (req, res) => {
  try {
    const { routeId, enabled, page, pageSize } = req.query;

    const options = {
      routeId: routeId !== undefined ? parseInt(routeId) : undefined,
      enabled:
        enabled !== undefined
          ? enabled === "true" || enabled === "1"
          : undefined,
      page: page ? parseInt(page) : 1,
      pageSize: pageSize ? parseInt(pageSize) : 20,
    };

    const result = fenceService.getTimePeriods(options);
    res.json(result);
  } catch (error) {
    console.error("获取禁行时段列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/time-periods/:id", (req, res) => {
  try {
    const periodId = parseInt(req.params.id);
    const period = fenceService.getTimePeriodById(periodId);

    if (!period) {
      return res.status(404).json({ error: "禁行时段不存在" });
    }

    res.json(period);
  } catch (error) {
    console.error("获取禁行时段详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/time-periods", (req, res) => {
  try {
    const {
      route_id,
      period_name,
      start_time,
      end_time,
      days_of_week,
      enabled,
      description,
    } = req.body;

    if (!period_name) {
      return res.status(400).json({ error: "时段名称不能为空" });
    }
    if (!start_time || !end_time) {
      return res.status(400).json({ error: "开始时间和结束时间不能为空" });
    }

    const period = fenceService.createTimePeriod({
      route_id,
      period_name,
      start_time,
      end_time,
      days_of_week,
      enabled,
      description,
    });

    res.json({ success: true, period });
  } catch (error) {
    console.error("创建禁行时段失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.put("/time-periods/:id", (req, res) => {
  try {
    const periodId = parseInt(req.params.id);
    const period = fenceService.updateTimePeriod(periodId, req.body);

    if (!period) {
      return res.status(404).json({ error: "禁行时段不存在" });
    }

    res.json({ success: true, period });
  } catch (error) {
    console.error("更新禁行时段失败:", error);
    res.status(500).json({ error: "更新失败", message: error.message });
  }
});

router.delete("/time-periods/:id", (req, res) => {
  try {
    const periodId = parseInt(req.params.id);
    const success = fenceService.deleteTimePeriod(periodId);

    if (!success) {
      return res.status(404).json({ error: "禁行时段不存在" });
    }

    res.json({ success: true, message: "删除成功" });
  } catch (error) {
    console.error("删除禁行时段失败:", error);
    res.status(500).json({ error: "删除失败", message: error.message });
  }
});

module.exports = router;
