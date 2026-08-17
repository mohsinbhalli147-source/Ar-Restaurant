/**
 * Settings IPC Handlers for FOOD DESK
 */
const { getData, setData, logAudit } = require('../database/connection');

/**
 * Get all settings with defaults
 */
function handleGetSettings() {
  try {
    const settings = getData('settings');
    
    // Set default values for FOOD DESK
    const defaults = {
      restaurant_name: 'AR Restaurant',
      software_name: 'FOOD DESK',
      contact_phone: '+923314541452',
      tax_rate: '5',
      currency: 'PKR',
      currency_symbol: 'Rs.',
      paper_size: 'auto',
      print_branding: 'true'
    };
    
    // Merge with defaults
    const finalSettings = { ...defaults, ...settings };
    
    return { success: true, data: finalSettings };

  } catch (err) {
    console.error('Get settings error:', err);
    return { success: false, error: 'Failed to fetch settings' };
  }
}

/**
 * Save settings
 */
function handleSaveSettings(event, data) {
  try {
    if (!data || typeof data !== 'object') {
      return { success: false, error: 'Invalid settings data' };
    }

    // Get current settings
    const currentSettings = getData('settings');
    
    // Merge with new settings
    const updatedSettings = { ...currentSettings, ...data };
    
    // Save updated settings
    setData('settings', updatedSettings);
    
    logAudit(null, 'update_settings', 'settings', null, null, data);

    return { success: true };

  } catch (err) {
    console.error('Save settings error:', err);
    return { success: false, error: 'Failed to save settings' };
  }
}

/**
 * Get software branding information
 */
function handleGetBranding() {
  try {
    const settingsResult = handleGetSettings();
    if (!settingsResult.success) {
      return settingsResult;
    }
    
    const settings = settingsResult.data;
    
    return {
      success: true,
      branding: {
        external_name: 'FOOD DESK', // Always fixed
        internal_name: settings.restaurant_name || 'AR Restaurant',
        contact_phone: settings.contact_phone || '+923314541452',
        chef_icon: '👨‍🍳 𝓐𝓡',
        developer_credit: 'Software developed by FOOD DESK'
      }
    };
  } catch (err) {
    console.error('Get branding error:', err);
    return { success: false, error: 'Failed to get branding' };
  }
}

module.exports = {
  handleGetSettings,
  handleSaveSettings,
  handleGetBranding
};
