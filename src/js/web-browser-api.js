/**
 * Browser API Layer for Web Deployment
 * Directly uses storage functions without IPC
 */

// Storage will be initialized by app.js
let storage = null;

// Initialize storage (called by app.js)
function initWebStorage(storageInstance) {
  storage = storageInstance;
  console.log('Web browser API initialized with storage');
}

// Helper to create success response
function successResponse(data) {
  return { success: true, data };
}

// Helper to create error response
function errorResponse(message) {
  return { success: false, error: message };
}

// Create window.api for browser
window.api = {
  // ========== AUTH ==========
  login: async (credentials) => {
    try {
      const users = storage.getData('users');
      const user = users.find(u => u.email === credentials.email && (u.active === 1 || u.active === true));

      if (!user) {
        return errorResponse('Invalid email or password');
      }

      // Simple password check (base64 for demo)
      const passwordHash = btoa(credentials.password);
      if (user.password !== passwordHash) {
        return errorResponse('Invalid email or password');
      }

      storage.logAudit(user.id, 'login', 'users', user.id);
      return successResponse(user);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveUser: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('users', data.id, data);
      } else {
        storage.addItem('users', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  deleteUser: async (id) => {
    try {
      storage.deleteItem('users', id);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getUsers: async () => {
    try {
      return successResponse(storage.getData('users'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== ORDERS ==========
  getOrders: async (filters) => {
    try {
      let orders = storage.getData('orders');
      
      if (filters) {
        if (filters.status) orders = orders.filter(o => o.status === filters.status);
        if (filters.type) orders = orders.filter(o => o.order_type === filters.type);
        if (filters.date) orders = orders.filter(o => o.created_at && o.created_at.startsWith(filters.date));
        if (filters.search) orders = orders.filter(o => o.order_number && o.order_number.includes(filters.search));
      }
      
      return successResponse(orders);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getOpenOrdersSummary: async () => {
    try {
      const orders = storage.getData('orders').filter(o => o.status === 'open' || o.payment_status !== 'paid');
      return successResponse(orders);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getOrder: async (id) => {
    try {
      const order = storage.getItemById('orders', id);
      if (!order) return errorResponse('Order not found');
      
      // Get order items
      const orderItems = storage.getData('orderItems').filter(oi => oi.order_id === id);
      return successResponse({ ...order, items: orderItems });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  createOrder: async (data) => {
    try {
      const order = storage.addItem('orders', data);
      
      // Add order items
      if (data.items && data.items.length > 0) {
        data.items.forEach(item => {
          storage.addItem('orderItems', { ...item, order_id: order.id });
        });
      }
      
      return successResponse(order);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  addOrderItems: async (data) => {
    try {
      data.items.forEach(item => {
        storage.addItem('orderItems', { ...item, order_id: data.order_id });
      });
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  removeOrderItem: async (id) => {
    try {
      const orderItems = storage.getData('orderItems');
      const filtered = orderItems.filter(oi => oi.id !== id);
      storage.setData('orderItems', filtered);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  updateOrderItemQty: async (data) => {
    try {
      storage.updateItem('orderItems', data.id, { quantity: data.quantity });
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getOrderByFirebaseId: async (firebaseId) => {
    try {
      const order = storage.getData('orders').find(o => o.firebase_order_id === firebaseId);
      return successResponse(order);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  completePayment: async (data) => {
    try {
      const order = storage.getItemById('orders', data.order_id);
      if (!order) return errorResponse('Order not found');
      
      storage.updateItem('orders', data.order_id, {
        payment_status: 'paid',
        payment_method: data.payment_method,
        amount_paid: data.amount_paid,
        paid_at: new Date().toISOString(),
        status: 'closed'
      });
      
      // Free table if dine-in
      if (order.order_type === 'dine_in' && order.table_id) {
        storage.updateItem('tables', order.table_id, { status: 'available' });
      }
      
      return successResponse({ change: data.amount_paid - order.total });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  cancelOrder: async (id) => {
    try {
      const result = storage.cancelOrder(id);
      return result;
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  markItemsPrinted: async (id) => {
    try {
      const orderItems = storage.getData('orderItems').filter(oi => oi.order_id === id);
      orderItems.forEach(item => {
        storage.updateItem('orderItems', item.id, { printed: true });
      });
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== MENU ==========
  getCategories: async () => {
    try {
      return successResponse(storage.getData('categories'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveCategory: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('categories', data.id, data);
      } else {
        storage.addItem('categories', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  deleteCategory: async (id) => {
    try {
      storage.deleteItem('categories', id);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getMenuItems: async (categoryId) => {
    try {
      let items = storage.getData('menuItems');
      if (categoryId) {
        items = items.filter(i => i.category_id === categoryId);
      }
      return successResponse(items);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveMenuItem: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('menuItems', data.id, data);
      } else {
        storage.addItem('menuItems', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  deleteMenuItem: async (id) => {
    try {
      storage.deleteItem('menuItems', id);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== INVENTORY ==========
  getInventory: async () => {
    try {
      return successResponse(storage.getData('inventory'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveInventory: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('inventory', data.id, data);
      } else {
        storage.addItem('inventory', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  deleteInventory: async (id) => {
    try {
      storage.deleteItem('inventory', id);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  addStock: async (data) => {
    try {
      const item = storage.getItemById('inventory', data.id);
      if (item) {
        storage.updateItem('inventory', data.id, { quantity: item.quantity + data.quantity });
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getRecipes: async () => {
    try {
      return successResponse(storage.getData('recipes'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveRecipe: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('recipes', data.id, data);
      } else {
        storage.addItem('recipes', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== CUSTOMERS ==========
  getCustomers: async (search) => {
    try {
      let customers = storage.getData('customers');
      if (search) {
        customers = customers.filter(c => 
          c.name?.toLowerCase().includes(search.toLowerCase()) ||
          c.phone?.includes(search)
        );
      }
      return successResponse(customers);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getCustomerByPhone: async (phone) => {
    try {
      const customer = storage.getData('customers').find(c => c.phone === phone);
      return successResponse(customer);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveCustomer: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('customers', data.id, data);
      } else {
        storage.addItem('customers', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== TABLES ==========
  getTables: async () => {
    try {
      return successResponse(storage.getData('tables'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveTable: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('tables', data.id, data);
      } else {
        storage.addItem('tables', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  deleteTable: async (id) => {
    try {
      storage.deleteItem('tables', id);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== EXPENSES ==========
  getExpenses: async () => {
    try {
      return successResponse(storage.getData('expenses'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveExpense: async (data) => {
    try {
      if (data.id) {
        storage.updateItem('expenses', data.id, data);
      } else {
        storage.addItem('expenses', data);
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  deleteExpense: async (id) => {
    try {
      storage.deleteItem('expenses', id);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== DELIVERY ==========
  getDeliveries: async () => {
    try {
      return successResponse(storage.getData('deliveryOrders'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  updateDeliveryStatus: async (data) => {
    try {
      storage.updateItem('deliveryOrders', data.id, { status: data.status });
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== REPORTS ==========
  getReport: async (data) => {
    try {
      // Simple report implementation
      const orders = storage.getData('orders').filter(o => o.payment_status === 'paid');
      
      let filteredOrders = orders;
      if (data.type === 'daily') {
        const date = data.startDate || new Date().toISOString().split('T')[0];
        filteredOrders = orders.filter(o => o.paid_at && o.paid_at.startsWith(date));
      }
      
      const total = filteredOrders.reduce((sum, o) => sum + (o.total || 0), 0);
      
      return successResponse({
        total_sales: total,
        order_count: filteredOrders.length,
        orders: filteredOrders
      });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== SETTINGS ==========
  getSettings: async () => {
    try {
      return successResponse(storage.getData('settings'));
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  saveSettings: async (data) => {
    try {
      storage.setData('settings', data);
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getBranding: async () => {
    try {
      const settings = storage.getData('settings');
      return successResponse({
        restaurant_name: settings.restaurant_name,
        restaurant_address: settings.restaurant_address,
        restaurant_phone: settings.restaurant_phone
      });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== COUNTER ==========
  openCounter: async (data) => {
    try {
      const session = storage.addItem('counterSessions', {
        opening_cash: data.openingCash,
        opening_time: new Date().toISOString(),
        total_sales: 0,
        total_orders: 0,
        status: 'open',
        notes: data.notes
      });
      return successResponse(session);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  closeCounter: async (data) => {
    try {
      const sessions = storage.getData('counterSessions');
      const openSession = sessions.find(s => s.status === 'open');
      if (openSession) {
        storage.updateItem('counterSessions', openSession.id, {
          status: 'closed',
          closing_cash: data.closingCash,
          closing_time: new Date().toISOString(),
          notes: data.notes
        });
      }
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getCurrentSession: async () => {
    try {
      const sessions = storage.getData('counterSessions');
      const session = sessions.find(s => s.status === 'open');
      return successResponse({ success: true, session });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getNextOrderNumber: async () => {
    try {
      const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
      const sequences = storage.getData('dailyOrderSequence');
      const todaySeq = sequences.find(s => s.date === today) || { date: today, last_number: 0 };
      const nextNumber = todaySeq.last_number + 1;
      
      if (!sequences.find(s => s.date === today)) {
        storage.addItem('dailyOrderSequence', { date: today, last_number: nextNumber });
      } else {
        storage.updateItem('dailyOrderSequence', todaySeq.id, { last_number: nextNumber });
      }
      
      return successResponse({ orderNumber: `${today}-${String(nextNumber).padStart(3, '0')}` });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  createKOT: async (data) => {
    try {
      const kot = storage.addItem('kotTracking', {
        order_id: data.orderId,
        created_at: new Date().toISOString(),
        status: 'pending'
      });
      return successResponse({ kotId: kot.id, kotLabel: `KOT-${kot.id}` });
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getOrderKOTs: async (orderId) => {
    try {
      const kots = storage.getData('kotTracking').filter(k => k.order_id === orderId);
      return successResponse(kots);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  markKOTPrinted: async (kotId) => {
    try {
      storage.updateItem('kotTracking', kotId, { status: 'printed', printed_at: new Date().toISOString() });
      return successResponse();
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  getSessionHistory: async (days) => {
    try {
      const sessions = storage.getData('counterSessions').slice(-days);
      return successResponse(sessions);
    } catch (err) {
      return errorResponse(err.message);
    }
  },

  // ========== PRINT ==========
  print: async (html) => {
    return new Promise((resolve, reject) => {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        reject(new Error('Failed to open print window'));
        return;
      }
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.onload = () => {
        printWindow.print();
        printWindow.close();
        resolve({ success: true });
      };
    });
  },

  printKitchenTicket: async (html) => {
    return window.api.print(html);
  }
};

console.log('Web browser API loaded');
