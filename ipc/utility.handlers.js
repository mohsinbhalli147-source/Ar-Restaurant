/**
 * Utility IPC Handlers (WhatsApp, Print, Window Controls)
 */
const { shell, BrowserWindow } = require('electron');

/**
 * Open WhatsApp with message
 */
function handleOpenWhatsapp(event, { phone, message }) {
  try {
    if (!phone || !message) {
      return { success: false, error: 'Phone and message are required' };
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    shell.openExternal(url);
    
    return { success: true };

  } catch (err) {
    console.error('Open WhatsApp error:', err);
    return { success: false, error: 'Failed to open WhatsApp' };
  }
}

/**
 * Print content
 */
function handlePrint(event, content) {
  try {
    if (!content) {
      return { success: false, error: 'Content is required' };
    }

    const printWindow = new BrowserWindow({
      width: 400, 
      height: 600, 
      show: false,
      webPreferences: { 
        nodeIntegration: false, 
        contextIsolation: true 
      }
    });
    
    // Use loadURL with file:// base so relative CSS paths (href="css/print.css") resolve correctly
    const path = require('path');
    const srcBase = path.join(__dirname, '..', 'src');
    const baseUrl = `file:///${srcBase.replace(/\\/g, '/')}/`;
    printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(content)}`, { baseURLForDataURL: baseUrl });
    
    // Wait for resources to load completely
    printWindow.webContents.once('did-stop-loading', () => {
      // Small delay to ensure CSS is fully applied
      setTimeout(() => {
        printWindow.webContents.print({ silent: false, printBackground: true }, () => {
          printWindow.close();
        });
      }, 300);
    });
    
    return { success: true };

  } catch (err) {
    console.error('Print error:', err);
    return { success: false, error: 'Failed to print' };
  }
}

/**
 * Print kitchen ticket for order
 */
function handlePrintKitchenTicket(event, orderId) {
  try {
    if (!orderId) {
      return { success: false, error: 'Order ID is required' };
    }

    const { getDB } = require('../database/connection');
    const db = getDB();
    
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!order) {
      return { success: false, error: 'Order not found' };
    }
    
    // Use transaction to atomically check and mark items as printed
    const printTx = db.transaction(() => {
      // Get only unprinted items
      const items = db.prepare('SELECT * FROM order_items WHERE order_id=? AND printed=0').all(orderId);
      
      if (items.length === 0) {
        return { success: false, error: 'No unprinted items for this order' };
      }
      
      // Mark items as printed immediately to prevent race condition
      db.prepare('UPDATE order_items SET printed=1 WHERE order_id=? AND printed=0').run(orderId);
      
      return { success: true, items };
    });
    
    const result = printTx();
    if (!result.success) {
      return result;
    }
    
    const items = result.items;
    
    const isOnlineOrder = order.source === 'web' || order.source === 'android';
    const onlineLabel = isOnlineOrder ? 
      '<div style="text-align:center;font-size:18px;font-weight:bold;padding:10px;background:#ff6b6b;color:white;margin-bottom:10px;border-radius:5px;">*** ONLINE ORDER ***</div>' : '';
    
    let html = `
      <html>
      <head>
        <style>
          body { font-family: monospace; font-size: 12px; padding: 10px; }
          .header { text-align: center; font-weight: bold; margin-bottom: 10px; }
          .order-info { margin-bottom: 10px; }
          .items-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          .items-table th, .items-table td { border-bottom: 1px dashed #000; padding: 5px; text-align: left; }
          .footer { text-align: center; margin-top: 20px; font-weight: bold; }
        </style>
      </head>
      <body>
        ${onlineLabel}
        <div class="header">KITCHEN TICKET</div>
        <div class="order-info">
          <div>Order #: ${order.order_number}</div>
          <div>Type: ${order.order_type.toUpperCase()}</div>
          ${isOnlineOrder ? `<div>Source: ${order.source.toUpperCase()}</div>` : ''}
          <div>Time: ${new Date(order.created_at).toLocaleString()}</div>
        </div>
        <table class="items-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
    `;
    
    items.forEach(item => {
      html += `
        <tr>
          <td>${item.item_name}</td>
          <td>${item.quantity}</td>
          <td>${item.notes || ''}</td>
        </tr>
      `;
    });
    
    html += `
          </tbody>
        </table>
        ${order.notes ? `<div style="margin-top:10px;padding:5px;border:1px solid #000;"><strong>Notes:</strong> ${order.notes}</div>` : ''}
        ${isOnlineOrder && order.customer_phone ? `<div style="margin-top:10px;"><strong>Customer Phone:</strong> ${order.customer_phone}</div>` : ''}
        <div class="footer">*** END OF TICKET ***</div>
      </body>
      </html>
    `;
    
    return handlePrint(event, html);

  } catch (err) {
    console.error('Print kitchen ticket error:', err);
    return { success: false, error: 'Failed to print kitchen ticket' };
  }
}

module.exports = {
  handleOpenWhatsapp,
  handlePrint,
  handlePrintKitchenTicket
};
