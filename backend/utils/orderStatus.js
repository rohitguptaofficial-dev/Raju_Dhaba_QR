const ALLOWED_STATUSES = ["Pending", "Accepted", "Preparing", "Ready", "Completed", "Cancelled"];

const NEXT_STATUSES = {
  Pending: ["Preparing", "Accepted", "Cancelled"],
  Accepted: ["Preparing", "Cancelled"],
  Preparing: ["Ready", "Cancelled"],
  Ready: ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

const PRIMARY_NEXT_STATUS = {
  Pending: "Preparing",
  Accepted: "Preparing",
  Preparing: "Ready",
  Ready: "Completed",
};

const STATUS_MESSAGES = {
  Pending: "Order received. The kitchen will start shortly.",
  Accepted: "Order accepted. It will be prepared shortly.",
  Preparing: "Your order is being prepared.",
  Ready: "Your order is ready.",
  Completed: "Order completed. Enjoy your meal!",
  Cancelled: "This order was cancelled.",
};

const isTerminalStatus = (status) => status === "Completed" || status === "Cancelled";

const isAllowedTransition = (from, to) =>
  from === to || (NEXT_STATUSES[from] || []).includes(to);

module.exports = {
  ALLOWED_STATUSES,
  NEXT_STATUSES,
  PRIMARY_NEXT_STATUS,
  STATUS_MESSAGES,
  isAllowedTransition,
  isTerminalStatus,
};
