/**
 * Shared Application Constants
 */
const CONSTANTS = {
  ROLES: {
    ADMIN: 'admin',
    MANAGER: 'manager',
    CASHIER: 'cashier'
  },
  
  ORDER_TYPES: {
    DINE_IN: 'dine_in',
    TAKEAWAY: 'takeaway',
    DELIVERY: 'delivery'
  },
  
  ORDER_SOURCES: {
    LOCAL: 'local',
    WEB: 'web',
    ANDROID: 'android'
  },
  
  ORDER_STATUS: {
    OPEN: 'open',
    CLOSED: 'closed',
    CANCELLED: 'cancelled',
    PENDING: 'pending',
    CONFIRMED: 'confirmed',
    PREPARING: 'preparing',
    READY: 'ready',
    DELIVERED: 'delivered'
  },
  
  PAYMENT_STATUS: {
    PAID: 'paid',
    UNPAID: 'unpaid'
  },
  
  TABLE_STATUS: {
    AVAILABLE: 'available',
    OCCUPIED: 'occupied',
    RESERVED: 'reserved'
  }
};

window.CONSTANTS = CONSTANTS;
