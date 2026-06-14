# 公交车辆GPS监管平台 — 架构梳理

## 一、系统总览

本系统是一套公交车辆轨迹监管后端，核心职责是：**接入车辆按秒上报的GPS位置/速度数据，与计划路线实时比对，判定偏航/超速/晚点/离线/围栏越界/禁行时段运行等告警，并将告警自动转为工单、派给当班人员处置，超时未处置则逐级升级**。

---

## 二、数据流动全景图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              车载终端 (每秒上报)                              │
│  POST /api/trajectories/report                                              │
│  { plate_no, latitude, longitude, speed, heading, gps_signal, camera_online}│
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                       trajectories.js (路由层)                               │
│  1. 校验参数，根据 plate_no 查出 vehicle_id                                  │
│  2. 调用 trajectoryService.reportTrajectory(vehicleId, data)                │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                  trajectoryService.reportTrajectory()                        │
│                                                                             │
│  ① 写入 trajectories 表（原始轨迹点落库）                                    │
│  ② 调用 updateVehicleStatus() → 更新 vehicle_status 表                      │
│     └→ updateNextStop() → 根据最近站点更新 last_stop_id / next_stop_id       │
│  ③ 调用 alarmService.processAlarmsFromTrajectory() → 实时告警判定（见第三节） │
│  ④ 额外检测: camera_online === 0 → 生成 camera_offline 告警                 │
│  ⑤ 返回 { success: true, alarms: N }                                        │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                    ┌──────────────┴───────────────┐
                    │                              │
                    ▼                              ▼
┌──────────────────────────┐    ┌─────────────────────────────────────────────┐
│   定时任务 (app.js)       │    │   alarmService.processAlarmsFromTrajectory() │
│                          │    │                                              │
│  每10秒:                 │    │  顺序执行 5 项检测:                           │
│  checkOfflineStatus()    │    │    ① checkSpeeding()    → 超速               │
│  → vehicle_offline 告警   │    │    ② checkDeviation()   → 偏航               │
│                          │    │    ③ checkLateArrival()  → 晚点               │
│  每60秒:                 │    │    ④ checkFenceBreach()  → 围栏越界           │
│  escalateOverdueTickets()│    │    ⑤ checkOffHoursOperation() → 禁行时段运行  │
│  → 工单自动升级           │    │                                              │
└──────────┬───────────────┘    └──────────────────┬──────────────────────────┘
           │                                       │
           │              告警产出                   │
           └───────────────┬───────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                      alarmService.createAlarm()                              │
│                                                                             │
│  ① 写入 alarms 表 (status='pending')                                        │
│  ② 立即调用 createTicketFromAlarm() → 自动生成工单                           │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    alarmService.createTicketFromAlarm()                      │
│                                                                             │
│  ① 调用 dutyService.findOnDutyStaff() → 查当班人员                          │
│  ② 写入 tickets 表 (status='open', 指派 assigned_staff_id)                   │
│  ③ 回写 alarms.ticket_id                                                    │
│  ④ 调用 dutyService.recordEscalation() → 记录派单历史                        │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                    ┌──────────────┴──────────────┐
                    │                             │
                    ▼                             ▼
