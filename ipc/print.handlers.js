/**
 * Print Service Handlers for FOOD DESK
 * Handles auto-size printing and KOT formatting
 */

const { webContents } = require('electron');

/**
 * Print with auto-size support
 */
function handlePrint(event, { content, paperSize = 'auto' }) {
  try {
    // Determine paper size based on content
    let size = paperSize;
    
    if (paperSize === 'auto') {
      const contentLength = content.length;
      if (contentLength < 500) {
        size = '58mm'; // Small receipt
      } else if (contentLength < 1500) {
        size = '80mm'; // Standard receipt
      } else {
        size = 'A4'; // Large bill
      }
    }
    
    // Print settings based on paper size
    const printSettings = {
      silent: false,
      printBackground: false,
      deviceName: '',
      pageSize: size,
      marginsType: 0,
      scaleFactor: 100
    };
    
    if (event && event.sender) {
      event.sender.send('print-request', { content, settings: printSettings });
    }
    
    return { success: true, paperSize: size };
  } catch (err) {
    console.error('Print error:', err);
    return { success: false, error: 'Failed to print' };
  }
}

/**
 * Print Kitchen Order Ticket (KOT) with large KOT text
 */
function handlePrintKitchenTicket(event, { orderId, tableNumber, items, kotNumber }) {
  try {
    // Format KOT content with large KOT header
    const kotContent = formatKOTContent(orderId, tableNumber, items, kotNumber);
    
    // Use 80mm paper for KOTs
    const printSettings = {
      silent: false,
      printBackground: false,
      deviceName: '',
      pageSize: '80mm',
      marginsType: 0,
      scaleFactor: 100
    };
    
    if (event && event.sender) {
      event.sender.send('print-kot-request', { content: kotContent, settings: printSettings });
    }
    
    return { success: true };
  } catch (err) {
    console.error('Print KOT error:', err);
    return { success: false, error: 'Failed to print KOT' };
  }
}

/**
 * Format KOT content with proper branding and large KOT text
 */
function formatKOTContent(orderId, tableNumber, items, kotNumber) {
  const now = new Date();
  const dateStr = now.toLocaleDateString();
  const timeStr = now.toLocaleTimeString();
  
  let content = `
    ========================================
               👨‍🍳 𝓐𝓡 RESTAURANT
    ========================================
    KOT #${kotNumber} - ${tableNumber || 'N/A'}
    ========================================
    Order ID: ${orderId}
    Date: ${dateStr}
    Time: ${timeStr}
    ========================================
    
    ITEMS:
    `;
  
  items.forEach((item, index) => {
    content += `
    ${index + 1}. ${item.name}
       Qty: ${item.quantity} × Rs. ${item.price}
       ${item.notes || ''}
    `;
  });
  
  content += `
    ========================================
    Software developed by FOOD DESK
    Contact: +923314541452
    ========================================
  `;
  
  return content;
}

/**
 * Print bill with AR RESTAURANT branding
 */
function handlePrintBill(event, { orderData, items, totals }) {
  try {
    const billContent = formatBillContent(orderData, items, totals);
    
    // Auto-size based on content
    const contentLength = billContent.length;
    let paperSize = '80mm';
    if (contentLength > 1500) {
      paperSize = 'A4';
    }
    
    const printSettings = {
      silent: false,
      printBackground: false,
      deviceName: '',
      pageSize: paperSize,
      marginsType: 0,
      scaleFactor: 100
    };
    
    if (event && event.sender) {
      event.sender.send('print-bill-request', { content: billContent, settings: printSettings });
    }
    
    return { success: true, paperSize };
  } catch (err) {
    console.error('Print bill error:', err);
    return { success: false, error: 'Failed to print bill' };
  }
}

/**
 * Format bill content with proper branding
 */
function formatBillContent(orderData, items, totals) {
  const now = new Date();
  const dateStr = now.toLocaleDateString();
  const timeStr = now.toLocaleTimeString();
  
  let content = `
    ========================================
               👨‍🍳 𝓐𝓡 RESTAURANT
    ========================================
    Order #: ${orderData.order_number}
    Date: ${dateStr}
    Time: ${timeStr}
    Table: ${orderData.table_name || 'N/A'}
    Type: ${orderData.order_type}
    ========================================
    
    ITEMS:
    `;
  
  items.forEach((item, index) => {
    content += `
    ${index + 1}. ${item.item_name}
       ${item.quantity} × Rs. ${item.unit_price} = Rs. ${item.total_price}
    `;
  });
  
  content += `
    ========================================
    Subtotal: Rs. ${totals.subtotal}
    Tax: Rs. ${totals.tax}
    Discount: Rs. ${totals.discount || 0}
    ----------------------------------------
    TOTAL: Rs. ${totals.total}
    Paid: Rs. ${totals.amount_paid}
    Change: Rs. ${totals.change}
    ========================================
    Software developed by FOOD DESK
    Contact: +923314541452
    ========================================
  `;
  
  return content;
}

module.exports = {
  handlePrint,
  handlePrintKitchenTicket,
  handlePrintBill
};