const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const path = require("path");
const fs = require("fs");

const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = require("./db/database");
const alarmService = require("./services/alarmService");

const fleetRoutes = require("./routes/fleet");
const trajectoryRoutes = require("./routes/trajectories");
const alarmRoutes = require("./routes/alarms");
const ticketRoutes = require("./routes/tickets");
const statsRoutes = require("./routes/stats");
const fenceRoutes = require("./routes/fence");
const dutyRoutes = require("./routes/duty");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

app.get("/", (req, res) => {
  res.json({
    name: "公交车辆GPS监管平台",
    version: "1.0.0",
    description: "车辆轨迹监控与告警管理后端系统",
    endpoints: {
      fleet: "/api/fleet",
      trajectories: "/api/trajectories",
      alarms: "/api/alarms",
      tickets: "/api/tickets",
      stats: "/api/stats",
      fence: "/api/fence",
      duty: "/api/duty",
    },
  });
});

app.use("/api/fleet", fleetRoutes);
app.use("/api/trajectories", trajectoryRoutes);
app.use("/api/alarms", alarmRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/fence", fenceRoutes);
app.use("/api/duty", dutyRoutes);

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error("服务器错误:", err);
  res.status(500).json({ error: "服务器内部错误", message: err.message });
});

app.use((req, res) => {
  res.status(404).json({ error: "接口不存在" });
});

setInterval(() => {
  try {
    const offlineAlarms = alarmService.checkOfflineStatus();
    if (offlineAlarms.length > 0) {
      console.log(
        `[${new Date().toISOString()}] 检测到 ${offlineAlarms.length} 个离线告警`,
      );
      for (const alarm of offlineAlarms) {
        alarmService.createAlarm(alarm);
      }
    }
  } catch (error) {
    console.error("离线检测出错:", error);
  }
}, 10000);

setInterval(() => {
  try {
    const escalated = alarmService.escalateOverdueTickets();
    if (escalated > 0) {
      console.log(
        `[${new Date().toISOString()}] 升级了 ${escalated} 个超时工单`,
      );
    }
  } catch (error) {
    console.error("工单升级出错:", error);
  }
}, 60000);

app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║     公交车辆GPS监管平台后端服务已启动                    ║
╠══════════════════════════════════════════════════════════╣
║  服务地址: http://localhost:${PORT}                        ║
║  数据库: SQLite (data/busgps.db)                        ║
╠══════════════════════════════════════════════════════════╣
║  主要API接口:                                            ║
║    - 车辆/线路/站点:  /api/fleet                         ║
║    - 轨迹上报/查询:  /api/trajectories                   ║
║    - 告警查询:       /api/alarms                         ║
║    - 工单管理:       /api/tickets                        ║
║    - 统计分析:       /api/stats                          ║
║    - 围栏/禁行时段:  /api/fence                          ║
║    - 值班管理:       /api/duty                           ║
╚══════════════════════════════════════════════════════════╝
  `);
});

module.exports = app;
