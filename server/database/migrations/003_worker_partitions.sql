-- =====================================================
-- Worker Partitions — split workers into Production and
-- Loading groups (003)
-- =====================================================

ALTER TABLE workers
    ADD COLUMN partition_type ENUM('PRODUCTION', 'LOADING') NOT NULL DEFAULT 'PRODUCTION' AFTER status;

CREATE INDEX idx_workers_partition ON workers(partition_type);