┌──────────────────────────┐    ┌─────────────────────────────────────────────┐
│   人工处置 (API)          │    │   自动升级 (每60秒定时扫描)                    │
│                          │    │                                              │
│  PUT /api/tickets/:id/   │    │  alarmService.escalateOverdueTickets()       │
│    handle → 处置中        │    │                                              │
│  PUT /api/tickets/:id/   │    │  ① 查所有 status IN ('open','processing')   │
│    close  → 已关闭        │    │  ② 计算超时: 当前时间 - 上次操作时间           │
│                          │    │  ③ 超时 → 找下一级值班人员                     │
│  ticket 状态流转:         │    │  ④ 更新 ticket 指派 + 升级告警等级             │
│  open → processing →     │    │  ⑤ 记录升级历史                               │
│        closed            │    │                                              │
└──────────────────────────┘    └─────────────────────────────────────────────┘
```

---

## 三、告警判定详解

每一条轨迹上报后，[processAlarmsFromTrajectory](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L449-L494) 依次执行以下 5 项检测。此外还有 2 项由其他机制触发的告警。

### 3.1 超速 (speeding)

| 项目 | 说明 |
|------|------|
| 检测入口 | [checkSpeeding](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L17-L56) |
| 比较对象 | 当前速度 vs 车辆所属线路的 `routes.speed_limit` |
| 告警等级 | 超速 < 20% → `warning`；超速 ≥ 20% → `serious` |
| 冷却机制 | 同一车辆 60 秒内不重复触发同类型告警 |
| 几何计算 | 无，纯数值比较 |

### 3.2 偏航 (deviation)

| 项目 | 说明 |
|------|------|
| 检测入口 | [checkDeviation](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L58-L121) |
| 比较对象 | 当前经纬度 vs `route_path_points` 规划路线 |
| 算法 | [distanceToRoutePath](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/utils/geo.js#L44-L72)：遍历路径相邻点对，计算点到每段线段的垂直距离（[pointToLineDistance](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/utils/geo.js#L16-L42)），取最小值 |
| 偏航阈值 | 50 米 (`DEVIATION_THRESHOLD`) |
| 告警等级 | 50~100m → `warning`；100~200m → `serious`；> 200m → `critical` |
| 冷却机制 | 同一车辆 60 秒内不重复触发 |

### 3.3 晚点 (late_arrival)

| 项目 | 说明 |
|------|------|
| 检测入口 | [checkLateArrival](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L123-L213) |
| 比较对象 | 已运行时长 vs 下一站计划到达偏移量 `route_stops.scheduled_arrival_offset` |
| 计算逻辑 | ① 从 `vehicle_status.next_stop_id` 取下一站；② 取当日首条轨迹时间作为行程起点；③ 已运行分钟数 - `scheduled_arrival_offset` = 晚点分钟数 |
| 晚点阈值 | 5 分钟 (`LATE_THRESHOLD_MINUTES`) |
| 去重逻辑 | 同一车辆同一站点只保留一条 `pending` 状态的晚点告警 |
| 距离排除 | 若车辆距下一站 < 50 米（已到站），不触发 |

### 3.4 围栏越界 (fence_breach)

| 项目 | 说明 |
|------|------|
| 检测入口 | [checkFenceBreach](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L215-L263) |
| 比较对象 | 当前位置 vs `electronic_fences` 围栏区域 |
| 围栏类型 | 多边形围栏 → [isPointInPolygon](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/utils/geo.js#L88-L109)（射线法）；圆形围栏 → [isPointInCircle](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/utils/geo.js#L111-L114)（Haversine 距离） |
| 触发条件 | 车辆从围栏外进入围栏内（`!wasInside && isInside`，状态翻转） |
| 状态追踪 | `vehicle_fence_states` 表记录每辆车在每个围栏的内外状态 |
| 告警等级 | 固定 `serious` |
| 冷却机制 | 同一车辆同一围栏 300 秒内不重复触发 |

### 3.5 禁行时段运行 (off_hours_operation)

| 项目 | 说明 |
|------|------|
| 检测入口 | [checkOffHoursOperation](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L265-L298) |
| 比较对象 | 当前时间 vs `restricted_time_periods` 禁行时段 |
| 匹配逻辑 | [isTimeInPeriod](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/utils/geo.js#L116-L139)：判断当前时刻是否落在禁行时段内，同时校验星期 |
| 前置条件 | 车辆速度 > 1 km/h（静止不动不触发） |
| 告警等级 | 固定 `warning` |
| 冷却机制 | 同一车辆同一时段 600 秒内不重复触发 |

### 3.6 车辆离线 (vehicle_offline)

| 项目 | 说明 |
|------|------|
| 检测入口 | [checkOfflineStatus](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L300-L353) |
| 触发方式 | **定时轮询**（[app.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/app.js#L73-L87) 中 `setInterval` 每 10 秒执行一次），非实时触发 |
| 判定逻辑 | `vehicle_status.last_update` 距当前时间超过 30 秒 (`OFFLINE_THRESHOLD_SECONDS`) 且当前标记为在线 |
| 副作用 | 将 `vehicle_status.online` 置为 0 |
| 告警等级 | 固定 `critical` |
| 去重逻辑 | 同一车辆只保留一条 `pending` 状态的离线告警 |

### 3.7 摄像头离线 (camera_offline)

| 项目 | 说明 |
|------|------|
| 检测入口 | [reportTrajectory](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/trajectoryService.js#L43-L66) 中额外检测 |
| 触发条件 | 上报数据中 `camera_online === 0` |
| 告警等级 | 固定 `serious` |
| 去重逻辑 | 同一车辆只保留一条 `pending` 状态的摄像头离线告警 |

### 告警等级一览

| 告警类型 | 默认等级 | 等级规则 |
|----------|----------|----------|
| speeding | warning / serious | 依超速幅度动态判定 |
| deviation | warning / serious / critical | 依偏航距离动态判定 |
| late_arrival | normal | 固定 |
| fence_breach | serious | 固定 |
| off_hours_operation | warning | 固定 |
| vehicle_offline | critical | 固定 |
| camera_offline | serious | 固定 |

---

## 四、告警 → 工单：自动派单

告警产生后，[createAlarm](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L355-L390) 在写入 `alarms` 表后立即调用 [createTicketFromAlarm](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L392-L447)，流程如下：

```
告警产生 → createAlarm()
              │
              ├─ 1. INSERT INTO alarms (status='pending')
              │
              └─ 2. createTicketFromAlarm()
                      │
                      ├─ a. findOnDutyStaff(trigger_time, alarm_type, alarm_level)
                      │     │
                      │     ├─ 查 duty_schedule: 匹配日期 + 时间段 + 在岗人员
                      │     ├─ 优先匹配 alarm_types / alarm_levels 范围的排班
                      │     └─ 无精确匹配 → 返回该时段最低等级排班人员
                      │
                      ├─ b. INSERT INTO tickets
                      │     status='open'
                      │     assigned_staff_id / handler_name ← 当班人员
                      │     duty_level ← 当班人员等级
                      │     first_assigned_staff_id ← 首次指派人（留痕）
                      │
                      ├─ c. UPDATE alarms SET ticket_id = ? （双向关联）
                      │
                      └─ d. recordEscalation()
                            写入 ticket_escalation_history
                            reason = "自动派单：匹配到当班人员"
