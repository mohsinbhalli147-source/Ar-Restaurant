/**
 * Utility IPC Handlers
 */
const { shell } = require('electron');
const { handlePrint } = require('./print.handlers');

/**
 * Open WhatsApp with message
 */
async function handleOpenWhatsapp(event, { phone, message }) {
  try {
    if (!phone) {
      return { success: false, error: 'Phone number is required' };
    }

    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message || '')}`;
    await shell.openExternal(url);

    return { success: true };

  } catch (err) {
    console.error('Open WhatsApp error:', err);
    return { success: false, error: 'Failed to open WhatsApp' };
  }
}

/**
 * Kitchen ticket printing delegates to the real print pipeline
 */
async function handlePrintKitchenTicket(event, payload) {
  const { handlePrintKitchenTicket: printKitchen } = require('./print.handlers');
  return printKitchen(event, payload);
}

module.exports = {
  handleOpenWhatsapp,
  handlePrintKitchenTicket,
  handlePrint
};
