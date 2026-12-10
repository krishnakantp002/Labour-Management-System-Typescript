-- =====================================================
-- Multi-role workers (005)
-- A worker can belong to both Production and Loading, and
-- every work entry records the role the work was done under.
-- =====================================================

CREATE TABLE IF NOT EXISTS worker_partitions (
    worker_id      VARCHAR(36) NOT NULL,
    partition_type ENUM('PRODUCTION', 'LOADING') NOT NULL,
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (worker_id, partition_type),
    CONSTRAINT fk_worker_partitions_worker
        FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Every existing worker keeps their current role.
INSERT IGNORE INTO worker_partitions (worker_id, partition_type)
SELECT id, partition_type FROM workers;

-- Tag historical entries with the role the worker held at the time.
ALTER TABLE work_entries
    ADD COLUMN partition_type ENUM('PRODUCTION', 'LOADING') NULL AFTER product_id;

UPDATE work_entries we
JOIN workers w ON we.worker_id = w.id
SET we.partition_type = w.partition_type
WHERE we.partition_type IS NULL;

ALTER TABLE work_entries
    MODIFY COLUMN partition_type ENUM('PRODUCTION', 'LOADING') NOT NULL DEFAULT 'PRODUCTION';

CREATE INDEX idx_work_entries_partition ON work_entries(partition_type);
