// Settings Management
async function initSettings() {
  try {
    const container = document.getElementById('page-settings');
    if (!container) return;

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title">Settings</div>
        <div class="page-subtitle">Configure restaurant settings and preferences</div>
      </div>

      <div class="card">
        <div id="settings-form">
          <div class="loading">Loading settings...</div>
        </div>
      </div>
    `;

    await loadSettings();
  } catch (error) {
    console.error('Error initializing settings:', error);
  }
}

async function loadSettings() {
  try {
    const snapshot = await get(ref(db, 'settings'));
    const data = snapshot.val();
    
    const settings = data || {
      restaurant_name: 'AR Restaurant',
      address: '',
      phone: '',
      tax_rate: 5,
      currency: 'Rs.',
      print_receipt: true,
      auto_print_kot: false
    };

    renderSettingsForm(settings);
  } catch (error) {
    console.error('Error loading settings:', error);
    document.getElementById('settings-form').innerHTML = `<div class="error">Error loading settings: ${error.message}</div>`;
  }
}

function renderSettingsForm(settings) {
  const container = document.getElementById('settings-form');
  if (!container) return;

  container.innerHTML = `
    <div style="max-width: 600px;">
      <h3 style="margin-bottom: 20px;">Restaurant Information</h3>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Restaurant Name</label>
        <input type="text" class="form-control" id="setting-restaurant-name" value="${settings.restaurant_name || ''}">
      </div>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Address</label>
        <textarea class="form-control" id="setting-address" rows="2">${settings.address || ''}</textarea>
      </div>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Phone Number</label>
        <input type="text" class="form-control" id="setting-phone" value="${settings.phone || ''}">
      </div>

      <h3 style="margin-bottom: 20px; margin-top: 32px;">Billing & Currency</h3>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Currency Symbol</label>
        <input type="text" class="form-control" id="setting-currency" value="${settings.currency || 'Rs.'}" style="width: 100px;">
      </div>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>Tax Rate (%)</label>
        <input type="number" class="form-control" id="setting-tax-rate" value="${settings.tax_rate || 5}" style="width: 100px;">
      </div>

      <h3 style="margin-bottom: 20px; margin-top: 32px;">Printing</h3>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>
          <input type="checkbox" id="setting-print-receipt" ${settings.print_receipt ? 'checked' : ''}>
          Auto-print customer receipts
        </label>
      </div>
      
      <div class="form-group" style="margin-bottom: 16px;">
        <label>
          <input type="checkbox" id="setting-auto-print-kot" ${settings.auto_print_kot ? 'checked' : ''}>
          Auto-print KOT (Kitchen Order Ticket)
        </label>
      </div>

      <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--border);">
        <button class="btn btn-primary" onclick="saveSettings()">Save Settings</button>
      </div>
    </div>
  `;
}

window.saveSettings = async function() {
  const settings = {
    restaurant_name: document.getElementById('setting-restaurant-name').value,
    address: document.getElementById('setting-address').value,
    phone: document.getElementById('setting-phone').value,
    currency: document.getElementById('setting-currency').value,
    tax_rate: parseFloat(document.getElementById('setting-tax-rate').value) || 5,
    print_receipt: document.getElementById('setting-print-receipt').checked,
    auto_print_kot: document.getElementById('setting-auto-print-kot').checked,
    updated_at: new Date().toISOString()
  };

  try {
    await set(ref(db, 'settings'), settings);
    alert('Settings saved successfully!');
  } catch (error) {
    console.error('Error saving settings:', error);
    alert('Error saving settings');
  }
};

// Export
window.initSettings = initSettings;
