-- =====================================================
-- Daily Food Allowance (006)
-- A per-day charge applied automatically when a worker is
-- marked PRESENT, deducted from their wages.
-- =====================================================

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key   VARCHAR(100) PRIMARY KEY,
    setting_value VARCHAR(500) NOT NULL,
    updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO app_settings (setting_key, setting_value)
VALUES ('food_allowance_per_day', '0');

ALTER TABLE attendance
    ADD COLUMN food_allowance DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER status;