```

### 值班匹配规则

[findOnDutyStaff](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/dutyService.js#L268-L305) 的匹配逻辑：

1. 按 `duty_date` + 当前时间筛选在岗排班记录
2. 按 `duty_level ASC` 排序（低等级优先）
3. 依次检查每条排班是否匹配告警类型和等级（`alarm_types` / `alarm_levels` 为空则视为全匹配）
4. 找到第一条匹配的即返回
5. 若无精确匹配，返回该时段最低等级排班人员兜底

---

## 五、工单流转处置

### 5.1 状态机

```
                    处置 (handle)
     open ──────────────────────► processing
       │                              │
       │  超时未处置                    │ 关闭 (close)
       │  (escalate)                   │
       ▼                              ▼
    升级指派                        closed
   (仍为 open 或
    processing)
```

### 5.2 人工处置

| 操作 | API | 逻辑位置 | 状态变化 |
|------|-----|----------|----------|
| 接单处置 | `PUT /api/tickets/:id/handle` | [handleTicket](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/ticketService.js#L120-L149) | ticket: `open` → `processing`；alarm: `pending` → `processing` |
| 关闭工单 | `PUT /api/tickets/:id/close` | [closeTicket](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/ticketService.js#L151-L176) | ticket: → `closed`，记录 `closed_at`；alarm: → `resolved` |

**注意**：`handleTicket` 只允许 `open` 状态的工单进入处置；`closeTicket` 对任意非关闭状态均可关闭。

---

## 六、工单自动升级

### 6.1 触发方式

[app.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/app.js#L89-L100) 中 `setInterval` 每 60 秒执行一次 [escalateOverdueTickets](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L496-L629)。

### 6.2 升级判定

```
  基准时间 = last_escalated_at || assigned_at || trigger_time
                          │
                          ▼
           当前时间 - 基准时间 ≥ 超时阈值?
                          │
                 ┌────YES─┘  └─NO→ 跳过
                 ▼
        查 escalation_chain 表
        找 from_level ≤ 当前等级 AND to_level > 当前等级
        按 priority 降序、from_level 升序 取第一条
                          │
                 ┌───────┴───────┐
                 ▼               ▼
          找到下一级人员      找不到更高等级人员
                 │               │
                 ▼               ▼
          重新指派工单       仅升级告警等级
          升级告警等级       记录升级历史
          记录升级历史       (reason含"无更高等级")
