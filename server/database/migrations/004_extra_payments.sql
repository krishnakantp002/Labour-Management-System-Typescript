-- =====================================================
-- Extra Payments — ad-hoc payouts to registered workers
-- or outside persons (extra work, bonuses, one-off help) (004)
-- =====================================================

CREATE TABLE IF NOT EXISTS extra_payments (
    id             VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    worker_id      VARCHAR(36),
    person_name    VARCHAR(255),
    amount         DECIMAL(10, 2) NOT NULL,
    description    VARCHAR(500),
    payment_date   DATE NOT NULL,
    recorded_by_id VARCHAR(36) NOT NULL,
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
    FOREIGN KEY (recorded_by_id) REFERENCES users(id),
    INDEX idx_extra_payments_date (payment_date),
    INDEX idx_extra_payments_worker (worker_id)
);
