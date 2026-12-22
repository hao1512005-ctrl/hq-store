-- Migration: 20261222_AddPaymentTransactionsAndPaymentStatus
-- Target: MySQL 8.0 (Idempotent + Tracked in schema_migrations + Safe Backfill)
-- IMPORTANT: Run on hq_store_test first. Never run on production without backup & review.

CREATE TABLE IF NOT EXISTS `schema_migrations` (
    `migration_id` VARCHAR(150) NOT NULL,
    `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`migration_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `payment_transactions` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `order_id` INT NOT NULL,
    `provider` VARCHAR(30) NOT NULL,
    `external_transaction_id` VARCHAR(128) NOT NULL,
    `amount` DECIMAL(15,2) NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Success',
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_payment_transactions_provider_ext_id` (`provider`, `external_transaction_id`),
    KEY `idx_payment_transactions_order_id` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP PROCEDURE IF EXISTS `sp_migrate_20261222_payment_status`;

DELIMITER $$
CREATE PROCEDURE `sp_migrate_20261222_payment_status`()
BEGIN
    DECLARE v_col_exists INT DEFAULT 0;
    DECLARE v_migration_applied INT DEFAULT 0;

    SELECT COUNT(*) INTO v_col_exists
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'orders'
      AND COLUMN_NAME = 'payment_status';

    IF v_col_exists = 0 THEN
        ALTER TABLE `orders`
            ADD COLUMN `payment_status` VARCHAR(30) NOT NULL DEFAULT 'Unpaid' AFTER `payment_method`;
    END IF;

    SELECT COUNT(*) INTO v_migration_applied
    FROM `schema_migrations`
    WHERE `migration_id` = '20261222_AddPaymentTransactionsAndPaymentStatus';

    IF v_migration_applied = 0 THEN
        -- Only mark historical Success orders as Paid when payment evidence exists (payment_date or payment_transactions).
        UPDATE `orders` o
        SET o.`payment_status` = 'Paid'
        WHERE o.`payment_status` = 'Unpaid'
          AND o.`status` = 'Success'
          AND (
              o.`payment_date` IS NOT NULL
              OR EXISTS (
                  SELECT 1 FROM `payment_transactions` pt
                  WHERE pt.`order_id` = o.`id` AND pt.`status` = 'Success'
              )
          );

        -- Historical Success orders without payment evidence are flagged NeedsReconciliation instead of blindly Paid.
        UPDATE `orders` o
        SET o.`payment_status` = 'NeedsReconciliation'
        WHERE o.`payment_status` = 'Unpaid'
          AND o.`status` = 'Success'
          AND o.`payment_date` IS NULL
          AND NOT EXISTS (
              SELECT 1 FROM `payment_transactions` pt
              WHERE pt.`order_id` = o.`id` AND pt.`status` = 'Success'
          );

        INSERT INTO `schema_migrations` (`migration_id`)
        VALUES ('20261222_AddPaymentTransactionsAndPaymentStatus');
    END IF;
END$$
DELIMITER ;

CALL `sp_migrate_20261222_payment_status`();
DROP PROCEDURE IF EXISTS `sp_migrate_20261222_payment_status`;
