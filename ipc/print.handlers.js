/**
 * Print IPC Handlers
 * Real printing via a hidden BrowserWindow (no native dependencies)
 */
const { BrowserWindow } = require('electron');

const PAPER_WIDTH_MICRONS = {
  '58mm': 58000,
  '80mm': 80000
};

/**
 * Print HTML content using a hidden BrowserWindow
 */
async function printContent(content, paperSize = '80mm') {
  return new Promise((resolve, reject) => {
    if (!content || typeof content !== 'string') {
      resolve({ success: false, error: 'Print content is empty' });
      return;
    }

    let printWindow;
    let settled = false;

    const done = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        if (printWindow && !printWindow.isDestroyed()) printWindow.close();
      } catch (e) { /* ignore */ }
      resolve(result);
    };

    // Safety timeout so a stuck print never hangs the POS
    const timeout = setTimeout(() => {
      done({ success: false, error: 'Print operation timed out' });
    }, 30000);

    try {
      printWindow = new BrowserWindow({
        show: false,
        webPreferences: { nodeIntegration: false, contextIsolation: true }
      });

      printWindow.on('closed', () => {
        done({ success: false, error: 'Print window was closed' });
      });

      printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(content)}`);

      printWindow.webContents.on('did-finish-load', () => {
        const width = PAPER_WIDTH_MICRONS[paperSize] || PAPER_WIDTH_MICRONS['80mm'];
        printWindow.webContents.print(
          {
            silent: false,
            printBackground: false,
            deviceName: '',
            margins: { marginType: 'none' },
            pageSize: { width, height: 300000 }
          },
          (success, failureReason) => {
            if (success) {
              done({ success: true });
            } else {
              done({ success: false, error: failureReason || 'Print failed' });
            }
          }
        );
      });

      printWindow.webContents.on('did-fail-load', (_e, _code, desc) => {
        done({ success: false, error: `Failed to load print content: ${desc}` });
      });
    } catch (err) {
      done({ success: false, error: err.message });
    }
  });
}

/**
 * Print handler (used by receipts, KOTs, day-close reports)
 * Accepts either a raw HTML string or { content, paperSize }
 */
async function handlePrint(event, payload) {
  try {
    const content = typeof payload === 'string' ? payload : payload && payload.content;
    const paperSize = (payload && payload.paperSize) || '80mm';
    return await printContent(content, paperSize);
  } catch (err) {
    console.error('Print error:', err);
    return { success: false, error: err.message };
  }
}

function buildSlipHtml(settings, title, itemsHtml, footerHtml) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
body{font-family:'Courier New',monospace;font-size:12px;width:72mm;margin:0;padding:4px;}
.center{text-align:center;} .bold{font-weight:bold;} hr{border:none;border-top:1px dashed #000;}
table{width:100%;border-collapse:collapse;} td{padding:2px 0;vertical-align:top;}
</style></head><body>
<div class="center bold" style="font-size:16px;">${settings.restaurant_name || 'FOOD DESK'}</div>
<div class="center">${title}</div><hr>
${itemsHtml}
<hr>
${footerHtml}
</body></html>`;
}

/**
 * Kitchen ticket print
 */
