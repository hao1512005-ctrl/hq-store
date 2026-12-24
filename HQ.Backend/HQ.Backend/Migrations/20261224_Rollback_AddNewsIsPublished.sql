-- Rollback: 20261224_Rollback_AddNewsIsPublished
-- Target: MySQL 8.0

DROP PROCEDURE IF EXISTS `sp_rollback_20261224_news_is_published`;

DELIMITER $$
CREATE PROCEDURE `sp_rollback_20261224_news_is_published`()
BEGIN
    DECLARE v_col_exists INT DEFAULT 0;

    SELECT COUNT(*) INTO v_col_exists
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'news'
      AND COLUMN_NAME = 'is_published';

    IF v_col_exists > 0 THEN
        ALTER TABLE `news`
            DROP COLUMN `is_published`;
    END IF;

    DELETE FROM `schema_migrations`
    WHERE `migration_id` = '20261224_AddNewsIsPublished';
END$$
DELIMITER ;

CALL `sp_rollback_20261224_news_is_published`();
DROP PROCEDURE IF EXISTS `sp_rollback_20261224_news_is_published`;