```

### 6.3 超时阈值计算

[getEscalationTimeoutForLevel](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/dutyService.js#L407-L421) 的逻辑：

1. 从 `duty_escalation_chain` 表查适用的升级链规则，取最小 `timeout_minutes`
2. 根据告警等级做加速调整：
   - `critical` → 阈值 ÷ 3（最少 5 分钟）
   - `serious` → 阈值 ÷ 2（最少 10 分钟）
   - `warning` → 阈值不变（最少 15 分钟）
   - `normal` → 阈值不变

示例：升级链配置 30 分钟超时，若告警等级为 `critical`，实际超时 = 30 / 3 = 10 分钟。

### 6.4 升级副作用

每次升级会同时：

- **工单指派变更**：`assigned_staff_id` → 下一级值班人员
- **告警等级提升**：`normal` → `warning` → `serious` → `critical`（逐级递增）
- **工单标记**：`escalated = 1`，`escalation_count += 1`
- **历史留痕**：写入 `ticket_escalation_history` 表

---

## 七、数据库表关系

```
routes ──────────┬── vehicles (route_id)
                 ├── route_stops (route_id) ──── stops (stop_id)
                 ├── route_path_points (route_id)
                 ├── electronic_fences (route_id)
                 └── restricted_time_periods (route_id)

vehicles ────────┬── trajectories (vehicle_id)
                 ├── vehicle_status (vehicle_id)
                 ├── alarms (vehicle_id) ────── tickets (alarm_id)
                 ├── vehicle_fence_states (vehicle_id, fence_id)
                 └── tickets (vehicle_id)

duty_staff ──────┬── duty_schedule (staff_id)
                 └── ticket_escalation_history (from_staff_id, to_staff_id)

duty_escalation_chain (独立配置表)