async function handlePrintKitchenTicket(event, { order, items, settings }) {
  try {
    if (!order || !items || !Array.isArray(items) || items.length === 0) {
      return { success: false, error: 'Order and items are required' };
    }

    const rows = items.map(item => {
      let extras = [];
      try { extras = Array.isArray(item.extras) ? item.extras : JSON.parse(item.extras || '[]'); } catch (e) { /* ignore */ }
      const extrasText = extras.length ? `<br><small>+ ${extras.map(e => e.name).join(', ')}</small>` : '';
      return `<tr><td><b>${item.quantity}x</b> ${item.item_name}${item.size_name ? ` (${item.size_name})` : ''}${extrasText}${item.notes ? `<br><small>Note: ${item.notes}</small>` : ''}</td></tr>`;
    }).join('');

    const html = buildSlipHtml(
      settings || {},
      `KITCHEN TICKET<br>Order #${order.order_number} — ${order.table_name || order.order_type || ''}`,
      `<table>${rows}</table>`,
      `<div>${new Date().toLocaleString()}</div>`
    );

    return await printContent(html, '80mm');
  } catch (err) {
    console.error('Kitchen ticket print error:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Customer bill print
 */
async function handlePrintBill(event, { order, items, settings, paymentMethod }) {
  try {
    if (!order || !items || !Array.isArray(items)) {
      return { success: false, error: 'Order and items are required' };
    }

    const rows = items.map(item =>
      `<tr><td>${item.item_name}${item.size_name ? ` (${item.size_name})` : ''} x${item.quantity}</td>
       <td style="text-align:right">${(item.total_price || 0).toFixed(2)}</td></tr>`
    ).join('');

    const html = buildSlipHtml(
      settings || {},
      `Order #${order.order_number}${paymentMethod ? `<br>Paid: ${paymentMethod}` : ''}`,
      `<table>${rows}</table>
       <hr>
       <div>Subtotal: ${(order.subtotal || 0).toFixed(2)}</div>
       <div>Tax: ${(order.tax || 0).toFixed(2)}</div>
       <div class="bold">TOTAL: ${(order.total || 0).toFixed(2)}</div>`,
      `<div class="center">${(settings && settings.receipt_footer) || 'Thank you!'}</div>`
    );

    return await printContent(html, '80mm');
  } catch (err) {
    console.error('Bill print error:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Day close report print
 */
async function handlePrintDayCloseReport(event, { report, settings }) {
  try {
    if (!report) {
      return { success: false, error: 'Report data is required' };
    }

    const byMethod = (report.salesByMethod || [])
      .map(m => `<tr><td>${m.payment_method}</td><td style="text-align:right">${(m.total || 0).toFixed(2)} (${m.count})</td></tr>`)
      .join('');

    const html = buildSlipHtml(
      settings || {},
      'DAY CLOSE (Z) REPORT',
      `<table>
        <tr><td>Total Sales</td><td style="text-align:right">${(report.salesTotal && report.salesTotal.total || 0).toFixed(2)}</td></tr>
        <tr><td>Orders</td><td style="text-align:right">${report.salesTotal && report.salesTotal.count || 0}</td></tr>
        <tr><td>Expenses</td><td style="text-align:right">${(report.expensesTotal && report.expensesTotal.total || 0).toFixed(2)}</td></tr>
        ${byMethod}
      </table>`,
      `<div class="center">Closed: ${new Date().toLocaleString()}</div>`
    );

    return await printContent(html, '80mm');
  } catch (err) {
    console.error('Day close print error:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Enhanced KOT print with counter tracking
 */
async function handleEnhancedKOTPrint(event, { order, items, settings }) {
  try {
    const { createKOT, markKOTPrinted } = require('../database/counter.service');

    const kotResult = createKOT(order.id, order.table_name || '', items);

    const header = kotResult.success
      ? `KITCHEN TICKET (${kotResult.kotLabel})<br>Order #${order.order_number} — ${order.table_name || order.order_type || ''}`
      : `KITCHEN TICKET<br>Order #${order.order_number}`;

    const rows = items.map(item =>
      `<tr><td><b>${item.quantity}x</b> ${item.item_name}${item.size_name ? ` (${item.size_name})` : ''}${item.notes ? `<br><small>Note: ${item.notes}</small>` : ''}</td></tr>`
    ).join('');

    const html = buildSlipHtml(
      settings || {},
      header,
      `<table>${rows}</table>`,
      `<div>${new Date().toLocaleString()}</div>`
    );

    const result = await printContent(html, '80mm');
    if (result.success && kotResult.success) {
      markKOTPrinted(kotResult.kotId);
    }
    return result;
  } catch (err) {
    console.error('Enhanced KOT print error:', err);
    return { success: false, error: err.message };
  }
}

module.exports = {
  handlePrint,
  handlePrintKitchenTicket,
  handlePrintBill,
  handlePrintDayCloseReport,
  handleEnhancedKOTPrint
};
