-- Rollback: 20261222_Rollback_AddNotificationsTable
-- Target: MySQL 8.0

DROP TABLE IF EXISTS `notifications`;

DELETE FROM `schema_migrations`
WHERE `migration_id` = '20261222_AddNotificationsTable';