tickets ─────────── ticket_escalation_history (ticket_id)
```

---

## 八、关键阈值参数

| 参数 | 值 | 定义位置 |
|------|----|----------|
| 偏航阈值 | 50 米 | [alarmService.js#L10](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L10) `DEVIATION_THRESHOLD` |
| 晚点阈值 | 5 分钟 | [alarmService.js#L11](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L11) `LATE_THRESHOLD_MINUTES` |
| 离线阈值 | 30 秒 | [alarmService.js#L12](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L12) `OFFLINE_THRESHOLD_SECONDS` |
| 告警冷却 | 60 秒 | [alarmService.js#L13](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L13) `ALARM_COOLDOWN_SECONDS` |
| 围栏告警冷却 | 300 秒 | [alarmService.js#L14](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L14) `FENCE_ALARM_COOLDOWN_SECONDS` |
| 禁行时段告警冷却 | 600 秒 | [alarmService.js#L15](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js#L15) `OFF_HOURS_COOLDOWN_SECONDS` |
| 离线检测轮询 | 10 秒 | [app.js#L73](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/app.js#L73) `setInterval` |
| 工单升级轮询 | 60 秒 | [app.js#L89](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/app.js#L89) `setInterval` |

---

## 九、代码模块索引

| 模块 | 文件 | 职责 |
|------|------|------|
| 入口 & 定时任务 | [app.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/app.js) | 启动 HTTP 服务、注册路由、离线检测轮询、工单升级轮询 |
| 数据库初始化 | [database.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/db/database.js) | 建表、索引、字段迁移 |
| 轨迹服务 | [trajectoryService.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/trajectoryService.js) | 轨迹落库、车辆状态更新、下一站推算、触发告警检测 |
| 告警服务 | [alarmService.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/alarmService.js) | 7 类告警检测、告警创建、告警→工单、工单升级 |
| 工单服务 | [ticketService.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/ticketService.js) | 工单查询、处置、关闭、告警查询 |
| 围栏服务 | [fenceService.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/fenceService.js) | 电子围栏 CRUD、围栏碰撞检测、禁行时段 CRUD & 判定 |
| 值班服务 | [dutyService.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/dutyService.js) | 值班人员/排班/升级链 CRUD、当班匹配、升级人员查找、升级历史 |
| 车队服务 | [fleetService.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/services/fleetService.js) | 车辆/线路/站点/路径点 CRUD |
| 几何工具 | [geo.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/utils/geo.js) | Haversine 距离、点到线段距离、点到路径距离、多边形/圆形碰撞、时段匹配 |
| 种子数据 | [seed.js](file:///Users/huangding/Documents/SOLOCODE%203/0610/mbp/zj-00215-busgps-5/src/seed.js) | 生成模拟数据：2 条线路、6 辆车、围栏、禁行时段、值班体系、含异常的轨迹 |

---

## 十、端到端示例：一辆超速车的完整流转

```
1. 车载终端每秒 POST /api/trajectories/report
   { plate_no: "浙A·23456", latitude: 30.273, longitude: 120.153, speed: 62 }

2. trajectoryService.reportTrajectory()
   → INSERT trajectories
   → UPDATE vehicle_status (last_speed=62, online=1)
   → alarmService.processAlarmsFromTrajectory()
       → checkSpeeding(): 62 > routes.speed_limit(50)
         → 超速 > 20% → alarm_level = "serious"
         → 冷却检查通过 → 返回告警对象
       → 其他检测...（假设均通过）

3. alarmService.createAlarm()
   → INSERT alarms (alarm_type='speeding', alarm_level='serious', status='pending')
   → createTicketFromAlarm()
       → findOnDutyStaff('2026-06-14T08:15:30', 'speeding', 'serious')
         → 匹配到 duty_level=1 的当班调度 "王调度"
       → INSERT tickets (status='open', assigned_staff_id=1, handler_name='王调度', duty_level=1)
       → UPDATE alarms SET ticket_id = 新工单ID
       → recordEscalation("自动派单：匹配到当班人员")

4a. [正常路径] 王调度收到通知
   → PUT /api/tickets/:id/handle { handler_name: "王调度", handle_result: "已电话通知司机降速" }
   → ticket.status = 'processing', alarm.status = 'processing'
   → PUT /api/tickets/:id/close { handle_result: "司机已降速至45km/h，恢复正常" }
   → ticket.status = 'closed', alarm.status = 'resolved'

4b. [超时路径] 王调度 30 分钟未处置
   → escalateOverdueTickets() 定时扫描发现超时
   → findNextEscalationStaff(): 从 escalation_chain 找到 level 1→2, 目标 level=2
   → 匹配到 level=2 的当班组长 "张组长"
   → UPDATE tickets SET assigned_staff_id=张组长, duty_level=2, escalated=1
   → UPDATE alarms SET alarm_level: serious → critical
   → recordEscalation("超时升级：处置超过30分钟未完成")
```
