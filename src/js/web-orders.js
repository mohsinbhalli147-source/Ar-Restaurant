/**
 * Web Orders Page
 * Uses shared online orders utilities from window.onlineOrdersShared
 */

// Page-specific wrappers using shared utilities
async function loadWebOrders() {
  await window.onlineOrdersShared.loadOnlineOrdersPage('web');
}

function filterWebOrders() {
  window.onlineOrdersShared.filterOnlineOrders('web');
}

function renderWebOrdersTable(orders) {
  window.onlineOrdersShared.renderOnlineOrdersTable('web', orders);
}

function viewWebOrderDetails(orderId) {
  window.onlineOrdersShared.viewOnlineOrderDetails('web', orderId);
}

function updateWebOrderStatus(orderId, status) {
  window.onlineOrdersShared.updateOnlineOrderStatus('web', orderId, status);
}

function sendWhatsAppForWebOrder(orderId) {
  window.onlineOrdersShared.sendWhatsAppForOnlineOrder('web', orderId);
}

function refreshWebOrders() {
  window.onlineOrdersShared.refreshOnlineOrders('web');
}

function openWebOrderInPOS(firebaseOrderId) {
  window.onlineOrdersShared.openOnlineOrderInPOS('web', firebaseOrderId);
}

function printWebOrderKitchenSlip(firebaseOrderId) {
  window.onlineOrdersShared.printOnlineOrderKitchenSlip('web', firebaseOrderId);
}

function toggleRealTimeUpdates() {
  window.onlineOrdersShared.toggleRealTimeUpdates('web');
}
