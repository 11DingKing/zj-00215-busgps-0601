const express = require("express");
const router = express.Router();
const ticketService = require("../services/ticketService");

router.get("/", (req, res) => {
  try {
    const {
      status,
      vehicleId,
      alarmType,
      assignedStaffId,
      dutyLevel,
      escalated,
      page,
      pageSize,
    } = req.query;

    const options = {
      status,
      vehicleId: vehicleId ? parseInt(vehicleId) : undefined,
      alarmType,
      assignedStaffId: assignedStaffId ? parseInt(assignedStaffId) : undefined,
      dutyLevel: dutyLevel !== undefined ? parseInt(dutyLevel) : undefined,
      escalated:
        escalated !== undefined
          ? escalated === "true" || escalated === "1"
          : undefined,
      page: page ? parseInt(page) : 1,
      pageSize: pageSize ? parseInt(pageSize) : 20,
    };

    const result = ticketService.getTickets(options);
    res.json(result);
  } catch (error) {
    console.error("获取工单列表失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/stats", (req, res) => {
  try {
    const stats = ticketService.getTicketStats();
    res.json(stats);
  } catch (error) {
    console.error("获取工单统计失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.get("/:id", (req, res) => {
  try {
    const ticketId = parseInt(req.params.id);
    const ticket = ticketService.getTicketById(ticketId);

    if (!ticket) {
      return res.status(404).json({ error: "工单不存在" });
    }

    res.json(ticket);
  } catch (error) {
    console.error("获取工单详情失败:", error);
    res.status(500).json({ error: "查询失败", message: error.message });
  }
});

router.put("/:id/handle", (req, res) => {
  try {
    const ticketId = parseInt(req.params.id);
    const { handler_name, handle_result } = req.body;

    if (!handler_name) {
      return res.status(400).json({ error: "请提供处置人姓名" });
    }

    const ticket = ticketService.handleTicket(
      ticketId,
      handler_name,
      handle_result || null,
    );
    res.json({ success: true, ticket });
  } catch (error) {
    console.error("处置工单失败:", error);
    res.status(400).json({ error: error.message });
  }
});

router.put("/:id/close", (req, res) => {
  try {
    const ticketId = parseInt(req.params.id);
    const { handle_result } = req.body;

    const ticket = ticketService.closeTicket(ticketId, handle_result);
    res.json({ success: true, ticket });
  } catch (error) {
    console.error("关闭工单失败:", error);
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
