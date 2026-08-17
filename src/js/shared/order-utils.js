// src/js/shared/order-utils.js
// Centralized utilities for order validation, status transitions, and de‑duplication.

window.orderUtils = (function() {
  /**
   * Allowed status flow for orders.
   * pending -> confirmed -> preparing -> ready -> completed
   * Additionally allowed transitions to cancelled, refunded, failed from any non‑final state.
   */
  const allowedTransitions = {
    pending: ['confirmed', 'cancelled', 'failed'],
    confirmed: ['preparing', 'cancelled', 'failed'],
    preparing: ['ready', 'cancelled', 'failed'],
    ready: ['completed', 'cancelled', 'failed'],
    completed: [],
    cancelled: [],
    refunded: [],
    failed: []
  };

  /** Validate a status transition.
   * @param {string} from current status
   * @param {string} to   desired new status
   * @returns {boolean} true if allowed
   */
  function canTransition(from, to) {
    if (!from || !to) return false;
    const lowerFrom = from.toLowerCase();
    const lowerTo = to.toLowerCase();
    const allowed = allowedTransitions[lowerFrom] || [];
    return allowed.includes(lowerTo);
  }

  /** Check if an incoming Firebase event has already been processed.
   * Uses the local `processed_events` table to store unique event IDs.
   * @param {string|number} eventId
   * @returns {Promise<boolean>} true if already processed
   */
  async function isEventProcessed(eventId) {
    try {
      const result = await window.api.isEventProcessed(eventId);
      return result === true;
    } catch (error) {
      console.error('Error checking if event is processed:', error);
      return false;
    }
  }

  /** Mark an event as processed.
   * @param {string|number} eventId
   */
  async function markEventProcessed(eventId) {
    try {
      await window.api.markEventProcessed(eventId);
    } catch (error) {
      console.error('Error marking event as processed:', error);
    }
  }

  // Return public API
  return {
    canTransition,
    isEventProcessed,
    markEventProcessed
  };
})();
