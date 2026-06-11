const express = require("express");
const router = express.Router();
const fleetService = require("../services/fleetService");

router.get("/vehicles", (req, res) => {
  try {
    const { status, routeId, page, pageSize } = req.query;

    const options = {
      status,
      routeId: routeId ? parseInt(routeId) : undefined,
      page: page ? parseInt(page) : 1,
      pageSize: pageSize ? parseInt(pageSize) : 20,
    };

    const result = fleetService.getVehicles(options);
    res.json(result);
  } catch (error) {
    console.error("获取车辆列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/vehicles/:id", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.id);
    const vehicle = fleetService.getVehicleById(vehicleId);

    if (!vehicle) {
      return res.status(404).json({ error: "车辆不存在" });
    }

    res.json(vehicle);
  } catch (error) {
    console.error("获取车辆详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/vehicles", (req, res) => {
  try {
    const { plate_no, driver_name, driver_phone, route_id } = req.body;

    if (!plate_no) {
      return res.status(400).json({ error: "车牌号不能为空" });
    }

    const existing = fleetService.getVehicleByPlateNo(plate_no);
    if (existing) {
      return res.status(400).json({ error: "车牌号已存在" });
    }

    const vehicle = fleetService.createVehicle({
      plate_no,
      driver_name,
      driver_phone,
      route_id,
    });

    res.json({ success: true, vehicle });
  } catch (error) {
    console.error("创建车辆失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.put("/vehicles/:id", (req, res) => {
  try {
    const vehicleId = parseInt(req.params.id);
    const vehicle = fleetService.updateVehicle(vehicleId, req.body);

    if (!vehicle) {
      return res.status(404).json({ error: "车辆不存在" });
    }

    res.json({ success: true, vehicle });
  } catch (error) {
    console.error("更新车辆失败:", error);
    res.status(500).json({ error: "更新失败", message: error.message });
  }
});

router.get("/routes", (req, res) => {
  try {
    const routes = fleetService.getRoutes();
    res.json(routes);
  } catch (error) {
    console.error("获取线路列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/routes/:id", (req, res) => {
  try {
    const routeId = parseInt(req.params.id);
    const route = fleetService.getRouteWithStops(routeId);

    if (!route) {
      return res.status(404).json({ error: "线路不存在" });
    }

    res.json(route);
  } catch (error) {
    console.error("获取线路详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/routes", (req, res) => {
  try {
    const {
      route_name,
      route_code,
      start_stop,
      end_stop,
      speed_limit,
      total_distance,
    } = req.body;

    if (!route_name || !route_code) {
      return res.status(400).json({ error: "线路名称和线路编号不能为空" });
    }

    const route = fleetService.createRoute({
      route_name,
      route_code,
      start_stop,
      end_stop,
      speed_limit,
      total_distance,
    });

    res.json({ success: true, route });
  } catch (error) {
    console.error("创建线路失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

router.get("/stops", (req, res) => {
  try {
    const stops = fleetService.getStops();
    res.json(stops);
  } catch (error) {
    console.error("获取站点列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/stops/:id", (req, res) => {
  try {
    const stopId = parseInt(req.params.id);
    const stop = fleetService.getStopById(stopId);

    if (!stop) {
      return res.status(404).json({ error: "站点不存在" });
    }

    res.json(stop);
  } catch (error) {
    console.error("获取站点详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.post("/stops", (req, res) => {
  try {
    const { stop_name, latitude, longitude } = req.body;

    if (!stop_name || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: "站点名称和坐标不能为空" });
    }

    const stop = fleetService.createStop({ stop_name, latitude, longitude });
    res.json({ success: true, stop });
  } catch (error) {
    console.error("创建站点失败:", error);
    res.status(500).json({ error: "创建失败", message: error.message });
  }
});

module.exports = router;
