/**
 * Android Orders Page
 * Uses shared online orders utilities from window.onlineOrdersShared
 */

// Page-specific wrappers using shared utilities
async function loadAndroidOrders() {
  await window.onlineOrdersShared.loadOnlineOrdersPage('android');
}

function filterAndroidOrders() {
  window.onlineOrdersShared.filterOnlineOrders('android');
}

function renderAndroidOrdersTable(orders) {
  window.onlineOrdersShared.renderOnlineOrdersTable('android', orders);
}

function viewAndroidOrderDetails(orderId) {
  window.onlineOrdersShared.viewOnlineOrderDetails('android', orderId);
}

function updateAndroidOrderStatus(orderId, status) {
  window.onlineOrdersShared.updateOnlineOrderStatus('android', orderId, status);
}

function sendWhatsAppForAndroidOrder(orderId) {
  window.onlineOrdersShared.sendWhatsAppForOnlineOrder('android', orderId);
}

function refreshAndroidOrders() {
  window.onlineOrdersShared.refreshOnlineOrders('android');
}

function openAndroidOrderInPOS(firebaseOrderId) {
  window.onlineOrdersShared.openOnlineOrderInPOS('android', firebaseOrderId);
}

function printAndroidOrderKitchenSlip(firebaseOrderId) {
  window.onlineOrdersShared.printOnlineOrderKitchenSlip('android', firebaseOrderId);
}

function toggleRealTimeUpdates() {
  window.onlineOrdersShared.toggleRealTimeUpdates('android');
}
