-- Rollback: 20261222_Rollback_AddPaymentTransactionsAndPaymentStatus
-- WARNING: DROP TABLE `payment_transactions` WILL PERMANENTLY DELETE ALL RECORDED
-- PAYMENT TRANSACTION HISTORY AND RECONCILIATION RECORDS.
-- DO NOT RUN ON PRODUCTION WITHOUT A FULL BACKUP.

DROP TABLE IF EXISTS `payment_transactions`;

DROP PROCEDURE IF EXISTS `sp_rollback_20261222_payment_status`;

DELIMITER $$
CREATE PROCEDURE `sp_rollback_20261222_payment_status`()
BEGIN
    DECLARE v_col_exists INT DEFAULT 0;
    DECLARE v_mig_table_exists INT DEFAULT 0;

    SELECT COUNT(*) INTO v_col_exists
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'orders'
      AND COLUMN_NAME = 'payment_status';

    IF v_col_exists > 0 THEN
        ALTER TABLE `orders`
            DROP COLUMN `payment_status`;
    END IF;

    SELECT COUNT(*) INTO v_mig_table_exists
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'schema_migrations';

    IF v_mig_table_exists > 0 THEN
        DELETE FROM `schema_migrations`
        WHERE `migration_id` = '20261222_AddPaymentTransactionsAndPaymentStatus';
    END IF;
END$$
DELIMITER ;

CALL `sp_rollback_20261222_payment_status`();
DROP PROCEDURE IF EXISTS `sp_rollback_20261222_payment_status`;
