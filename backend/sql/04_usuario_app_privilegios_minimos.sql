-- =====================================================================
-- Usuario de base de datos con privilegios mínimos para la aplicación
-- (corrección 7 del README de papeleta_replica, sección 19).
--
-- NO SE EJECUTA AUTOMÁTICAMENTE. Revísalo y ejecútalo con un usuario
-- administrador de MySQL (p. ej. root) cuando decidas aplicarlo.
--
-- Por qué basta con DML:
--   * El servidor (server.js) no ejecuta DDL al arrancar: las tablas y
--     columnas se crean solo con `node scripts/migrar.js`.
--   * El código de controllers/models/services no usa CREATE TEMPORARY,
--     LOCK TABLES, TRUNCATE, DROP ni procedimientos almacenados
--     (SELECT ... FOR UPDATE solo necesita SELECT + UPDATE).
--
-- Después de crearlo:
--   1. En backend/.env cambia DB_USER y DB_PASSWORD por este usuario.
--   2. Reinicia pm2 (comisiones-api).
--   3. Para migraciones (scripts/migrar.js) sigue usando un usuario con
--      permisos de esquema, pasándolo solo en esa ejecución.
-- =====================================================================

-- Cambia el host si el backend se conecta desde otra máquina
-- y reemplaza la contraseña por una segura.
CREATE USER IF NOT EXISTS 'comisiones_app'@'localhost'
  IDENTIFIED BY 'CAMBIAR_POR_UNA_CLAVE_SEGURA';

GRANT SELECT, INSERT, UPDATE, DELETE
  ON comisiones_db.* TO 'comisiones_app'@'localhost';

FLUSH PRIVILEGES;

-- Verificación
SHOW GRANTS FOR 'comisiones_app'@'localhost';
