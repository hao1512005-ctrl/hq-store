-- Migration: 20261224_AddNewsIsPublished
-- Target: MySQL 8.0 (Idempotent + Tracked in schema_migrations)
-- IMPORTANT: Run on hq_store_test first. Never run on production without backup & review.

CREATE TABLE IF NOT EXISTS `schema_migrations` (
    `migration_id` VARCHAR(150) NOT NULL,
    `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`migration_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP PROCEDURE IF EXISTS `sp_migrate_20261224_news_is_published`;

DELIMITER $$
CREATE PROCEDURE `sp_migrate_20261224_news_is_published`()
BEGIN
    DECLARE v_col_exists INT DEFAULT 0;

    SELECT COUNT(*) INTO v_col_exists
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'news'
      AND COLUMN_NAME = 'is_published';

    IF v_col_exists = 0 THEN
        ALTER TABLE `news`
            ADD COLUMN `is_published` TINYINT(1) NOT NULL DEFAULT 1 AFTER `publish_date`;
    END IF;

    INSERT IGNORE INTO `schema_migrations` (`migration_id`)
    VALUES ('20261224_AddNewsIsPublished');
END$$
DELIMITER ;

CALL `sp_migrate_20261224_news_is_published`();
DROP PROCEDURE IF EXISTS `sp_migrate_20261224_news_is_published`;
