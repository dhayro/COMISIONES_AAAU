-- Estructura completa de la base de datos (sin datos), al 22/12/2026, migración 042 incluida.

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `ambito_autorizadores` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ambito_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `fecha_inicio` date NOT NULL,
  `fecha_fin` date DEFAULT NULL COMMENT 'NULL = vigente hasta que se registre otro autorizador',
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_amb_aut_ambito_fecha` (`ambito_id`,`fecha_inicio`),
  KEY `fk_amb_aut_user` (`user_id`),
  CONSTRAINT `fk_amb_aut_ambito` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_amb_aut_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `ambitos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre_corto` varchar(50) NOT NULL,
  `nombre_largo` varchar(200) NOT NULL,
  `codigo` varchar(3) DEFAULT NULL,
  `direccion` varchar(255) DEFAULT NULL,
  `telefono` varchar(30) DEFAULT NULL,
  `dependencia_id` int(11) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_nombre_corto` (`nombre_corto`),
  KEY `idx_dependencia` (`dependencia_id`),
  CONSTRAINT `ambitos_ibfk_1` FOREIGN KEY (`dependencia_id`) REFERENCES `ambitos` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cargos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(255) NOT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`),
  KEY `idx_activo` (`activo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `certificaciones_credito` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nota` varchar(255) NOT NULL,
  `mes` varchar(20) NOT NULL,
  `fecha_aprobacion` date DEFAULT NULL,
  `fecha_documento` date DEFAULT NULL,
  `fecha_terminado` date DEFAULT NULL COMMENT 'Fecha cuando se marcó como TERMINADO',
  `estado_certificacion` varchar(50) DEFAULT 'PENDIENTE' COMMENT 'PENDIENTE, APROBADA, RECHAZADA',
  `estado_uso` enum('ACTIVO','SOBREGIRO','EN_PROCESO','TERMINADO','ELIMINADO','ANULADO') DEFAULT 'ACTIVO' COMMENT 'Estado del certificado de crédito',
  `tipo_documento` varchar(100) NOT NULL,
  `numero_documento` varchar(100) NOT NULL,
  `monto_certificado` decimal(15,2) DEFAULT 0.00 COMMENT 'Monto total certificado',
  `monto_utilizado` decimal(15,2) DEFAULT 0.00 COMMENT 'Monto total utilizado en comisiones',
  `justificacion` text DEFAULT NULL,
  `motivo_anulacion` varchar(500) DEFAULT NULL COMMENT 'Razón por la cual se anuló',
  `meta_id` int(11) DEFAULT NULL,
  `fuente_financiamiento_id` int(11) DEFAULT NULL,
  `usuario_id` int(11) NOT NULL,
  `ruta_archivo_pdf` varchar(500) DEFAULT NULL COMMENT 'Ruta relativa del PDF almacenado en disco',
  `nombre_archivo_pdf` varchar(255) DEFAULT NULL COMMENT 'Nombre original del PDF',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_nota_mes_documento` (`nota`,`mes`,`numero_documento`),
  KEY `idx_meta_id` (`meta_id`),
  KEY `idx_fuente_financiamiento_id` (`fuente_financiamiento_id`),
  KEY `idx_usuario_id` (`usuario_id`),
  KEY `idx_estado` (`estado_certificacion`),
  KEY `idx_mes` (`mes`),
  KEY `idx_numero_documento` (`numero_documento`),
  KEY `idx_estado_uso` (`estado_uso`),
  CONSTRAINT `certificaciones_credito_ibfk_1` FOREIGN KEY (`meta_id`) REFERENCES `metas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `certificaciones_credito_ibfk_2` FOREIGN KEY (`fuente_financiamiento_id`) REFERENCES `fuentes_financiamiento` (`id`) ON DELETE SET NULL,
  CONSTRAINT `certificaciones_credito_ibfk_3` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE VIEW `certificaciones_credito_detalladas` AS SELECT
 1 AS `id`,
  1 AS `nota`,
  1 AS `mes`,
  1 AS `fecha_aprobacion`,
  1 AS `fecha_documento`,
  1 AS `estado_certificacion`,
  1 AS `estado_uso`,
  1 AS `tipo_documento`,
  1 AS `numero_documento`,
  1 AS `justificacion`,
  1 AS `monto_certificado`,
  1 AS `monto_utilizado`,
  1 AS `monto_disponible`,
  1 AS `porcentaje_uso`,
  1 AS `meta_id`,
  1 AS `meta_nombre`,
  1 AS `numero_meta`,
  1 AS `fuente_financiamiento_id`,
  1 AS `fuente_financiamiento_nombre`,
  1 AS `usuario_id`,
  1 AS `usuario_nombre`,
  1 AS `fecha_terminado`,
  1 AS `motivo_anulacion`,
  1 AS `created_at`,
  1 AS `updated_at`,
  1 AS `total_detalles` */;
SET character_set_client = @saved_cs_client;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `certificaciones_credito_versiones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `certificacion_credito_id` int(11) NOT NULL,
  `numero_version` int(11) NOT NULL COMMENT 'Antecedente #n de la certificación',
  `nota` varchar(255) DEFAULT NULL,
  `mes` varchar(20) DEFAULT NULL,
  `fecha_aprobacion` date DEFAULT NULL,
  `fecha_documento` date DEFAULT NULL,
  `estado_certificacion` varchar(50) DEFAULT NULL,
  `tipo_documento` varchar(100) DEFAULT NULL,
  `numero_documento` varchar(100) DEFAULT NULL,
  `justificacion` text DEFAULT NULL,
  `meta_id` int(11) DEFAULT NULL,
  `fuente_financiamiento_id` int(11) DEFAULT NULL,
  `monto_certificado` decimal(15,2) NOT NULL DEFAULT 0.00,
  `ruta_archivo_pdf` varchar(500) DEFAULT NULL COMMENT 'PDF antiguo, conservado en disco',
  `nombre_archivo_pdf` varchar(255) DEFAULT NULL,
  `detalles_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL COMMENT 'Partidas tal como estaban en esa versión' CHECK (json_valid(`detalles_json`)),
  `reemplazada_por_usuario_id` int(11) DEFAULT NULL,
  `reemplazada_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cert_version` (`certificacion_credito_id`,`numero_version`),
  KEY `idx_version_cert` (`certificacion_credito_id`),
  CONSTRAINT `certificaciones_credito_versiones_ibfk_1` FOREIGN KEY (`certificacion_credito_id`) REFERENCES `certificaciones_credito` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `clasificadores` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `partida` varchar(50) NOT NULL,
  `nombre` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `partida` (`partida`),
  KEY `idx_partida` (`partida`),
  KEY `idx_nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `combustibles` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `tipo` enum('COMBUSTIBLE','LUBRICANTE') NOT NULL DEFAULT 'COMBUSTIBLE',
  `unidad_medida` varchar(30) NOT NULL DEFAULT 'GALON',
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `comision_comisionados` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `comision_id` int(11) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `clasificador_id` int(11) NOT NULL,
  `dias` int(11) NOT NULL,
  `costo_xdia` decimal(10,2) NOT NULL,
  `monto` decimal(10,2) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `observacion` text DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_comision_usuario_clasificador` (`comision_id`,`usuario_id`,`clasificador_id`),
  KEY `idx_comision` (`comision_id`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_clasificador` (`clasificador_id`),
  CONSTRAINT `comision_comisionados_ibfk_1` FOREIGN KEY (`comision_id`) REFERENCES `comisiones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `comision_comisionados_ibfk_2` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`),
  CONSTRAINT `comision_comisionados_ibfk_3` FOREIGN KEY (`clasificador_id`) REFERENCES `clasificadores` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `comisiones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ambito_id` int(11) NOT NULL,
  `lugar` varchar(100) NOT NULL,
  `ruta` varchar(255) DEFAULT NULL,
  `modalidad_viaje` enum('TERRESTRE','AEREO','FLUVIAL','AEREO-TERRESTRE','AEREO-FLUVIAL','TERRESTRE-FLUVIAL','AEREO-TERRESTRE-FLUVIAL') DEFAULT 'TERRESTRE',
  `fecha_salida` datetime NOT NULL,
  `fecha_retorno` datetime NOT NULL,
  `num_dias` int(11) NOT NULL,
  `costo_xdia` decimal(10,2) NOT NULL,
  `costo_total_comision` decimal(10,2) DEFAULT 0.00,
  `observacion` text DEFAULT NULL,
  `usuario_id` int(11) NOT NULL,
  `estado` enum('activa','finalizada','cancelada') DEFAULT 'activa',
  `aprobacion_estado` enum('PENDIENTE_APROBACION','APROBADA','RECHAZADA') DEFAULT 'PENDIENTE_APROBACION',
  `aprobado_por` int(11) DEFAULT NULL,
  `fecha_aprobacion` datetime DEFAULT NULL,
  `observacion_aprobacion` text DEFAULT NULL,
  `presupuesto_estado` enum('PRESUPUESTO POR ASIGNAR','PRESUPUESTO ASIGNADO','PRESUPUESTO RECHAZADO') DEFAULT 'PRESUPUESTO POR ASIGNAR',
  `presupuesto_documento` varchar(50) DEFAULT NULL,
  `presupuesto_numero_cut` varchar(50) DEFAULT NULL,
  `presupuesto_fecha` datetime DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `meta_id` int(11) DEFAULT NULL,
  `costo_viaje_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `aprobado_por` (`aprobado_por`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_ambito` (`ambito_id`),
  KEY `idx_estado` (`estado`),
  KEY `idx_aprobacion_estado` (`aprobacion_estado`),
  KEY `idx_presupuesto_estado` (`presupuesto_estado`),
  KEY `idx_fechas` (`fecha_salida`,`fecha_retorno`),
  KEY `idx_meta` (`meta_id`),
  KEY `idx_costo_viaje` (`costo_viaje_id`),
  CONSTRAINT `comisiones_ibfk_1` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`),
  CONSTRAINT `comisiones_ibfk_2` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `comisiones_ibfk_3` FOREIGN KEY (`aprobado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `comisiones_ibfk_4` FOREIGN KEY (`meta_id`) REFERENCES `metas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `comisiones_ibfk_5` FOREIGN KEY (`costo_viaje_id`) REFERENCES `costos_viaje` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `correlativo_control` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `ano` int(11) NOT NULL,
  `numero_inicial` int(11) NOT NULL DEFAULT 1,
  `numero_proximo` int(11) NOT NULL DEFAULT 1,
  `prefijo` varchar(50) DEFAULT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_usuario_ano` (`usuario_id`,`ano`),
  KEY `creado_por` (`creado_por`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_ano` (`ano`),
  KEY `idx_activo` (`activo`),
  CONSTRAINT `correlativo_control_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `correlativo_control_ibfk_2` FOREIGN KEY (`creado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `costos_viaje` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `costo` decimal(10,2) NOT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `detalles_certificacion_credito` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `certificacion_credito_id` int(11) NOT NULL,
  `clasificador_id` int(11) NOT NULL,
  `monto` decimal(15,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `monto_utilizado` decimal(15,2) DEFAULT 0.00 COMMENT 'Monto utilizado en formatos de emisión',
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_cert_clasificador` (`certificacion_credito_id`,`clasificador_id`),
  KEY `idx_certificacion_credito_id` (`certificacion_credito_id`),
  KEY `idx_clasificador_id` (`clasificador_id`),
  KEY `idx_detalles_monto_utilizado` (`monto_utilizado`),
  CONSTRAINT `detalles_certificacion_credito_ibfk_1` FOREIGN KEY (`certificacion_credito_id`) REFERENCES `certificaciones_credito` (`id`) ON DELETE CASCADE,
  CONSTRAINT `detalles_certificacion_credito_ibfk_2` FOREIGN KEY (`clasificador_id`) REFERENCES `clasificadores` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `feriados` (
  `fecha` date NOT NULL,
  `descripcion` varchar(150) NOT NULL,
  PRIMARY KEY (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `formato_emisiones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `comision_id` int(11) DEFAULT NULL,
  `usuario_id` int(11) NOT NULL,
  `ambito_id` int(11) DEFAULT NULL,
  `costo_viaje_id` int(11) DEFAULT NULL,
  `meta_id` int(11) DEFAULT NULL,
  `numero_documento` varchar(50) NOT NULL,
  `fecha_emision` datetime NOT NULL,
  `lugar` varchar(100) NOT NULL,
  `ruta` varchar(255) DEFAULT NULL,
  `modalidad_viaje` enum('TERRESTRE','AEREO','FLUVIAL','AEREO-TERRESTRE','AEREO-FLUVIAL','TERRESTRE-FLUVIAL','AEREO-TERRESTRE-FLUVIAL') DEFAULT 'TERRESTRE',
  `fecha_salida` datetime NOT NULL,
  `fecha_retorno` datetime NOT NULL,
  `num_dias` int(11) NOT NULL,
  `numero_siaf` varchar(10) DEFAULT NULL,
  `numero_cut` varchar(50) DEFAULT NULL,
  `codigo_cp` varchar(20) DEFAULT NULL,
  `tipo_emision` enum('ANTICIPO','REEMBOLSO') DEFAULT 'REEMBOLSO',
  `costo_xdia` decimal(10,2) NOT NULL,
  `monto_total` decimal(10,2) DEFAULT 0.00,
  `estado_emision` enum('BORRADOR','ENVIADO','RINDIENDO','DEVUELTO','RENDIDO','APROBADO','ANULADO','CANCELADO','EMITIDO','PAGADO') DEFAULT 'BORRADOR',
  `fecha_envio` datetime DEFAULT NULL,
  `fecha_pago` datetime DEFAULT NULL,
  `observacion` text DEFAULT NULL,
  `actividad_realizar` varchar(500) DEFAULT NULL,
  `creado_por` int(11) NOT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `certificacion_id` int(11) DEFAULT NULL COMMENT 'Referencia a la certificación de crédito usada',
  `fuente_financiamiento_id` int(11) DEFAULT NULL COMMENT 'Referencia a la fuente de financiamiento',
  `fecha_rendicion` datetime DEFAULT NULL COMMENT 'Fecha y hora cuando se envía la rendición',
  `motivo_devolucion` text DEFAULT NULL,
  `fecha_devolucion` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numero_documento` (`numero_documento`),
  KEY `creado_por` (`creado_por`),
  KEY `idx_comision` (`comision_id`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_costo_viaje` (`costo_viaje_id`),
  KEY `idx_meta` (`meta_id`),
  KEY `idx_estado` (`estado_emision`),
  KEY `idx_numero_documento` (`numero_documento`),
  KEY `idx_siaf` (`numero_siaf`),
  KEY `idx_cp` (`codigo_cp`),
  KEY `idx_tipo_emision` (`tipo_emision`),
  KEY `idx_fecha_emision` (`fecha_emision`),
  KEY `idx_certificacion_id` (`certificacion_id`),
  KEY `fk_formato_ambito` (`ambito_id`),
  CONSTRAINT `fk_formato_ambito` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`) ON DELETE SET NULL,
  CONSTRAINT `formato_emisiones_ibfk_1` FOREIGN KEY (`comision_id`) REFERENCES `comisiones` (`id`),
  CONSTRAINT `formato_emisiones_ibfk_2` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`),
  CONSTRAINT `formato_emisiones_ibfk_3` FOREIGN KEY (`costo_viaje_id`) REFERENCES `costos_viaje` (`id`) ON DELETE SET NULL,
  CONSTRAINT `formato_emisiones_ibfk_4` FOREIGN KEY (`meta_id`) REFERENCES `metas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `formato_emisiones_ibfk_5` FOREIGN KEY (`creado_por`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `formato_emisiones_detalles` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `formato_emision_id` int(11) NOT NULL,
  `clasificador_id` int(11) NOT NULL,
  `detalles_certificacion_credito_id` int(11) DEFAULT NULL,
  `monto` decimal(10,2) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `observacion` text DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_formato_clasificador` (`formato_emision_id`,`clasificador_id`),
  KEY `idx_formato` (`formato_emision_id`),
  KEY `idx_clasificador` (`clasificador_id`),
  KEY `idx_certificacion_detalle` (`detalles_certificacion_credito_id`),
  CONSTRAINT `formato_emisiones_detalles_ibfk_1` FOREIGN KEY (`formato_emision_id`) REFERENCES `formato_emisiones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `formato_emisiones_detalles_ibfk_2` FOREIGN KEY (`clasificador_id`) REFERENCES `clasificadores` (`id`),
  CONSTRAINT `formato_emisiones_detalles_ibfk_3` FOREIGN KEY (`detalles_certificacion_credito_id`) REFERENCES `detalles_certificacion_credito` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `fuentes_financiamiento` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(255) NOT NULL,
  `abreviatura` varchar(50) NOT NULL,
  `codigo` varchar(2) DEFAULT NULL,
  `descripcion` text DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`),
  UNIQUE KEY `abreviatura` (`abreviatura`),
  KEY `idx_activo` (`activo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `meta_ambitos` (
  `meta_id` int(11) NOT NULL,
  `ambito_id` int(11) NOT NULL,
  PRIMARY KEY (`meta_id`,`ambito_id`),
  KEY `idx_meta_ambitos_ambito` (`ambito_id`),
  CONSTRAINT `fk_meta_ambitos_ambito` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_meta_ambitos_meta` FOREIGN KEY (`meta_id`) REFERENCES `metas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `metas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(255) NOT NULL,
  `numero_meta` varchar(50) NOT NULL,
  `periodo` varchar(50) NOT NULL,
  `ambito_id` int(11) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_numero_periodo` (`numero_meta`,`periodo`),
  KEY `idx_ambito` (`ambito_id`),
  KEY `idx_periodo` (`periodo`),
  CONSTRAINT `metas_ibfk_1` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `papeleta_correlativos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ambito_id` int(11) NOT NULL,
  `tipo` enum('PAPELETA','VALE') NOT NULL,
  `anio` int(11) NOT NULL,
  `numero_inicial` int(11) NOT NULL DEFAULT 1,
  `ultimo_numero` int(11) NOT NULL DEFAULT 0,
  `actualizado_por` int(11) DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_ambito_tipo_anio` (`ambito_id`,`tipo`,`anio`),
  KEY `fk_papcorr_actualizado_por` (`actualizado_por`),
  CONSTRAINT `fk_papcorr_actualizado_por` FOREIGN KEY (`actualizado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `papeleta_correlativos_ibfk_1` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `papeleta_detalles_dia` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `papeleta_id` int(11) NOT NULL,
  `dia` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `destino` text NOT NULL,
  `hora_salida` time NOT NULL,
  `km_salida` int(11) NOT NULL,
  `hora_retorno` time NOT NULL,
  `km_retorno` int(11) NOT NULL,
  `comprobante` varchar(50) DEFAULT NULL,
  `galones` decimal(11,3) DEFAULT NULL,
  `monto` decimal(11,2) DEFAULT NULL,
  `observaciones` text DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_papeleta_dia` (`papeleta_id`,`dia`),
  CONSTRAINT `papeleta_detalles_dia_ibfk_1` FOREIGN KEY (`papeleta_id`) REFERENCES `papeletas_salida` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `papeleta_dia_combustibles` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `detalle_dia_id` int(11) NOT NULL,
  `rendicion_id` int(11) NOT NULL,
  `combustible_id` int(11) NOT NULL,
  `galones` decimal(11,3) NOT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pdc_rendicion` (`rendicion_id`),
  KEY `fk_pdc_dia` (`detalle_dia_id`),
  KEY `fk_pdc_combustible` (`combustible_id`),
  CONSTRAINT `fk_pdc_combustible` FOREIGN KEY (`combustible_id`) REFERENCES `combustibles` (`id`),
  CONSTRAINT `fk_pdc_dia` FOREIGN KEY (`detalle_dia_id`) REFERENCES `papeleta_detalles_dia` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pdc_rendicion` FOREIGN KEY (`rendicion_id`) REFERENCES `rendiciones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `papeleta_dia_rutas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `detalle_dia_id` int(11) NOT NULL,
  `orden` int(11) NOT NULL,
  `origen` varchar(255) NOT NULL,
  `hora_salida` time NOT NULL,
  `km_salida` int(11) DEFAULT NULL,
  `destino` varchar(255) NOT NULL,
  `hora_llegada` time NOT NULL,
  `km_llegada` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_pdr_dia` (`detalle_dia_id`,`orden`),
  CONSTRAINT `fk_pdr_dia` FOREIGN KEY (`detalle_dia_id`) REFERENCES `papeleta_detalles_dia` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `papeletas_salida` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `numero` varchar(20) NOT NULL,
  `anio` int(11) NOT NULL,
  `ambito_id` int(11) NOT NULL,
  `fecha_documento` date NOT NULL,
  `comisionado_id` int(11) NOT NULL,
  `asignacion_id` int(11) NOT NULL,
  `comision_id` int(11) DEFAULT NULL,
  `personal_adicional` text DEFAULT NULL,
  `destino` text NOT NULL,
  `motivo` text NOT NULL,
  `fecha_salida` datetime NOT NULL,
  `fecha_retorno` datetime NOT NULL,
  `hora_salida_real` time DEFAULT NULL,
  `km_salida` int(11) DEFAULT NULL,
  `hora_retorno_real` time DEFAULT NULL,
  `km_retorno` int(11) DEFAULT NULL,
  `estado` enum('VIGENTE','ANULADA') NOT NULL DEFAULT 'VIGENTE',
  `motivo_anulacion` varchar(255) DEFAULT NULL,
  `fecha_anulacion` datetime DEFAULT NULL,
  `anulado_por` int(11) DEFAULT NULL,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_numero_anio` (`numero`,`anio`),
  KEY `comision_id` (`comision_id`),
  KEY `anulado_por` (`anulado_por`),
  KEY `creado_por` (`creado_por`),
  KEY `idx_anio_estado` (`anio`,`estado`),
  KEY `idx_ambito` (`ambito_id`),
  KEY `idx_comisionado` (`comisionado_id`),
  KEY `idx_asignacion` (`asignacion_id`),
  KEY `idx_fecha_salida` (`fecha_salida`),
  CONSTRAINT `papeletas_salida_ibfk_1` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`),
  CONSTRAINT `papeletas_salida_ibfk_2` FOREIGN KEY (`comisionado_id`) REFERENCES `users` (`id`),
  CONSTRAINT `papeletas_salida_ibfk_3` FOREIGN KEY (`asignacion_id`) REFERENCES `vehiculo_asignaciones` (`id`),
  CONSTRAINT `papeletas_salida_ibfk_4` FOREIGN KEY (`comision_id`) REFERENCES `comisiones` (`id`) ON DELETE SET NULL,
  CONSTRAINT `papeletas_salida_ibfk_5` FOREIGN KEY (`anulado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `papeletas_salida_ibfk_6` FOREIGN KEY (`creado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `proveedores` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `razon_social` varchar(255) NOT NULL,
  `ruc_dni` varchar(20) DEFAULT NULL,
  `tipo_documento` varchar(20) DEFAULT NULL,
  `direccion` varchar(255) DEFAULT NULL,
  `telefono` varchar(50) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `contacto_nombre` varchar(150) DEFAULT NULL,
  `es_grifo` tinyint(1) NOT NULL DEFAULT 0,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_ruc_dni` (`ruc_dni`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `rendicion_dias` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `rendicion_id` int(11) NOT NULL,
  `dia` date NOT NULL,
  `monto` decimal(12,2) NOT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_rendicion_dias_rendicion` (`rendicion_id`),
  KEY `idx_rendicion_dias_dia` (`dia`),
  CONSTRAINT `fk_rendicion_dias_rendicion` FOREIGN KEY (`rendicion_id`) REFERENCES `rendiciones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `rendicion_observaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `rendicion_id` int(11) NOT NULL,
  `tipo` enum('RECHAZO','REPARTO') NOT NULL,
  `motivo` text DEFAULT NULL,
  `observado_por` int(11) DEFAULT NULL,
  `fecha_observacion` datetime DEFAULT NULL,
  `antes` text DEFAULT NULL,
  `fecha_respuesta` datetime DEFAULT NULL,
  `respondido_por` int(11) DEFAULT NULL,
  `despues` text DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_obs_rendicion` (`rendicion_id`),
  KEY `idx_obs_respuesta` (`fecha_respuesta`),
  CONSTRAINT `fk_obs_rendicion` FOREIGN KEY (`rendicion_id`) REFERENCES `rendiciones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `rendiciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `orden` int(11) DEFAULT 0,
  `formato_emision_id` int(11) DEFAULT NULL,
  `formato_emisiones_detalles_id` int(11) NOT NULL,
  `tipo_comprobante_id` int(11) DEFAULT NULL,
  `proveedor_id` int(11) DEFAULT NULL,
  `numero_comprobante` text DEFAULT NULL,
  `fecha_comprobante` date DEFAULT NULL,
  `fecha_consumo` date DEFAULT NULL,
  `consumo_distinto` tinyint(1) NOT NULL DEFAULT 0,
  `monto` decimal(10,2) DEFAULT 0.00,
  `tipo_viatitico` enum('ALIMENTACIÓN','HOSPEDAJE','MOVILIDAD_LOCAL') DEFAULT NULL,
  `estado_rendicion` enum('PENDIENTE','EN_REVISIÓN','APROBADO','RECHAZADO','VALIDADO','MANUAL') NOT NULL DEFAULT 'PENDIENTE',
  `observacion_rechazo` text DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `validacion_mensaje` text DEFAULT NULL,
  `validacion_fecha` datetime DEFAULT NULL,
  `monto_factura` decimal(12,2) DEFAULT NULL,
  `sustento_monto` text DEFAULT NULL,
  `numero_norm` varchar(255) GENERATED ALWAYS AS (nullif(ucase(trim(`numero_comprobante`)),'')) STORED,
  `reparto_solicitado` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_rendicion_comprobante` (`proveedor_id`,`tipo_comprobante_id`,`numero_norm`),
  KEY `tipo_comprobante_id` (`tipo_comprobante_id`),
  KEY `proveedor_id` (`proveedor_id`),
  KEY `idx_formato` (`formato_emision_id`),
  KEY `idx_formato_detalle` (`formato_emisiones_detalles_id`),
  KEY `idx_estado` (`estado_rendicion`),
  KEY `idx_orden_formato` (`formato_emision_id`,`orden`),
  CONSTRAINT `rendiciones_ibfk_1` FOREIGN KEY (`formato_emision_id`) REFERENCES `formato_emisiones` (`id`) ON DELETE SET NULL,
  CONSTRAINT `rendiciones_ibfk_2` FOREIGN KEY (`formato_emisiones_detalles_id`) REFERENCES `formato_emisiones_detalles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `rendiciones_ibfk_3` FOREIGN KEY (`tipo_comprobante_id`) REFERENCES `tipo_comprobante` (`id`) ON DELETE SET NULL,
  CONSTRAINT `rendiciones_ibfk_4` FOREIGN KEY (`proveedor_id`) REFERENCES `proveedores` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `rutas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `formato_emision_id` int(11) NOT NULL,
  `origen` varchar(255) NOT NULL COMMENT 'Lugar de origen del viaje',
  `fecha_salida` datetime NOT NULL COMMENT 'Fecha y hora de salida',
  `destino` varchar(255) NOT NULL COMMENT 'Lugar de destino del viaje',
  `fecha_llegada` datetime NOT NULL COMMENT 'Fecha y hora de llegada',
  `proposito` varchar(500) DEFAULT NULL COMMENT 'Propósito del viaje',
  `kilometraje` decimal(10,2) DEFAULT NULL COMMENT 'Kilómetros recorridos',
  `observaciones` text DEFAULT NULL COMMENT 'Observaciones adicionales',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_rutas_formato` (`formato_emision_id`),
  KEY `idx_rutas_fechas` (`fecha_salida`,`fecha_llegada`),
  CONSTRAINT `fk_rutas_formato` FOREIGN KEY (`formato_emision_id`) REFERENCES `formato_emisiones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tabla para registrar rutas y viajes asociados a formatos de emisión';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tipo_comprobante` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `transparencia_envios` (
  `formato_emision_id` int(11) NOT NULL,
  `fecha_envio` datetime NOT NULL DEFAULT current_timestamp(),
  `enviado_por` int(11) DEFAULT NULL,
  PRIMARY KEY (`formato_emision_id`),
  KEY `fk_transp_envio_usuario` (`enviado_por`),
  CONSTRAINT `fk_transp_envio_formato` FOREIGN KEY (`formato_emision_id`) REFERENCES `formato_emisiones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_transp_envio_usuario` FOREIGN KEY (`enviado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_ambitos` (
  `user_id` int(11) NOT NULL,
  `ambito_id` int(11) NOT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`,`ambito_id`),
  KEY `idx_user_ambitos_ambito` (`ambito_id`),
  CONSTRAINT `fk_user_ambitos_ambito` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_ambitos_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `nombre` varchar(100) NOT NULL,
  `dni` varchar(20) DEFAULT NULL,
  `cuenta_bn` varchar(20) DEFAULT NULL,
  `rol` enum('admin','jefe','usuario','administrativo') DEFAULT 'usuario',
  `ambito_id` int(11) DEFAULT NULL,
  `cargo_id` int(11) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `iniciales` varchar(10) DEFAULT NULL,
  `debe_cambiar_password` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_username` (`username`),
  KEY `idx_email` (`email`),
  KEY `idx_ambito` (`ambito_id`),
  KEY `idx_cargo` (`cargo_id`),
  KEY `idx_iniciales` (`iniciales`),
  CONSTRAINT `users_ibfk_1` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`) ON DELETE SET NULL,
  CONSTRAINT `users_ibfk_2` FOREIGN KEY (`cargo_id`) REFERENCES `cargos` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vale_combustible_detalles` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `vale_id` int(11) NOT NULL,
  `combustible_id` int(11) NOT NULL,
  `detalle` varchar(255) DEFAULT NULL,
  `cantidad` decimal(11,3) NOT NULL,
  `precio_unitario` decimal(12,4) DEFAULT NULL,
  `sub_total` decimal(11,2) DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `combustible_id` (`combustible_id`),
  KEY `idx_vale` (`vale_id`),
  CONSTRAINT `vale_combustible_detalles_ibfk_1` FOREIGN KEY (`vale_id`) REFERENCES `vales_combustible` (`id`) ON DELETE CASCADE,
  CONSTRAINT `vale_combustible_detalles_ibfk_2` FOREIGN KEY (`combustible_id`) REFERENCES `combustibles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vales_combustible` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `papeleta_id` int(11) NOT NULL,
  `numero` varchar(20) NOT NULL,
  `anio` int(11) NOT NULL,
  `ambito_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `proveedor_id` int(11) NOT NULL,
  `justificacion` text NOT NULL,
  `observacion` text DEFAULT NULL,
  `comprobante_numero` varchar(50) DEFAULT NULL,
  `comprobante_fecha` date DEFAULT NULL,
  `estado` enum('VIGENTE','ANULADO') NOT NULL DEFAULT 'VIGENTE',
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_papeleta` (`papeleta_id`),
  UNIQUE KEY `unique_numero_anio` (`numero`,`anio`),
  KEY `ambito_id` (`ambito_id`),
  KEY `proveedor_id` (`proveedor_id`),
  KEY `creado_por` (`creado_por`),
  KEY `idx_fecha` (`fecha`),
  CONSTRAINT `vales_combustible_ibfk_1` FOREIGN KEY (`papeleta_id`) REFERENCES `papeletas_salida` (`id`),
  CONSTRAINT `vales_combustible_ibfk_2` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`),
  CONSTRAINT `vales_combustible_ibfk_3` FOREIGN KEY (`proveedor_id`) REFERENCES `proveedores` (`id`),
  CONSTRAINT `vales_combustible_ibfk_4` FOREIGN KEY (`creado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vehiculo_asignaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `vehiculo_id` int(11) NOT NULL,
  `chofer_id` int(11) NOT NULL,
  `fecha_asignacion` date NOT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `creado_por` (`creado_por`),
  KEY `idx_vehiculo` (`vehiculo_id`),
  KEY `idx_chofer` (`chofer_id`),
  KEY `idx_activo` (`activo`),
  CONSTRAINT `vehiculo_asignaciones_ibfk_1` FOREIGN KEY (`vehiculo_id`) REFERENCES `vehiculos` (`id`),
  CONSTRAINT `vehiculo_asignaciones_ibfk_2` FOREIGN KEY (`chofer_id`) REFERENCES `users` (`id`),
  CONSTRAINT `vehiculo_asignaciones_ibfk_3` FOREIGN KEY (`creado_por`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vehiculo_lubricantes` (
  `vehiculo_id` int(11) NOT NULL,
  `combustible_id` int(11) NOT NULL,
  PRIMARY KEY (`vehiculo_id`,`combustible_id`),
  KEY `fk_vl_combustible` (`combustible_id`),
  CONSTRAINT `fk_vl_combustible` FOREIGN KEY (`combustible_id`) REFERENCES `combustibles` (`id`),
  CONSTRAINT `fk_vl_vehiculo` FOREIGN KEY (`vehiculo_id`) REFERENCES `vehiculos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vehiculos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `placa` varchar(15) NOT NULL,
  `clase` varchar(50) NOT NULL,
  `marca` varchar(50) DEFAULT NULL,
  `modelo` varchar(50) DEFAULT NULL,
  `condicion` varchar(30) DEFAULT NULL,
  `combustible_id` int(11) DEFAULT NULL,
  `ambito_id` int(11) NOT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_vehiculos_placa_ambito` (`placa`,`ambito_id`),
  KEY `idx_ambito` (`ambito_id`),
  KEY `idx_activo` (`activo`),
  KEY `fk_vehiculos_combustible` (`combustible_id`),
  CONSTRAINT `fk_vehiculos_combustible` FOREIGN KEY (`combustible_id`) REFERENCES `combustibles` (`id`),
  CONSTRAINT `vehiculos_ibfk_1` FOREIGN KEY (`ambito_id`) REFERENCES `ambitos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!50001 DROP VIEW IF EXISTS `certificaciones_credito_detalladas`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8 */;
/*!50001 SET character_set_results     = utf8 */;
/*!50001 SET collation_connection      = utf8_general_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `certificaciones_credito_detalladas` AS select `cc`.`id` AS `id`,`cc`.`nota` AS `nota`,`cc`.`mes` AS `mes`,`cc`.`fecha_aprobacion` AS `fecha_aprobacion`,`cc`.`fecha_documento` AS `fecha_documento`,`cc`.`estado_certificacion` AS `estado_certificacion`,`cc`.`estado_uso` AS `estado_uso`,`cc`.`tipo_documento` AS `tipo_documento`,`cc`.`numero_documento` AS `numero_documento`,`cc`.`justificacion` AS `justificacion`,`cc`.`monto_certificado` AS `monto_certificado`,`cc`.`monto_utilizado` AS `monto_utilizado`,`cc`.`monto_certificado` - `cc`.`monto_utilizado` AS `monto_disponible`,round(`cc`.`monto_utilizado` / nullif(`cc`.`monto_certificado`,0) * 100,2) AS `porcentaje_uso`,`cc`.`meta_id` AS `meta_id`,`m`.`nombre` AS `meta_nombre`,`m`.`numero_meta` AS `numero_meta`,`cc`.`fuente_financiamiento_id` AS `fuente_financiamiento_id`,`ff`.`nombre` AS `fuente_financiamiento_nombre`,`cc`.`usuario_id` AS `usuario_id`,`u`.`nombre` AS `usuario_nombre`,`cc`.`fecha_terminado` AS `fecha_terminado`,`cc`.`motivo_anulacion` AS `motivo_anulacion`,`cc`.`created_at` AS `created_at`,`cc`.`updated_at` AS `updated_at`,count(`dcc`.`id`) AS `total_detalles` from ((((`certificaciones_credito` `cc` left join `metas` `m` on(`cc`.`meta_id` = `m`.`id`)) left join `fuentes_financiamiento` `ff` on(`cc`.`fuente_financiamiento_id` = `ff`.`id`)) left join `users` `u` on(`cc`.`usuario_id` = `u`.`id`)) left join `detalles_certificacion_credito` `dcc` on(`cc`.`id` = `dcc`.`certificacion_credito_id`)) group by `cc`.`id`,`cc`.`nota`,`cc`.`mes`,`cc`.`fecha_aprobacion`,`cc`.`fecha_documento`,`cc`.`estado_certificacion`,`cc`.`estado_uso`,`cc`.`tipo_documento`,`cc`.`numero_documento`,`cc`.`justificacion`,`cc`.`monto_certificado`,`cc`.`monto_utilizado`,`cc`.`meta_id`,`m`.`nombre`,`m`.`numero_meta`,`cc`.`fuente_financiamiento_id`,`ff`.`nombre`,`cc`.`usuario_id`,`u`.`nombre`,`cc`.`fecha_terminado`,`cc`.`motivo_anulacion`,`cc`.`created_at`,`cc`.`updated_at` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

