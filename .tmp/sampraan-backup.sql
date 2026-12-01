-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: sampraan
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `__drizzle_migrations`
--

DROP TABLE IF EXISTS `__drizzle_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `__drizzle_migrations`
--

LOCK TABLES `__drizzle_migrations` WRITE;
/*!40000 ALTER TABLE `__drizzle_migrations` DISABLE KEYS */;
INSERT INTO `__drizzle_migrations` VALUES (1,'bd59ddb189261bf8210fff6c1565931de4bd3f770296b4b07276bc76a0f7de0f',1788592617308),(2,'fe8f39cb169361942a199ccfe188e73846cbcaff43cbd4209382c9f4f2c47ac7',1788593035053),(3,'4a522cc8b4987df8b9c7cb30148742a1ce486e1f82234206169f0ce7f231152b',1788675647100),(4,'b6ab6fba0518a9f65065683e8165012b7e15b9594fc5866bbe374ca20d8b11ee',1788915815521),(5,'21aad48ef6e326abd5cfe19192fd5e2cf2780b9fc57ff15efc4dbd4670b5b70f',1789190581042),(6,'a47c2176d1b623874a0bebacf8f637f472741930083f46c72e9dbe0e5b8e4ff4',1790480035126),(7,'62a884634b3ef58dabf8d04caedb40c74b8e17f22847471cf6f9387e604c7e0a',1790483408166),(8,'d21016d1a5ebab3f73dc048bac589a80141f95781994129b21552beb7dc67a68',1790558469879),(9,'48765fc26e5d2429f9b5ebec16ae8e7bb1ffb9bb7ab1339a6881eb1303c11ab6',1790558736309),(10,'5bf9a438abe8e6776cd16f95a05451f035c06d9f0a4e52d332478bbb5507eff0',1795609090056),(11,'9f56ce3c462c56fbfa385b6b42cc3d4532a097f02fafc6bf6733d014b5d7413c',1796012400000);
/*!40000 ALTER TABLE `__drizzle_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_access_grants`
--

DROP TABLE IF EXISTS `asset_access_grants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_access_grants` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `granteeIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `permission` enum('VIEW','EDIT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `grantedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `revokedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `asset_access_grants_asset_grantee_perm_idx` (`assetId`,`granteeIdentityId`,`permission`),
  KEY `asset_access_grants_grantedByIdentityId_identities_id_fk` (`grantedByIdentityId`),
  KEY `asset_access_grants_grantee_idx` (`granteeIdentityId`),
  CONSTRAINT `asset_access_grants_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_access_grants_grantedByIdentityId_identities_id_fk` FOREIGN KEY (`grantedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_access_grants_granteeIdentityId_identities_id_fk` FOREIGN KEY (`granteeIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_access_grants`
--

LOCK TABLES `asset_access_grants` WRITE;
/*!40000 ALTER TABLE `asset_access_grants` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_access_grants` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_approvals`
--

DROP TABLE IF EXISTS `asset_approvals`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_approvals` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requesterIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `approverIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `targetIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('PENDING','APPROVED','REJECTED','EXECUTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `reason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `decidedAt` timestamp NULL DEFAULT NULL,
  `executedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `asset_approvals_requesterIdentityId_identities_id_fk` (`requesterIdentityId`),
  KEY `asset_approvals_approverIdentityId_identities_id_fk` (`approverIdentityId`),
  KEY `asset_approvals_targetIdentityId_identities_id_fk` (`targetIdentityId`),
  KEY `asset_approvals_asset_idx` (`assetId`),
  KEY `asset_approvals_status_idx` (`status`),
  CONSTRAINT `asset_approvals_approverIdentityId_identities_id_fk` FOREIGN KEY (`approverIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_approvals_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_approvals_requesterIdentityId_identities_id_fk` FOREIGN KEY (`requesterIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_approvals_targetIdentityId_identities_id_fk` FOREIGN KEY (`targetIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_approvals`
--

LOCK TABLES `asset_approvals` WRITE;
/*!40000 ALTER TABLE `asset_approvals` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_approvals` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_content_versions`
--

DROP TABLE IF EXISTS `asset_content_versions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_content_versions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `versionNumber` int NOT NULL,
  `filename` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `originalFilename` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mimeType` varchar(127) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sizeBytes` bigint NOT NULL,
  `contentHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `storageProvider` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `storageReference` varchar(512) COLLATE utf8mb4_unicode_ci NOT NULL,
  `encryption` json NOT NULL,
  `createdByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `changeNote` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdTxHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdBlockNumber` bigint DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `asset_versions_asset_version_idx` (`assetId`,`versionNumber`),
  KEY `asset_content_versions_createdByIdentityId_identities_id_fk` (`createdByIdentityId`),
  KEY `asset_versions_asset_idx` (`assetId`),
  KEY `asset_versions_hash_idx` (`contentHash`),
  CONSTRAINT `asset_content_versions_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_content_versions_createdByIdentityId_identities_id_fk` FOREIGN KEY (`createdByIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_content_versions`
--

LOCK TABLES `asset_content_versions` WRITE;
/*!40000 ALTER TABLE `asset_content_versions` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_content_versions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_custody`
--

DROP TABLE IF EXISTS `asset_custody`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_custody` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `custodianIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `endedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `asset_custody_assetId_assets_id_fk` (`assetId`),
  KEY `asset_custody_custodianIdentityId_identities_id_fk` (`custodianIdentityId`),
  CONSTRAINT `asset_custody_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_custody_custodianIdentityId_identities_id_fk` FOREIGN KEY (`custodianIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_custody`
--

LOCK TABLES `asset_custody` WRITE;
/*!40000 ALTER TABLE `asset_custody` DISABLE KEYS */;
INSERT INTO `asset_custody` VALUES ('30afe7ce-18d7-4ebf-8365-56a5045dc2e1','1ec845d0-1187-41ba-8329-ccb580bbc51c','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','Seed custody: manager holds the firmware package','2026-11-27 15:39:44',NULL),('62a4b6c7-1e33-4559-867e-54a1e7cfb9ea','7339f106-b7bb-4daa-840f-d9fc6ac246aa','3f018a81-36ac-4dfa-898b-1802f196987a','Seed custody: auditor reviews the specification','2026-11-27 15:39:44',NULL),('70abd2d3-f4ba-4bf0-8993-8a1620613daa','9cb59f09-62a2-4d14-88f3-a7f63727e1a9','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','Seed custody: manager holds the test instrument','2026-11-27 15:39:44',NULL),('7375f9b1-8c80-4964-8ea4-aa6dcf07ead1','ec7594cc-2630-4238-8dea-b9db696408dc','885639c8-3827-4271-862a-e2ce7cab1ede','Seed custody: admin retains key material reference','2026-11-27 15:39:44',NULL);
/*!40000 ALTER TABLE `asset_custody` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_disputes`
--

DROP TABLE IF EXISTS `asset_disputes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_disputes` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `raisedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `evidenceHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
  `onChainDisputeId` int DEFAULT NULL,
  `status` enum('OPEN','UPHELD','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OPEN',
  `resolvedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resolutionReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resolvedAt` timestamp NULL DEFAULT NULL,
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `asset_disputes_assetId_assets_id_fk` (`assetId`),
  KEY `asset_disputes_raisedByIdentityId_identities_id_fk` (`raisedByIdentityId`),
  KEY `asset_disputes_resolvedByIdentityId_identities_id_fk` (`resolvedByIdentityId`),
  CONSTRAINT `asset_disputes_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_disputes_raisedByIdentityId_identities_id_fk` FOREIGN KEY (`raisedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_disputes_resolvedByIdentityId_identities_id_fk` FOREIGN KEY (`resolvedByIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_disputes`
--

LOCK TABLES `asset_disputes` WRITE;
/*!40000 ALTER TABLE `asset_disputes` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_disputes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_ownership`
--

DROP TABLE IF EXISTS `asset_ownership`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_ownership` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ownerIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `endedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `asset_ownership_assetId_assets_id_fk` (`assetId`),
  KEY `asset_ownership_ownerIdentityId_identities_id_fk` (`ownerIdentityId`),
  CONSTRAINT `asset_ownership_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_ownership_ownerIdentityId_identities_id_fk` FOREIGN KEY (`ownerIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_ownership`
--

LOCK TABLES `asset_ownership` WRITE;
/*!40000 ALTER TABLE `asset_ownership` DISABLE KEYS */;
INSERT INTO `asset_ownership` VALUES ('931297f4-369f-48fe-8cd4-906d7e0da771','1ec845d0-1187-41ba-8329-ccb580bbc51c','885639c8-3827-4271-862a-e2ce7cab1ede','2026-11-27 15:39:44',NULL);
/*!40000 ALTER TABLE `asset_ownership` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_transfer_requests`
--

DROP TABLE IF EXISTS `asset_transfer_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `asset_transfer_requests` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tokenId` varchar(160) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fromIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `toIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `acceptedAt` timestamp NULL DEFAULT NULL,
  `status` enum('PENDING','ACCEPTED','APPROVED','REJECTED','EXECUTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `approverIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decisionReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decidedAt` timestamp NULL DEFAULT NULL,
  `executedAt` timestamp NULL DEFAULT NULL,
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `asset_transfer_requests_assetId_assets_id_fk` (`assetId`),
  KEY `asset_transfer_requests_fromIdentityId_identities_id_fk` (`fromIdentityId`),
  KEY `asset_transfer_requests_toIdentityId_identities_id_fk` (`toIdentityId`),
  KEY `asset_transfer_requests_requestedByIdentityId_identities_id_fk` (`requestedByIdentityId`),
  KEY `asset_transfer_requests_approverIdentityId_identities_id_fk` (`approverIdentityId`),
  CONSTRAINT `asset_transfer_requests_approverIdentityId_identities_id_fk` FOREIGN KEY (`approverIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_transfer_requests_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `asset_transfer_requests_fromIdentityId_identities_id_fk` FOREIGN KEY (`fromIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_transfer_requests_requestedByIdentityId_identities_id_fk` FOREIGN KEY (`requestedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `asset_transfer_requests_toIdentityId_identities_id_fk` FOREIGN KEY (`toIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_transfer_requests`
--

LOCK TABLES `asset_transfer_requests` WRITE;
/*!40000 ALTER TABLE `asset_transfer_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_transfer_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `assets`
--

DROP TABLE IF EXISTS `assets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assets` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `classification` enum('PUBLIC','CONTROLLED','SENSITIVE','HIGHLY_SENSITIVE','CRITICAL') COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `ownerIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `custodianIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `integrityHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tokenId` varchar(160) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('ACTIVE','REVOKED','PENDING') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `assets_assetId_unique` (`assetId`),
  KEY `assets_owner_idx` (`ownerIdentityId`),
  KEY `assets_custodian_idx` (`custodianIdentityId`),
  CONSTRAINT `assets_custodianIdentityId_identities_id_fk` FOREIGN KEY (`custodianIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `assets_ownerIdentityId_identities_id_fk` FOREIGN KEY (`ownerIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `assets`
--

LOCK TABLES `assets` WRITE;
/*!40000 ALTER TABLE `assets` DISABLE KEYS */;
INSERT INTO `assets` VALUES ('1ec845d0-1187-41ba-8329-ccb580bbc51c','DEV-FIRMWARE-001','Restricted Firmware Package (Demo)','FIRMWARE','HIGHLY_SENSITIVE','Fictional firmware artifact for the step-up CHALLENGE demonstration.','885639c8-3827-4271-862a-e2ce7cab1ede','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','sha256:demo-firmware-integrity',NULL,'ACTIVE','2026-11-27 15:39:44','2026-11-27 15:39:44'),('7339f106-b7bb-4daa-840f-d9fc6ac246aa','DEV-SPEC-003','Radar Interface Specification (Demo)','DOCUMENT','SENSITIVE','Fictional design document; custody with the auditor for review.','885639c8-3827-4271-862a-e2ce7cab1ede','3f018a81-36ac-4dfa-898b-1802f196987a','sha256:demo-spec-integrity',NULL,'ACTIVE','2026-11-27 15:39:44','2026-11-27 15:39:44'),('9cb59f09-62a2-4d14-88f3-a7f63727e1a9','DEV-INSTRUMENT-002','Environmental Test Instrument (Demo)','INSTRUMENT','CONTROLLED','Fictional test instrument for the ALLOW transfer demonstration.','885639c8-3827-4271-862a-e2ce7cab1ede','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','sha256:demo-instrument-integrity',NULL,'ACTIVE','2026-11-27 15:39:44','2026-11-27 15:39:44'),('ec7594cc-2630-4238-8dea-b9db696408dc','DEV-KEYMAT-004','Signing Key Material Reference (Demo)','KEY_MATERIAL','CRITICAL','Fictional key-material reference record (contents never on-chain).','885639c8-3827-4271-862a-e2ce7cab1ede','885639c8-3827-4271-862a-e2ce7cab1ede','sha256:demo-keymat-integrity',NULL,'ACTIVE','2026-11-27 15:39:44','2026-11-27 15:39:44');
/*!40000 ALTER TABLE `assets` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `assurance_challenges`
--

DROP TABLE IF EXISTS `assurance_challenges`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assurance_challenges` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `did` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `operation` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resourceType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resourceId` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assuranceLevel` enum('BASELINE','ELEVATED','QUANTUM_HARDENED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `requiredAlgorithms` json NOT NULL,
  `reasonCodes` json NOT NULL,
  `audience` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ecdsaKeyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `pqcKeyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nonce` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `ecdsaVerified` tinyint(1) NOT NULL DEFAULT '0',
  `pqcVerified` tinyint(1) NOT NULL DEFAULT '0',
  `expiresAt` timestamp NOT NULL,
  `consumedAt` timestamp NULL DEFAULT NULL,
  `executedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `assurance_challenges_nonce_unique` (`nonce`),
  KEY `assurance_challenges_identity_idx` (`identityId`),
  KEY `assurance_challenges_resource_idx` (`resourceType`,`resourceId`),
  CONSTRAINT `assurance_challenges_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `assurance_challenges`
--

LOCK TABLES `assurance_challenges` WRITE;
/*!40000 ALTER TABLE `assurance_challenges` DISABLE KEYS */;
/*!40000 ALTER TABLE `assurance_challenges` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_events`
--

DROP TABLE IF EXISTS `audit_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_events` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `actorIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resourceType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resourceId` varchar(160) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decision` enum('ALLOW','DENY','CHALLENGE') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `timestamp` timestamp NOT NULL DEFAULT (now()),
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blockNumber` bigint DEFAULT NULL,
  `metadata` json DEFAULT NULL,
  `source` enum('APPLICATION','CHAIN_READ_MODEL') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'APPLICATION',
  PRIMARY KEY (`id`),
  KEY `audit_events_actorIdentityId_identities_id_fk` (`actorIdentityId`),
  KEY `audit_events_time_idx` (`timestamp`),
  KEY `audit_events_resource_idx` (`resourceType`,`resourceId`),
  CONSTRAINT `audit_events_actorIdentityId_identities_id_fk` FOREIGN KEY (`actorIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_events`
--

LOCK TABLES `audit_events` WRITE;
/*!40000 ALTER TABLE `audit_events` DISABLE KEYS */;
INSERT INTO `audit_events` VALUES ('021f0263-4350-4d66-9187-a5987789eeb7',NULL,'LOGIN_FAILED','SESSION','ad***@sampraan.dev','DENY','Invalid email or password','2026-11-27 22:22:21',NULL,NULL,'{\"source\": \"local-auth\", \"attemptedEmailDomain\": \"sampraan.dev\"}','APPLICATION'),('03129c38-e772-431b-84f8-db55e68ee6cd','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:36:17',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('0d7b3153-1590-48ec-9cba-963ecbdb14be','5da1afcc-811f-4b7f-8dc1-2de27ea08b29','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-KEYMAT-004','DENY','Role USER does not hold asset:read access for this asset','2026-11-27 22:23:54',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"NONE\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-user\", \"identityDid\": \"did:sampraan:dev-user-riya\", \"actorUserRole\": \"user\", \"stepUpPurpose\": \"content-view:ec7594cc-2630-4238-8dea-b9db696408dc\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('13646e74-7320-4a28-9a6f-ba7fff3c1100','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:46:51',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('222eb340-a6e8-4467-a76b-bba61ee14130',NULL,'LOGIN_THROTTLED','SESSION','ad***@sampraan.dev','DENY','Too many failed login attempts','2026-11-27 22:22:22',NULL,NULL,'{\"source\": \"local-auth\", \"retryAfterMs\": 899819}','APPLICATION'),('25f814f8-8899-443b-a48d-3aea3b092765','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 15:52:48',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"e223ec90a17c\"}','APPLICATION'),('29015196-2fd1-4c74-92a4-cf8029651d8b','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:17:22',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('2a98eb44-4c78-4d59-a9c6-2248401d3eaa','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:02:49',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('2d9e5a56-8a47-49b5-8974-f05a5e27c6dd',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-user','ALLOW','Local password authentication succeeded','2026-11-27 22:22:20',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('37a38bd9-6e49-4de2-aff8-bdc462883288','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 15:53:45',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"ff8a406fed15\"}','APPLICATION'),('3d196973-9081-4b67-b562-aeb9cf7bf548','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:47:00',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('3fcdc5b3-3da6-400d-8881-74b8c97518e4',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-auditor','ALLOW','Local password authentication succeeded','2026-11-29 14:10:30',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('44e2f027-c470-4fae-b8f7-864b968678bf','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:06:45',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('44e76330-d040-44e7-95f7-a67d84855bc1','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:47:00',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('453b8ae9-8978-47c5-a52b-93bf6e60406d','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:17:42',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('4aa8594d-9d4b-4a44-8202-7f0b2f57b032',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-manager','ALLOW','Local password authentication succeeded','2026-11-27 22:23:06',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('4cff5405-f078-4a7d-976c-128f55081fa6','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 22:17:22',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"4ce9d4c9dbe1\"}','APPLICATION'),('4e54e24a-6b3a-48e5-91f8-68321b3ce30d','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 22:06:45',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"00e72886092a\"}','APPLICATION'),('50ec5a9a-170f-4b6b-9240-c174d3ad9051','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 15:52:46',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"0f5f2518c657\"}','APPLICATION'),('5470dc15-7f6e-4e3f-890e-a25847693417','885639c8-3827-4271-862a-e2ce7cab1ede','BLOCKCHAIN_ANCHOR_FAILED','ASSET','DEV-INSTRUMENT-002','DENY','Seed: on-chain anchor failed — ','2026-11-27 15:39:45',NULL,NULL,'{\"source\": \"seed\"}','APPLICATION'),('582a3248-8b2e-40c2-a3d1-fc195dda86d0','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 21:56:01',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('59cc74ec-4d36-404c-a57c-fde66ca002d3',NULL,'LOGIN_FAILED','SESSION','ad***@sampraan.dev','DENY','Invalid email or password','2026-11-27 22:22:21',NULL,NULL,'{\"source\": \"local-auth\", \"attemptedEmailDomain\": \"sampraan.dev\"}','APPLICATION'),('64bc3ce4-81aa-41ce-ab88-3ffeccafbfe9','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 22:02:47',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"bb14adfa76ba\"}','APPLICATION'),('66507ff0-441c-4762-bb67-0107c8daac4e','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:05:33',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('69d8e701-7219-4b43-b30d-ffb9e0c51773',NULL,'LOGIN_FAILED','SESSION','ad***@sampraan.dev','DENY','Invalid email or password','2026-11-27 22:22:21',NULL,NULL,'{\"source\": \"local-auth\", \"attemptedEmailDomain\": \"sampraan.dev\"}','APPLICATION'),('6b24368e-d9fb-4084-8f24-c53b149fddf2','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:11:29',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('6de1a202-a8ea-4ce9-b5d7-4674a91197cd','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 22:13:40',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"9505930af1d9\"}','APPLICATION'),('728cefb6-6c45-4889-98c4-70ed48516942',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-auditor','ALLOW','Local password authentication succeeded','2026-11-29 14:17:55',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('7b5335ae-eb8f-4b7f-a8a0-a56bc2d39e6b','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 15:46:52',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"d0ca007937fb\"}','APPLICATION'),('7b8bf887-31ce-4cc7-84c2-5cc1a94ff9cc','885639c8-3827-4271-862a-e2ce7cab1ede','IDENTITY_CREATED','IDENTITY','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','ALLOW','Seed: manager identity registered','2026-11-27 15:39:45',NULL,NULL,'{\"note\": \"Fictional development data\", \"source\": \"seed\"}','APPLICATION'),('7c608605-e78a-4306-8fb0-40e4bd374521','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:06:48',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('7cd19f42-44ef-4533-98ba-da011762e818',NULL,'LOGIN_FAILED','SESSION','ad***@sampraan.dev','DENY','Invalid email or password','2026-11-27 22:22:21',NULL,NULL,'{\"source\": \"local-auth\", \"attemptedEmailDomain\": \"sampraan.dev\"}','APPLICATION'),('87a2a462-180b-479e-8de8-8b7b41d34822','3f018a81-36ac-4dfa-898b-1802f196987a','EVIDENCE_PACK_CREATED','EVIDENCE_PACK','EVP-CE71396E612A-2374','ALLOW','Evidence pack generated from organization-scoped records','2026-11-29 14:11:41',NULL,NULL,'{\"packId\": \"EVP-CE71396E612A-2374\", \"source\": \"compliance-evidence\", \"itemCount\": 67, \"aiDegraded\": true, \"categories\": [\"ASSET_REGISTRATION\", \"ASSET_VERSION\", \"PROVENANCE\", \"CUSTODY\", \"APPROVAL\", \"ACCESS_DECISION\", \"AUDIT_EVENT\", \"BLOCKCHAIN_REFERENCE\", \"INTEGRITY_VERIFICATION\"], \"aiGrounding\": \"not_attempted\", \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"anchoredCount\": 0, \"integrityHash\": \"ce71396e612a20ad3e9798088b6dd8e0d73661b4ba3b173438a8482c19c34881\", \"recordedCount\": 67, \"unavailableCount\": 4}','APPLICATION'),('8a19ddf0-a16a-4110-bc28-d6efff67109d','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:12:27',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('8feccc49-e9d6-4827-af34-156f138c0c10','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:06:48',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('935f13b2-eedf-4b5f-b397-0f794ab134f9','3f018a81-36ac-4dfa-898b-1802f196987a','EVIDENCE_PACK_EXPORTED','EVIDENCE_PACK','EVP-CE71396E612A-2374','ALLOW','Evidence pack exported','2026-11-29 14:12:54',NULL,NULL,'{\"format\": \"markdown\", \"packId\": \"EVP-CE71396E612A-2374\", \"source\": \"compliance-evidence\", \"itemCount\": 67, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"integrityHash\": \"ce71396e612a20ad3e9798088b6dd8e0d73661b4ba3b173438a8482c19c34881\", \"exportContentHash\": \"94c08f1f97bf7dde68d3bb514f2a9ee118d23c19df0479246711a564888f0e5b\"}','APPLICATION'),('9392b1c3-a9d6-43ac-98b8-4e0bad22f3fa','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:53:45',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('93a850ed-4613-4487-8d5d-74beec5fdbc6','885639c8-3827-4271-862a-e2ce7cab1ede','BLOCKCHAIN_ANCHOR_FAILED','ASSET','DEV-SPEC-003','DENY','Seed: on-chain anchor failed — ','2026-11-27 15:39:45',NULL,NULL,'{\"source\": \"seed\"}','APPLICATION'),('98ddc0cb-7ad0-4dea-8f35-7fe15052f304','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:13:44',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('9c38adeb-1b86-4440-8286-5324e739fd26','885639c8-3827-4271-862a-e2ce7cab1ede','BLOCKCHAIN_ANCHOR_FAILED','ASSET','DEV-FIRMWARE-001','DENY','Seed: on-chain anchor failed — ','2026-11-27 15:39:45',NULL,NULL,'{\"source\": \"seed\"}','APPLICATION'),('9d5bf9e2-cdac-4c37-8ac3-58fd4b599489','885639c8-3827-4271-862a-e2ce7cab1ede','BLOCKCHAIN_ANCHOR_FAILED','ASSET','DEV-KEYMAT-004','DENY','Seed: on-chain anchor failed — ','2026-11-27 15:39:45',NULL,NULL,'{\"source\": \"seed\"}','APPLICATION'),('9d8b7646-c317-4744-b221-66d490432a87','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:13:43',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('a152b40b-466e-4ba8-8c3c-aaeeb8e260e1','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:30:41',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('a1828e8d-3a94-4a33-9d62-43a59cea215f',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-admin','ALLOW','Local password authentication succeeded','2026-11-27 15:52:32',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('a24674e0-ef50-4cd8-a291-f6250e54ef26','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:52:46',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('a583efa7-1a4a-423a-8197-3cfbb20b0153','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','ASSET_ASSIGNED','ASSET','DEV-SPEC-003','ALLOW','Seed: specification placed with the auditor','2026-11-27 15:39:45',NULL,NULL,'{\"note\": \"Fictional development data\", \"source\": \"seed\"}','APPLICATION'),('ac50d52a-397f-4a5e-a0e1-ffa1860afc12','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 22:17:42',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"125e1f431e8f\"}','APPLICATION'),('af16caeb-aa26-40d2-8241-7c5aff603c63','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:52:48',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('af9490fc-027d-42d3-aa38-15278b30834a',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-user','ALLOW','Local password authentication succeeded','2026-11-29 14:13:18',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('b190f756-cb2c-469e-80a9-8be9c714c7f7','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CREATED','ASSET','DEV-INSTRUMENT-002','ALLOW','Seed: instrument asset registered','2026-11-27 15:39:45',NULL,NULL,'{\"note\": \"Fictional development data\", \"source\": \"seed\"}','APPLICATION'),('b2e5d766-ddc4-4c8f-bae3-b36689384da3','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:02:50',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('b42d6438-06f6-4cf6-9178-461f1ba5aa76','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:36:20',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('b5c6d35a-913e-4e73-854f-84c159418d16','885639c8-3827-4271-862a-e2ce7cab1ede','ROLE_ASSIGNED','IDENTITY','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','ALLOW','Seed: MANAGER role assigned','2026-11-27 15:39:45',NULL,NULL,'{\"note\": \"Fictional development data\", \"source\": \"seed\"}','APPLICATION'),('b66e0140-b7f7-4838-b25f-3bffa72589b2','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:58:08',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('b9457c0e-9769-47ee-be0f-ee5003bd0ad2','885639c8-3827-4271-862a-e2ce7cab1ede','STEP_UP_CHALLENGE_ISSUED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','2026-11-27 15:53:43',NULL,NULL,'{\"source\": \"step-up\", \"purpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"keyIdentifier\": \"key-1-8f4688131e3b\", \"nonceFingerprint\": \"cec44e087739\"}','APPLICATION'),('bf5f5191-72c1-497e-9286-a9b761d667f6','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:02:47',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('c2d98f32-1677-4825-95a0-616d27afcd89',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-auditor','ALLOW','Local password authentication succeeded','2026-11-29 14:43:25',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('c71c8b13-689a-4b3a-b727-6d2060a0b0de','3f018a81-36ac-4dfa-898b-1802f196987a','EVIDENCE_PACK_EXPORTED','EVIDENCE_PACK','EVP-CE71396E612A-2374','ALLOW','Evidence pack exported','2026-11-29 14:11:54',NULL,NULL,'{\"format\": \"json\", \"packId\": \"EVP-CE71396E612A-2374\", \"source\": \"compliance-evidence\", \"itemCount\": 67, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"integrityHash\": \"ce71396e612a20ad3e9798088b6dd8e0d73661b4ba3b173438a8482c19c34881\", \"exportContentHash\": \"9e631ad39e5e7735bf967cf9fde54379c23c9029fe1d577afd6758249b333c2a\"}','APPLICATION'),('c9256b6a-2031-424a-9286-52f45a73677f','3f018a81-36ac-4dfa-898b-1802f196987a','EVIDENCE_PACK_EXPORTED','EVIDENCE_PACK','EVP-CE71396E612A-2374','ALLOW','Evidence pack exported','2026-11-29 14:11:57',NULL,NULL,'{\"format\": \"markdown\", \"packId\": \"EVP-CE71396E612A-2374\", \"source\": \"compliance-evidence\", \"itemCount\": 67, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"integrityHash\": \"ce71396e612a20ad3e9798088b6dd8e0d73661b4ba3b173438a8482c19c34881\", \"exportContentHash\": \"c3755fe4e82be5d2a553e9acef732a94a636f03ce6863c234acbf18f7c90d6b7\"}','APPLICATION'),('c9eedc24-2e76-4474-9ee3-c7f115ae43ac','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:06:47',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('ca0e669a-acca-44b0-8a59-c6f218aa2132',NULL,'LOGIN_FAILED','SESSION','ad***@sampraan.dev','DENY','Invalid email or password','2026-11-27 22:22:21',NULL,NULL,'{\"source\": \"local-auth\", \"attemptedEmailDomain\": \"sampraan.dev\"}','APPLICATION'),('cc9ed8e9-4f0a-458f-ad29-40e9a721f342',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-admin','ALLOW','Local password authentication succeeded','2026-11-27 15:45:12',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('cd6e6bdb-7543-4e77-948d-b2998e0c8a8a','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:12:18',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('cf0e0707-ae18-45f9-badf-badfae2bd0a0','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:56:27',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('cffa5f48-db13-4766-a48c-a98ab6741f92','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:13:44',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('d0e8b141-af0c-41d1-8b6b-6a9663de214e','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:23:53',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"CUSTODIAN\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-manager\", \"identityDid\": \"did:sampraan:dev-manager-ananya\", \"actorUserRole\": \"user\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('d3b7b260-fdad-403a-9d92-ecbabd9fc3b1',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-user','ALLOW','Local password authentication succeeded','2026-11-29 14:13:11',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('d62c0427-d875-4455-b320-a61fe735a789','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:02:49',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('d6baadf5-cffb-4f79-af87-8f51cdf0124c',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-admin','ALLOW','Local password authentication succeeded','2026-11-27 22:33:34',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('d8043838-4731-49e4-b972-f3932c4e7ae2',NULL,'LOGIN_SUCCEEDED','SESSION','sampraan-dev-admin','ALLOW','Local password authentication succeeded','2026-11-27 22:22:19',NULL,NULL,'{\"source\": \"local-auth\", \"loginMethod\": \"password\"}','APPLICATION'),('da0c65cf-6d31-48d9-b4aa-78e198e31972','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 22:13:40',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('e04b00a8-2831-49ad-b348-42a461505135','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:27:34',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('e1a5b94e-9728-41f9-b5c8-7136f2a40976','5da1afcc-811f-4b7f-8dc1-2de27ea08b29','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','DENY','Role USER does not hold asset:read access for this asset','2026-11-27 22:23:54',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"NONE\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-user\", \"identityDid\": \"did:sampraan:dev-user-riya\", \"actorUserRole\": \"user\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('e594ca8f-3e7e-4473-b79f-59730b09250f','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 21:57:00',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('e840e172-f66e-4e8f-8e6a-47acdf0e31df','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:36:25',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('e9fa9849-a1dc-4de8-9946-07c14f1793ad','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:47:00',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('f08636f0-7dcf-4546-99e8-718f8280b616','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:11:46',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('f465a77e-5e03-4ec4-aa14-8e5cb12dd1cb','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 15:53:43',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('f55ac663-78e4-4cde-93d9-4c49923824ce','885639c8-3827-4271-862a-e2ce7cab1ede','ASSET_CONTENT_ACCESS_DENIED','ASSET','DEV-FIRMWARE-001','CHALLENGE','Step-up authentication is required for this operation','2026-11-27 16:36:04',NULL,NULL,'{\"source\": \"asset-content\", \"baseline\": \"OWNER\", \"versionId\": null, \"actorOpenId\": \"sampraan-dev-admin\", \"identityDid\": \"did:sampraan:dev-admin-aarav\", \"actorUserRole\": \"admin\", \"stepUpPurpose\": \"content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"requestedAction\": \"VIEW\"}','APPLICATION'),('f79a9371-84dc-45a6-990b-26ffa3ccb59a',NULL,'LOGIN_THROTTLED','SESSION','ad***@sampraan.dev','DENY','Too many failed login attempts','2026-11-27 22:22:22',NULL,NULL,'{\"source\": \"local-auth\", \"retryAfterMs\": 899898}','APPLICATION');
/*!40000 ALTER TABLE `audit_events` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_report_hashes`
--

DROP TABLE IF EXISTS `audit_report_hashes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_report_hashes` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `auditorIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reportHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `onChainReportId` int DEFAULT NULL,
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `audit_report_hashes_reportHash_unique` (`reportHash`),
  KEY `audit_report_hashes_auditorIdentityId_identities_id_fk` (`auditorIdentityId`),
  CONSTRAINT `audit_report_hashes_auditorIdentityId_identities_id_fk` FOREIGN KEY (`auditorIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_report_hashes`
--

LOCK TABLES `audit_report_hashes` WRITE;
/*!40000 ALTER TABLE `audit_report_hashes` DISABLE KEYS */;
/*!40000 ALTER TABLE `audit_report_hashes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `authorization_decisions`
--

DROP TABLE IF EXISTS `authorization_decisions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `authorization_decisions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `actorIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resourceType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resourceId` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `decision` enum('ALLOW','DENY','CHALLENGE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `policyId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `timestamp` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `authorization_decisions_policyId_policies_id_fk` (`policyId`),
  KEY `authorization_actor_time_idx` (`actorIdentityId`,`timestamp`),
  CONSTRAINT `authorization_decisions_actorIdentityId_identities_id_fk` FOREIGN KEY (`actorIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `authorization_decisions_policyId_policies_id_fk` FOREIGN KEY (`policyId`) REFERENCES `policies` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `authorization_decisions`
--

LOCK TABLES `authorization_decisions` WRITE;
/*!40000 ALTER TABLE `authorization_decisions` DISABLE KEYS */;
/*!40000 ALTER TABLE `authorization_decisions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `consent_grants`
--

DROP TABLE IF EXISTS `consent_grants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `consent_grants` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subjectIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `verifierDid` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scope` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `expiresAt` timestamp NOT NULL,
  `revokedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `consent_grants_subject_idx` (`subjectIdentityId`,`verifierDid`),
  CONSTRAINT `consent_grants_subjectIdentityId_identities_id_fk` FOREIGN KEY (`subjectIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `consent_grants`
--

LOCK TABLES `consent_grants` WRITE;
/*!40000 ALTER TABLE `consent_grants` DISABLE KEYS */;
/*!40000 ALTER TABLE `consent_grants` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `did_challenges`
--

DROP TABLE IF EXISTS `did_challenges`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `did_challenges` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `did` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nonce` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `consumedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `purpose` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AUTHENTICATION',
  `audience` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'sampraan',
  `keyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `did_challenges_nonce_unique` (`nonce`),
  KEY `did_challenges_did_idx` (`did`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `did_challenges`
--

LOCK TABLES `did_challenges` WRITE;
/*!40000 ALTER TABLE `did_challenges` DISABLE KEYS */;
/*!40000 ALTER TABLE `did_challenges` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `did_document_versions`
--

DROP TABLE IF EXISTS `did_document_versions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `did_document_versions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `versionNumber` int NOT NULL,
  `documentHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `onChainVersion` int DEFAULT NULL,
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `did_document_versions_identity_version_idx` (`identityId`,`versionNumber`),
  KEY `did_document_versions_createdByIdentityId_identities_id_fk` (`createdByIdentityId`),
  CONSTRAINT `did_document_versions_createdByIdentityId_identities_id_fk` FOREIGN KEY (`createdByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `did_document_versions_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `did_document_versions`
--

LOCK TABLES `did_document_versions` WRITE;
/*!40000 ALTER TABLE `did_document_versions` DISABLE KEYS */;
/*!40000 ALTER TABLE `did_document_versions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `did_key_records`
--

DROP TABLE IF EXISTS `did_key_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `did_key_records` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `did` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `keyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `algorithm` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EcdsaSecp256k1Recovery',
  `status` enum('ACTIVE','ROTATED','REVOKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `createdByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supersededByKeyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `note` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `deactivatedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `did_key_records_did_key_idx` (`did`,`keyIdentifier`),
  KEY `did_key_records_createdByIdentityId_identities_id_fk` (`createdByIdentityId`),
  KEY `did_key_records_did_idx` (`did`),
  CONSTRAINT `did_key_records_createdByIdentityId_identities_id_fk` FOREIGN KEY (`createdByIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `did_key_records`
--

LOCK TABLES `did_key_records` WRITE;
/*!40000 ALTER TABLE `did_key_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `did_key_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `did_records`
--

DROP TABLE IF EXISTS `did_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `did_records` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `did` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `method` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subject` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `document` json DEFAULT NULL,
  `status` enum('ACTIVE','REVOKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `revokedAt` timestamp NULL DEFAULT NULL,
  `keyStatus` enum('ACTIVE','ROTATED','REVOKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `rotatedAt` timestamp NULL DEFAULT NULL,
  `keyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rotatedFrom` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `did_records_did_unique` (`did`),
  KEY `did_records_identity_idx` (`identityId`),
  CONSTRAINT `did_records_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `did_records`
--

LOCK TABLES `did_records` WRITE;
/*!40000 ALTER TABLE `did_records` DISABLE KEYS */;
INSERT INTO `did_records` VALUES ('0ff1e511-ca68-4ec3-8423-a72a54f244b7','885639c8-3827-4271-862a-e2ce7cab1ede','did:sampraan:dev-admin-aarav','sampraan','did:sampraan:dev-admin-aarav','{\"id\": \"did:sampraan:dev-admin-aarav\", \"verificationMethod\": []}','ACTIVE','2026-11-27 15:39:44',NULL,'ACTIVE',NULL,NULL,NULL),('14e9b039-52a4-4cf4-8503-5fa2855bdea9','5da1afcc-811f-4b7f-8dc1-2de27ea08b29','did:sampraan:dev-user-riya','sampraan','did:sampraan:dev-user-riya','{\"id\": \"did:sampraan:dev-user-riya\", \"verificationMethod\": []}','ACTIVE','2026-11-27 15:39:44',NULL,'ACTIVE',NULL,NULL,NULL),('3537d63b-5c15-4e60-856b-7a538fc3ed20','3f018a81-36ac-4dfa-898b-1802f196987a','did:sampraan:dev-auditor-vikram','sampraan','did:sampraan:dev-auditor-vikram','{\"id\": \"did:sampraan:dev-auditor-vikram\", \"verificationMethod\": []}','ACTIVE','2026-11-27 15:39:44',NULL,'ACTIVE',NULL,NULL,NULL),('ba3ddce1-28ab-455b-861e-48da2e67c924','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','did:sampraan:dev-manager-ananya','sampraan','did:sampraan:dev-manager-ananya','{\"id\": \"did:sampraan:dev-manager-ananya\", \"verificationMethod\": []}','ACTIVE','2026-11-27 15:39:44',NULL,'ACTIVE',NULL,NULL,NULL);
/*!40000 ALTER TABLE `did_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `evidence_packs`
--

DROP TABLE IF EXISTS `evidence_packs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `evidence_packs` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `packId` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `organization` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `categories` json NOT NULL,
  `itemCount` int NOT NULL,
  `anchoredCount` int NOT NULL,
  `recordedCount` int NOT NULL,
  `unavailableCount` int NOT NULL,
  `integrityHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contents` json NOT NULL,
  `advisory` json NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `lastExportedAt` timestamp NULL DEFAULT NULL,
  `exportCount` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `evidence_packs_packId` (`packId`),
  KEY `evidence_packs_org_idx` (`organization`,`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `evidence_packs`
--

LOCK TABLES `evidence_packs` WRITE;
/*!40000 ALTER TABLE `evidence_packs` DISABLE KEYS */;
INSERT INTO `evidence_packs` VALUES ('ccede24e-9e12-4379-8781-3f1052c21077','EVP-CE71396E612A-2374','SAMPRAAN DEMO ORGANIZATION','3f018a81-36ac-4dfa-898b-1802f196987a','[\"ASSET_REGISTRATION\", \"ASSET_VERSION\", \"PROVENANCE\", \"CUSTODY\", \"APPROVAL\", \"ACCESS_DECISION\", \"AUDIT_EVENT\", \"BLOCKCHAIN_REFERENCE\", \"INTEGRITY_VERIFICATION\"]',67,0,67,4,'ce71396e612a20ad3e9798088b6dd8e0d73661b4ba3b173438a8482c19c34881','{\"items\": [{\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"reference\": \"assets:1ec845d0-1187-41ba-8329-ccb580bbc51c#integrity\"}, \"category\": \"INTEGRITY_VERIFICATION\", \"statement\": \"1 integrity hash(es) recorded; primary sha256:demo-firm…\", \"evidenceId\": \"ev_12f436fe1d5bcf0a64a41be7\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Content/integrity hashes are recorded but plaintext is not re-hashed during pack generation; verification status is not upgraded here.\", \"method\": \"HASH_RECORDED\", \"status\": \"RECORDED\"}, \"actorReference\": null, \"transactionHash\": null, \"integrityReference\": \"sha256:demo-firmware-integrity\"}, {\"asset\": {\"rowId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"assetId\": \"DEV-SPEC-003\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"reference\": \"assets:7339f106-b7bb-4daa-840f-d9fc6ac246aa\"}, \"category\": \"ASSET_REGISTRATION\", \"statement\": \"Radar Interface Specification (Demo) (DEV-SPEC-003, DOCUMENT, SENSITIVE) recorded with status ACTIVE.\", \"evidenceId\": \"ev_277540c2d2c5e24bc1e9270f\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": \"sha256:demo-spec-integrity\"}, {\"asset\": {\"rowId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"assetId\": \"DEV-KEYMAT-004\"}, \"source\": {\"type\": \"asset_custody\", \"recordId\": \"7375f9b1-8c80-4964-8ea4-aa6dcf07ead1\", \"reference\": \"asset_custody:7375f9b1-8c80-4964-8ea4-aa6dcf07ead1\"}, \"category\": \"CUSTODY\", \"statement\": \"Custody interval open: Seed custody: admin retains key material reference.\", \"evidenceId\": \"ev_601eafbf8a5e0ea85c7a8911\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Custody row written by the read model after a confirmed transition; no transaction hash is stored on this row.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"assetId\": \"DEV-INSTRUMENT-002\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"reference\": \"assets:9cb59f09-62a2-4d14-88f3-a7f63727e1a9\"}, \"category\": \"ASSET_REGISTRATION\", \"statement\": \"Environmental Test Instrument (Demo) (DEV-INSTRUMENT-002, INSTRUMENT, CONTROLLED) recorded with status ACTIVE.\", \"evidenceId\": \"ev_64226a0c0bb511616d70feaa\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": \"sha256:demo-instrument-integrity\"}, {\"asset\": {\"rowId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"assetId\": \"DEV-SPEC-003\"}, \"source\": {\"type\": \"asset_custody\", \"recordId\": \"62a4b6c7-1e33-4559-867e-54a1e7cfb9ea\", \"reference\": \"asset_custody:62a4b6c7-1e33-4559-867e-54a1e7cfb9ea\"}, \"category\": \"CUSTODY\", \"statement\": \"Custody interval open: Seed custody: auditor reviews the specification.\", \"evidenceId\": \"ev_73aec49a5a6415ad3bdbf549\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Custody row written by the read model after a confirmed transition; no transaction hash is stored on this row.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_fa2512f01118\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"assetId\": \"DEV-KEYMAT-004\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"reference\": \"assets:ec7594cc-2630-4238-8dea-b9db696408dc\"}, \"category\": \"ASSET_REGISTRATION\", \"statement\": \"Signing Key Material Reference (Demo) (DEV-KEYMAT-004, KEY_MATERIAL, CRITICAL) recorded with status ACTIVE.\", \"evidenceId\": \"ev_868939f7d7cbaad7bc704952\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": \"sha256:demo-keymat-integrity\"}, {\"asset\": {\"rowId\": \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"assetId\": \"DEV-INSTRUMENT-002\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"reference\": \"assets:9cb59f09-62a2-4d14-88f3-a7f63727e1a9#integrity\"}, \"category\": \"INTEGRITY_VERIFICATION\", \"statement\": \"1 integrity hash(es) recorded; primary sha256:demo-inst…\", \"evidenceId\": \"ev_86fac5af83ee3627976919ac\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Content/integrity hashes are recorded but plaintext is not re-hashed during pack generation; verification status is not upgraded here.\", \"method\": \"HASH_RECORDED\", \"status\": \"RECORDED\"}, \"actorReference\": null, \"transactionHash\": null, \"integrityReference\": \"sha256:demo-instrument-integrity\"}, {\"asset\": {\"rowId\": \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"assetId\": \"DEV-INSTRUMENT-002\"}, \"source\": {\"type\": \"asset_custody\", \"recordId\": \"70abd2d3-f4ba-4bf0-8993-8a1620613daa\", \"reference\": \"asset_custody:70abd2d3-f4ba-4bf0-8993-8a1620613daa\"}, \"category\": \"CUSTODY\", \"statement\": \"Custody interval open: Seed custody: manager holds the test instrument.\", \"evidenceId\": \"ev_8e189c5d520578d4b8386438\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Custody row written by the read model after a confirmed transition; no transaction hash is stored on this row.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_400d5dfe6235\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"reference\": \"assets:1ec845d0-1187-41ba-8329-ccb580bbc51c\"}, \"category\": \"ASSET_REGISTRATION\", \"statement\": \"Restricted Firmware Package (Demo) (DEV-FIRMWARE-001, FIRMWARE, HIGHLY_SENSITIVE) recorded with status ACTIVE.\", \"evidenceId\": \"ev_9da76500e25b2e1cdab0e0b1\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": \"sha256:demo-firmware-integrity\"}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"asset_custody\", \"recordId\": \"30afe7ce-18d7-4ebf-8365-56a5045dc2e1\", \"reference\": \"asset_custody:30afe7ce-18d7-4ebf-8365-56a5045dc2e1\"}, \"category\": \"CUSTODY\", \"statement\": \"Custody interval open: Seed custody: manager holds the firmware package.\", \"evidenceId\": \"ev_b534f77ffbfd57d2247a2d06\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Custody row written by the read model after a confirmed transition; no transaction hash is stored on this row.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_400d5dfe6235\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"assetId\": \"DEV-SPEC-003\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"reference\": \"assets:7339f106-b7bb-4daa-840f-d9fc6ac246aa#integrity\"}, \"category\": \"INTEGRITY_VERIFICATION\", \"statement\": \"1 integrity hash(es) recorded; primary sha256:demo-spec…\", \"evidenceId\": \"ev_fc3e7d2d2de869d124d7de93\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Content/integrity hashes are recorded but plaintext is not re-hashed during pack generation; verification status is not upgraded here.\", \"method\": \"HASH_RECORDED\", \"status\": \"RECORDED\"}, \"actorReference\": null, \"transactionHash\": null, \"integrityReference\": \"sha256:demo-spec-integrity\"}, {\"asset\": {\"rowId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"assetId\": \"DEV-KEYMAT-004\"}, \"source\": {\"type\": \"assets\", \"recordId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"reference\": \"assets:ec7594cc-2630-4238-8dea-b9db696408dc#integrity\"}, \"category\": \"INTEGRITY_VERIFICATION\", \"statement\": \"1 integrity hash(es) recorded; primary sha256:demo-keym…\", \"evidenceId\": \"ev_fd2ae11e2f3d6c6ea2d7e9da\", \"occurredAt\": \"2026-11-27T21:09:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Content/integrity hashes are recorded but plaintext is not re-hashed during pack generation; verification status is not upgraded here.\", \"method\": \"HASH_RECORDED\", \"status\": \"RECORDED\"}, \"actorReference\": null, \"transactionHash\": null, \"integrityReference\": \"sha256:demo-keymat-integrity\"}, {\"asset\": {\"rowId\": \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"assetId\": \"DEV-INSTRUMENT-002\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"5470dc15-7f6e-4e3f-890e-a25847693417\", \"reference\": \"audit_events:5470dc15-7f6e-4e3f-890e-a25847693417\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"BLOCKCHAIN_ANCHOR_FAILED (DENY) recorded for DEV-INSTRUMENT-002: Seed: on-chain anchor failed —\", \"evidenceId\": \"ev_1546d33b878edb7906ffee43\", \"occurredAt\": \"2026-11-27T21:09:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"assetId\": \"DEV-KEYMAT-004\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"9d5bf9e2-cdac-4c37-8ac3-58fd4b599489\", \"reference\": \"audit_events:9d5bf9e2-cdac-4c37-8ac3-58fd4b599489\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"BLOCKCHAIN_ANCHOR_FAILED (DENY) recorded for DEV-KEYMAT-004: Seed: on-chain anchor failed —\", \"evidenceId\": \"ev_77330f4ad8a22098340b7675\", \"occurredAt\": \"2026-11-27T21:09:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"assetId\": \"DEV-SPEC-003\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"a583efa7-1a4a-423a-8197-3cfbb20b0153\", \"reference\": \"audit_events:a583efa7-1a4a-423a-8197-3cfbb20b0153\"}, \"category\": \"PROVENANCE\", \"statement\": \"ASSET_ASSIGNED (ALLOW) on DEV-SPEC-003: Seed: specification placed with the auditor\", \"evidenceId\": \"ev_779a37bdb489c3ba3831f1e8\", \"occurredAt\": \"2026-11-27T21:09:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_400d5dfe6235\", \"transactionHash\": null, \"integrityReference\": \"sha256:demo-spec-integrity\"}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"9c38adeb-1b86-4440-8286-5324e739fd26\", \"reference\": \"audit_events:9c38adeb-1b86-4440-8286-5324e739fd26\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"BLOCKCHAIN_ANCHOR_FAILED (DENY) recorded for DEV-FIRMWARE-001: Seed: on-chain anchor failed —\", \"evidenceId\": \"ev_9f88aea38ce653cea54c8b13\", \"occurredAt\": \"2026-11-27T21:09:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"assetId\": \"DEV-SPEC-003\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"93a850ed-4613-4487-8d5d-74beec5fdbc6\", \"reference\": \"audit_events:93a850ed-4613-4487-8d5d-74beec5fdbc6\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"BLOCKCHAIN_ANCHOR_FAILED (DENY) recorded for DEV-SPEC-003: Seed: on-chain anchor failed —\", \"evidenceId\": \"ev_e6bb95633b34d0644a7bfeda\", \"occurredAt\": \"2026-11-27T21:09:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"13646e74-7320-4a28-9a6f-ba7fff3c1100\", \"reference\": \"audit_events:13646e74-7320-4a28-9a6f-ba7fff3c1100\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_de90391e05c36d6d17391ce2\", \"occurredAt\": \"2026-11-27T21:16:51.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"7b5335ae-eb8f-4b7f-a8a0-a56bc2d39e6b\", \"reference\": \"audit_events:7b5335ae-eb8f-4b7f-a8a0-a56bc2d39e6b\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_c32c8247467babc88498cccf\", \"occurredAt\": \"2026-11-27T21:16:52.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"e9fa9849-a1dc-4de8-9946-07c14f1793ad\", \"reference\": \"audit_events:e9fa9849-a1dc-4de8-9946-07c14f1793ad\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_15da40961ccddd59587897c8\", \"occurredAt\": \"2026-11-27T21:17:00.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"44e76330-d040-44e7-95f7-a67d84855bc1\", \"reference\": \"audit_events:44e76330-d040-44e7-95f7-a67d84855bc1\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_a3cd6139be183faf9d196020\", \"occurredAt\": \"2026-11-27T21:17:00.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"3d196973-9081-4b67-b562-aeb9cf7bf548\", \"reference\": \"audit_events:3d196973-9081-4b67-b562-aeb9cf7bf548\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_d884d83b75649d87b16cf8b7\", \"occurredAt\": \"2026-11-27T21:17:00.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"50ec5a9a-170f-4b6b-9240-c174d3ad9051\", \"reference\": \"audit_events:50ec5a9a-170f-4b6b-9240-c174d3ad9051\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_883d4196669a8bc789623c36\", \"occurredAt\": \"2026-11-27T21:22:46.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"a24674e0-ef50-4cd8-a291-f6250e54ef26\", \"reference\": \"audit_events:a24674e0-ef50-4cd8-a291-f6250e54ef26\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_ee2ce10b0905af33a5331811\", \"occurredAt\": \"2026-11-27T21:22:46.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"af16caeb-aa26-40d2-8241-7c5aff603c63\", \"reference\": \"audit_events:af16caeb-aa26-40d2-8241-7c5aff603c63\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_23c3576a97cad67707334018\", \"occurredAt\": \"2026-11-27T21:22:48.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"25f814f8-8899-443b-a48d-3aea3b092765\", \"reference\": \"audit_events:25f814f8-8899-443b-a48d-3aea3b092765\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_fd784db7c101f02563312cc1\", \"occurredAt\": \"2026-11-27T21:22:48.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"b9457c0e-9769-47ee-be0f-ee5003bd0ad2\", \"reference\": \"audit_events:b9457c0e-9769-47ee-be0f-ee5003bd0ad2\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_66923a4e4c2cbafd2a1de8d6\", \"occurredAt\": \"2026-11-27T21:23:43.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"f465a77e-5e03-4ec4-aa14-8e5cb12dd1cb\", \"reference\": \"audit_events:f465a77e-5e03-4ec4-aa14-8e5cb12dd1cb\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_d59b897f0e7db3dd137691a7\", \"occurredAt\": \"2026-11-27T21:23:43.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"37a38bd9-6e49-4de2-aff8-bdc462883288\", \"reference\": \"audit_events:37a38bd9-6e49-4de2-aff8-bdc462883288\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_891a1700a171935f04377edf\", \"occurredAt\": \"2026-11-27T21:23:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"9392b1c3-a9d6-43ac-98b8-4e0bad22f3fa\", \"reference\": \"audit_events:9392b1c3-a9d6-43ac-98b8-4e0bad22f3fa\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_be7a5c7b6ea08544ee1c0707\", \"occurredAt\": \"2026-11-27T21:23:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"cf0e0707-ae18-45f9-badf-badfae2bd0a0\", \"reference\": \"audit_events:cf0e0707-ae18-45f9-badf-badfae2bd0a0\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_192e8686d5bb5d79537559aa\", \"occurredAt\": \"2026-11-27T21:26:27.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"b66e0140-b7f7-4838-b25f-3bffa72589b2\", \"reference\": \"audit_events:b66e0140-b7f7-4838-b25f-3bffa72589b2\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_70030f050839feea152c00ef\", \"occurredAt\": \"2026-11-27T21:28:08.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"66507ff0-441c-4762-bb67-0107c8daac4e\", \"reference\": \"audit_events:66507ff0-441c-4762-bb67-0107c8daac4e\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_602a860fa17093d815c0f212\", \"occurredAt\": \"2026-11-27T21:35:33.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"6b24368e-d9fb-4084-8f24-c53b149fddf2\", \"reference\": \"audit_events:6b24368e-d9fb-4084-8f24-c53b149fddf2\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_54d4dd4353cb81a0ae59badd\", \"occurredAt\": \"2026-11-27T21:41:29.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"f08636f0-7dcf-4546-99e8-718f8280b616\", \"reference\": \"audit_events:f08636f0-7dcf-4546-99e8-718f8280b616\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_2418721ef62016f4c92253e3\", \"occurredAt\": \"2026-11-27T21:41:46.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"cd6e6bdb-7543-4e77-948d-b2998e0c8a8a\", \"reference\": \"audit_events:cd6e6bdb-7543-4e77-948d-b2998e0c8a8a\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_3f4f748318dbe38feb7ecbfa\", \"occurredAt\": \"2026-11-27T21:42:18.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"8a19ddf0-a16a-4110-bc28-d6efff67109d\", \"reference\": \"audit_events:8a19ddf0-a16a-4110-bc28-d6efff67109d\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_8f1ec12fc00f8c33ae40292b\", \"occurredAt\": \"2026-11-27T21:42:27.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"e04b00a8-2831-49ad-b348-42a461505135\", \"reference\": \"audit_events:e04b00a8-2831-49ad-b348-42a461505135\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_daf376c4de021b23fe10614f\", \"occurredAt\": \"2026-11-27T21:57:34.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"a152b40b-466e-4ba8-8c3c-aaeeb8e260e1\", \"reference\": \"audit_events:a152b40b-466e-4ba8-8c3c-aaeeb8e260e1\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_61f4d323cc94b1699e755360\", \"occurredAt\": \"2026-11-27T22:00:41.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"f55ac663-78e4-4cde-93d9-4c49923824ce\", \"reference\": \"audit_events:f55ac663-78e4-4cde-93d9-4c49923824ce\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_6511ed495ecac46d9964d033\", \"occurredAt\": \"2026-11-27T22:06:04.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"03129c38-e772-431b-84f8-db55e68ee6cd\", \"reference\": \"audit_events:03129c38-e772-431b-84f8-db55e68ee6cd\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_20764ff69894905e3d6e40d9\", \"occurredAt\": \"2026-11-27T22:06:17.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"b42d6438-06f6-4cf6-9178-461f1ba5aa76\", \"reference\": \"audit_events:b42d6438-06f6-4cf6-9178-461f1ba5aa76\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_7114f7344b0906355c08c197\", \"occurredAt\": \"2026-11-27T22:06:20.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"e840e172-f66e-4e8f-8e6a-47acdf0e31df\", \"reference\": \"audit_events:e840e172-f66e-4e8f-8e6a-47acdf0e31df\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_fe24062fc12c4c54555b22bb\", \"occurredAt\": \"2026-11-27T22:06:25.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"582a3248-8b2e-40c2-a3d1-fc195dda86d0\", \"reference\": \"audit_events:582a3248-8b2e-40c2-a3d1-fc195dda86d0\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_1d9a459e8b1d62b8df9cca52\", \"occurredAt\": \"2026-11-28T03:26:01.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"e594ca8f-3e7e-4473-b79f-59730b09250f\", \"reference\": \"audit_events:e594ca8f-3e7e-4473-b79f-59730b09250f\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_1f1b20016eea9856e4b8b090\", \"occurredAt\": \"2026-11-28T03:27:00.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"bf5f5191-72c1-497e-9286-a9b761d667f6\", \"reference\": \"audit_events:bf5f5191-72c1-497e-9286-a9b761d667f6\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_16ab4873d74122e55e988c8f\", \"occurredAt\": \"2026-11-28T03:32:47.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"64bc3ce4-81aa-41ce-ab88-3ffeccafbfe9\", \"reference\": \"audit_events:64bc3ce4-81aa-41ce-ab88-3ffeccafbfe9\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_a1581160cdc6fd049072021e\", \"occurredAt\": \"2026-11-28T03:32:47.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"d62c0427-d875-4455-b320-a61fe735a789\", \"reference\": \"audit_events:d62c0427-d875-4455-b320-a61fe735a789\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_4056790f6e74a3673cf40ea5\", \"occurredAt\": \"2026-11-28T03:32:49.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"2a98eb44-4c78-4d59-a9c6-2248401d3eaa\", \"reference\": \"audit_events:2a98eb44-4c78-4d59-a9c6-2248401d3eaa\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_d93328ff8ef14067699ff459\", \"occurredAt\": \"2026-11-28T03:32:49.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"b2e5d766-ddc4-4c8f-bae3-b36689384da3\", \"reference\": \"audit_events:b2e5d766-ddc4-4c8f-bae3-b36689384da3\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_2897eb0b551b33a8e97238d3\", \"occurredAt\": \"2026-11-28T03:32:50.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"4e54e24a-6b3a-48e5-91f8-68321b3ce30d\", \"reference\": \"audit_events:4e54e24a-6b3a-48e5-91f8-68321b3ce30d\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_0a6c85f3a3e9aee6c4c891f3\", \"occurredAt\": \"2026-11-28T03:36:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"44e2f027-c470-4fae-b8f7-864b968678bf\", \"reference\": \"audit_events:44e2f027-c470-4fae-b8f7-864b968678bf\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_ec135f6413b41054d8672342\", \"occurredAt\": \"2026-11-28T03:36:45.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"c9eedc24-2e76-4474-9ee3-c7f115ae43ac\", \"reference\": \"audit_events:c9eedc24-2e76-4474-9ee3-c7f115ae43ac\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_16e693e9f920bf2fe8f4951a\", \"occurredAt\": \"2026-11-28T03:36:47.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"7c608605-e78a-4306-8fb0-40e4bd374521\", \"reference\": \"audit_events:7c608605-e78a-4306-8fb0-40e4bd374521\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_8d2f5db11cebcec19ba7ed36\", \"occurredAt\": \"2026-11-28T03:36:48.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"8feccc49-e9d6-4827-af34-156f138c0c10\", \"reference\": \"audit_events:8feccc49-e9d6-4827-af34-156f138c0c10\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_8d86529145bf84da0b71dee0\", \"occurredAt\": \"2026-11-28T03:36:48.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"da0c65cf-6d31-48d9-b4aa-78e198e31972\", \"reference\": \"audit_events:da0c65cf-6d31-48d9-b4aa-78e198e31972\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_df52967ce02a159485973029\", \"occurredAt\": \"2026-11-28T03:43:40.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"6de1a202-a8ea-4ce9-b5d7-4674a91197cd\", \"reference\": \"audit_events:6de1a202-a8ea-4ce9-b5d7-4674a91197cd\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_e4d7cc73681b4adf0693c656\", \"occurredAt\": \"2026-11-28T03:43:40.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"9d8b7646-c317-4744-b221-66d490432a87\", \"reference\": \"audit_events:9d8b7646-c317-4744-b221-66d490432a87\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_6fe755cdc09e6615714d444d\", \"occurredAt\": \"2026-11-28T03:43:43.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"cffa5f48-db13-4766-a48c-a98ab6741f92\", \"reference\": \"audit_events:cffa5f48-db13-4766-a48c-a98ab6741f92\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_4d2c2b0964d1704940e6617a\", \"occurredAt\": \"2026-11-28T03:43:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"98ddc0cb-7ad0-4dea-8f35-7fe15052f304\", \"reference\": \"audit_events:98ddc0cb-7ad0-4dea-8f35-7fe15052f304\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_e26e70ce99f1aeed5eb9f867\", \"occurredAt\": \"2026-11-28T03:43:44.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"29015196-2fd1-4c74-92a4-cf8029651d8b\", \"reference\": \"audit_events:29015196-2fd1-4c74-92a4-cf8029651d8b\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_62567c0e909e9ee344250595\", \"occurredAt\": \"2026-11-28T03:47:22.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"4cff5405-f078-4a7d-976c-128f55081fa6\", \"reference\": \"audit_events:4cff5405-f078-4a7d-976c-128f55081fa6\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_ca5af3eb0379c9f839290f1e\", \"occurredAt\": \"2026-11-28T03:47:22.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"453b8ae9-8978-47c5-a52b-93bf6e60406d\", \"reference\": \"audit_events:453b8ae9-8978-47c5-a52b-93bf6e60406d\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_a3f06329e6cd894f2f361161\", \"occurredAt\": \"2026-11-28T03:47:42.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"ac50d52a-397f-4a5e-a0e1-ffa1860afc12\", \"reference\": \"audit_events:ac50d52a-397f-4a5e-a0e1-ffa1860afc12\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"STEP_UP_CHALLENGE_ISSUED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up challenge issued for content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"evidenceId\": \"ev_ddadb7a69fd0f6dc9d5c6f90\", \"occurredAt\": \"2026-11-28T03:47:42.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_d0cf85a514aa\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"d0e8b141-af0c-41d1-8b6b-6a9663de214e\", \"reference\": \"audit_events:d0e8b141-af0c-41d1-8b6b-6a9663de214e\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (CHALLENGE) recorded for DEV-FIRMWARE-001: Step-up authentication is required for this operation\", \"evidenceId\": \"ev_8b41698f8dd9e921ed6013bf\", \"occurredAt\": \"2026-11-28T03:53:53.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_400d5dfe6235\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"ec7594cc-2630-4238-8dea-b9db696408dc\", \"assetId\": \"DEV-KEYMAT-004\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"0d7b3153-1590-48ec-9cba-963ecbdb14be\", \"reference\": \"audit_events:0d7b3153-1590-48ec-9cba-963ecbdb14be\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (DENY) recorded for DEV-KEYMAT-004: Role USER does not hold asset:read access for this asset\", \"evidenceId\": \"ev_4b5a96d30ce766f625c7b686\", \"occurredAt\": \"2026-11-28T03:53:54.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_26e8c08693e7\", \"transactionHash\": null, \"integrityReference\": null}, {\"asset\": {\"rowId\": \"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"assetId\": \"DEV-FIRMWARE-001\"}, \"source\": {\"type\": \"audit_events\", \"recordId\": \"e1a5b94e-9728-41f9-b5c8-7136f2a40976\", \"reference\": \"audit_events:e1a5b94e-9728-41f9-b5c8-7136f2a40976\"}, \"category\": \"AUDIT_EVENT\", \"statement\": \"ASSET_CONTENT_ACCESS_DENIED (DENY) recorded for DEV-FIRMWARE-001: Role USER does not hold asset:read access for this asset\", \"evidenceId\": \"ev_974679f51ecd49636d5b91b2\", \"occurredAt\": \"2026-11-28T03:53:54.000Z\", \"blockNumber\": null, \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"verification\": {\"note\": \"Application record; no blockchain anchor is recorded for this item.\", \"method\": \"SOURCE_RECORD\", \"status\": \"RECORDED\"}, \"actorReference\": \"idn_26e8c08693e7\", \"transactionHash\": null, \"integrityReference\": null}], \"scope\": {\"to\": null, \"from\": null, \"assetIds\": [\"DEV-FIRMWARE-001\", \"DEV-SPEC-003\", \"DEV-INSTRUMENT-002\", \"DEV-KEYMAT-004\"], \"categories\": [\"ASSET_REGISTRATION\", \"ASSET_VERSION\", \"PROVENANCE\", \"CUSTODY\", \"APPROVAL\", \"ACCESS_DECISION\", \"AUDIT_EVENT\", \"BLOCKCHAIN_REFERENCE\", \"INTEGRITY_VERIFICATION\"], \"assetRowIds\": [\"1ec845d0-1187-41ba-8329-ccb580bbc51c\", \"7339f106-b7bb-4daa-840f-d9fc6ac246aa\", \"9cb59f09-62a2-4d14-88f3-a7f63727e1a9\", \"ec7594cc-2630-4238-8dea-b9db696408dc\"], \"organization\": \"SAMPRAAN DEMO ORGANIZATION\"}, \"counts\": {\"items\": 67, \"assets\": 4, \"anchored\": 0, \"recorded\": 67, \"unavailableCategories\": 4}, \"format\": \"sampraan.evidence-pack/v1\", \"limitations\": [\"This pack is a read-only projection of SAMPRAAN records at generation time; it is not a legal opinion and does not by itself certify regulatory compliance.\", \"Items labelled ANCHORED carry a transaction hash and block number recorded from a confirmed ledger receipt. No item is labelled VERIFIED: the ledger is not re-queried and no transaction is independently re-verified when a pack is generated.\", \"Application-only records are labelled RECORDED. They are evidence that SAMPRAAN recorded an event, not proof that a blockchain transaction occurred.\", \"The pack\'s own integrity is verifiable after the fact by recomputing its sha256 hash. That check proves the pack was not altered; it says nothing about the underlying transactions.\", \"Asset CONTENT is never included. Version items carry metadata and content hashes only; plaintext is not re-hashed during generation.\", \"Identity-registry lifecycle events (role changes, DID key rotations) are outside this pack\'s v1 scope unless attached to a scoped asset.\", \"Evidence created after the pack\'s generation timestamp is not included; regenerate the pack to capture later events.\"], \"unavailable\": [{\"reason\": \"Asset version history: no matching records were found in the requested scope or period.\", \"status\": \"UNAVAILABLE\", \"category\": \"ASSET_VERSION\"}, {\"reason\": \"Maker-checker approval records: no matching records were found in the requested scope or period.\", \"status\": \"UNAVAILABLE\", \"category\": \"APPROVAL\"}, {\"reason\": \"Authorization decisions: no matching records were found in the requested scope or period.\", \"status\": \"UNAVAILABLE\", \"category\": \"ACCESS_DECISION\"}, {\"reason\": \"Blockchain transaction references: no matching records were found in the requested scope or period.\", \"status\": \"UNAVAILABLE\", \"category\": \"BLOCKCHAIN_REFERENCE\"}], \"organization\": \"SAMPRAAN DEMO ORGANIZATION\", \"chainVerification\": {\"note\": \"Chain references in this pack are copied from stored receipts. No ledger query was issued and no transaction was independently confirmed during generation.\", \"method\": \"RECORDED_RECEIPT_ONLY\", \"performed\": false}}','{\"note\": \"AI-generated interpretation. Advisory only: it is not evidence, does not change verification status and is not a compliance certification.\", \"text\": \"Evidence pack for SAMPRAAN DEMO ORGANIZATION: 67 item(s) across 4 asset(s). 0 item(s) carry a recorded chain receipt and are labelled ANCHORED; 67 are RECORDED application evidence. No records were found for: ASSET_VERSION, APPROVAL, ACCESS_DECISION, BLOCKCHAIN_REFERENCE. These are listed as unavailable gaps, not as evidence. Advisory only: this narrative is generated from the pack\'s own items, does not alter verification status, and is not compliance certification.\", \"model\": \"none\", \"advisory\": true, \"degraded\": true, \"grounding\": \"not_attempted\", \"latencyMs\": 0, \"providerId\": \"deterministic\", \"deterministic\": true}','2026-11-29 14:11:41','2026-11-29 08:42:55',3);
/*!40000 ALTER TABLE `evidence_packs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `identities`
--

DROP TABLE IF EXISTS `identities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `identities` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `linkedUserId` int DEFAULT NULL,
  `displayName` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `organization` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','REVOKED','SUSPENDED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `did` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `revokedAt` timestamp NULL DEFAULT NULL,
  `lifecycleState` enum('PENDING','VERIFIED','SUSPENDED','DEACTIVATED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'VERIFIED',
  `statusReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `scope` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deactivatedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `identities_did_unique` (`did`),
  KEY `identities_linkedUserId_users_id_fk` (`linkedUserId`),
  KEY `identities_organization_idx` (`organization`),
  CONSTRAINT `identities_linkedUserId_users_id_fk` FOREIGN KEY (`linkedUserId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `identities`
--

LOCK TABLES `identities` WRITE;
/*!40000 ALTER TABLE `identities` DISABLE KEYS */;
INSERT INTO `identities` VALUES ('0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15',2,'Dev Manager (Ananya Rao)','SAMPRAAN DEMO ORGANIZATION','ACTIVE','did:sampraan:dev-manager-ananya','2026-11-27 15:39:43','2026-11-27 15:39:44',NULL,'VERIFIED',NULL,NULL,NULL),('3f018a81-36ac-4dfa-898b-1802f196987a',3,'Dev Auditor (Vikram Singh)','SAMPRAAN DEMO ORGANIZATION','ACTIVE','did:sampraan:dev-auditor-vikram','2026-11-27 15:39:43','2026-11-27 15:39:44',NULL,'VERIFIED',NULL,NULL,NULL),('5da1afcc-811f-4b7f-8dc1-2de27ea08b29',4,'Dev User (Riya Kulkarni)','SAMPRAAN DEMO ORGANIZATION','ACTIVE','did:sampraan:dev-user-riya','2026-11-27 15:39:43','2026-11-27 15:39:44',NULL,'VERIFIED',NULL,NULL,NULL),('885639c8-3827-4271-862a-e2ce7cab1ede',1,'Dev Admin (Aarav Mehta)','SAMPRAAN DEMO ORGANIZATION','ACTIVE','did:sampraan:dev-admin-aarav','2026-11-27 15:39:43','2026-11-27 15:39:44',NULL,'VERIFIED',NULL,NULL,NULL);
/*!40000 ALTER TABLE `identities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `identity_anomalies`
--

DROP TABLE IF EXISTS `identity_anomalies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `identity_anomalies` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `targetIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `flaggedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
  `onChainAnomalyId` int DEFAULT NULL,
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `identity_anomalies_targetIdentityId_identities_id_fk` (`targetIdentityId`),
  KEY `identity_anomalies_assetId_assets_id_fk` (`assetId`),
  KEY `identity_anomalies_flaggedByIdentityId_identities_id_fk` (`flaggedByIdentityId`),
  CONSTRAINT `identity_anomalies_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `identity_anomalies_flaggedByIdentityId_identities_id_fk` FOREIGN KEY (`flaggedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `identity_anomalies_targetIdentityId_identities_id_fk` FOREIGN KEY (`targetIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `identity_anomalies`
--

LOCK TABLES `identity_anomalies` WRITE;
/*!40000 ALTER TABLE `identity_anomalies` DISABLE KEYS */;
/*!40000 ALTER TABLE `identity_anomalies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `identity_roles`
--

DROP TABLE IF EXISTS `identity_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `identity_roles` (
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `roleId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assignedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`identityId`,`roleId`),
  KEY `identity_roles_roleId_roles_id_fk` (`roleId`),
  KEY `identity_roles_assignedByIdentityId_identities_id_fk` (`assignedByIdentityId`),
  CONSTRAINT `identity_roles_assignedByIdentityId_identities_id_fk` FOREIGN KEY (`assignedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `identity_roles_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `identity_roles_roleId_roles_id_fk` FOREIGN KEY (`roleId`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `identity_roles`
--

LOCK TABLES `identity_roles` WRITE;
/*!40000 ALTER TABLE `identity_roles` DISABLE KEYS */;
INSERT INTO `identity_roles` VALUES ('0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','c47ffd06-ea78-11f1-bf54-d8b32fb49e62',NULL,'2026-11-27 15:39:44'),('3f018a81-36ac-4dfa-898b-1802f196987a','c4803651-ea78-11f1-bf54-d8b32fb49e62',NULL,'2026-11-27 15:39:44'),('5da1afcc-811f-4b7f-8dc1-2de27ea08b29','c48064d9-ea78-11f1-bf54-d8b32fb49e62',NULL,'2026-11-27 15:39:44'),('885639c8-3827-4271-862a-e2ce7cab1ede','c47ec777-ea78-11f1-bf54-d8b32fb49e62',NULL,'2026-11-27 15:39:44');
/*!40000 ALTER TABLE `identity_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `key_recovery_requests`
--

DROP TABLE IF EXISTS `key_recovery_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `key_recovery_requests` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subjectIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `newKeyDigest` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('PENDING','AWAITING_ADMIN','APPROVED','REJECTED','EXECUTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `guardianApprovals` json DEFAULT NULL,
  `decidedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decisionReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `executedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `key_recovery_requests_subjectIdentityId_identities_id_fk` (`subjectIdentityId`),
  KEY `key_recovery_requests_requestedByIdentityId_identities_id_fk` (`requestedByIdentityId`),
  KEY `key_recovery_requests_decidedByIdentityId_identities_id_fk` (`decidedByIdentityId`),
  CONSTRAINT `key_recovery_requests_decidedByIdentityId_identities_id_fk` FOREIGN KEY (`decidedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `key_recovery_requests_requestedByIdentityId_identities_id_fk` FOREIGN KEY (`requestedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `key_recovery_requests_subjectIdentityId_identities_id_fk` FOREIGN KEY (`subjectIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `key_recovery_requests`
--

LOCK TABLES `key_recovery_requests` WRITE;
/*!40000 ALTER TABLE `key_recovery_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `key_recovery_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `mint_requests`
--

DROP TABLE IF EXISTS `mint_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mint_requests` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `classification` enum('PUBLIC','CONTROLLED','SENSITIVE','HIGHLY_SENSITIVE','CRITICAL') COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `integrityHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ownerIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `custodianIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requesterScope` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('PENDING','APPROVED','REJECTED','EXECUTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `decidedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decisionReason` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decidedAt` timestamp NULL DEFAULT NULL,
  `executedAt` timestamp NULL DEFAULT NULL,
  `tokenId` varchar(160) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `transactionHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `mint_requests_assetId_unique` (`assetId`),
  KEY `mint_requests_ownerIdentityId_identities_id_fk` (`ownerIdentityId`),
  KEY `mint_requests_custodianIdentityId_identities_id_fk` (`custodianIdentityId`),
  KEY `mint_requests_requestedByIdentityId_identities_id_fk` (`requestedByIdentityId`),
  KEY `mint_requests_decidedByIdentityId_identities_id_fk` (`decidedByIdentityId`),
  CONSTRAINT `mint_requests_custodianIdentityId_identities_id_fk` FOREIGN KEY (`custodianIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `mint_requests_decidedByIdentityId_identities_id_fk` FOREIGN KEY (`decidedByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `mint_requests_ownerIdentityId_identities_id_fk` FOREIGN KEY (`ownerIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `mint_requests_requestedByIdentityId_identities_id_fk` FOREIGN KEY (`requestedByIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `mint_requests`
--

LOCK TABLES `mint_requests` WRITE;
/*!40000 ALTER TABLE `mint_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `mint_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ownership_presentations`
--

DROP TABLE IF EXISTS `ownership_presentations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ownership_presentations` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subjectIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `verifierDid` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `purpose` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nonce` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL,
  `signature` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `keyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `consumedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `ownership_presentations_nonce_unique` (`nonce`),
  KEY `ownership_presentations_subjectIdentityId_identities_id_fk` (`subjectIdentityId`),
  KEY `ownership_presentations_assetId_assets_id_fk` (`assetId`),
  CONSTRAINT `ownership_presentations_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `ownership_presentations_subjectIdentityId_identities_id_fk` FOREIGN KEY (`subjectIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ownership_presentations`
--

LOCK TABLES `ownership_presentations` WRITE;
/*!40000 ALTER TABLE `ownership_presentations` DISABLE KEYS */;
/*!40000 ALTER TABLE `ownership_presentations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `key` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `permissions_key_unique` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES ('c480fd54-ea78-11f1-bf54-d8b32fb49e62','identity:create','Demo permission: identity:create','2026-11-27 15:39:43'),('c4814a50-ea78-11f1-bf54-d8b32fb49e62','identity:read','Demo permission: identity:read','2026-11-27 15:39:43'),('c48173b0-ea78-11f1-bf54-d8b32fb49e62','identity:update','Demo permission: identity:update','2026-11-27 15:39:43'),('c4819ee8-ea78-11f1-bf54-d8b32fb49e62','identity:revoke','Demo permission: identity:revoke','2026-11-27 15:39:43'),('c481c795-ea78-11f1-bf54-d8b32fb49e62','asset:create','Demo permission: asset:create','2026-11-27 15:39:43'),('c481e8d4-ea78-11f1-bf54-d8b32fb49e62','asset:read','Demo permission: asset:read','2026-11-27 15:39:43'),('c4820d27-ea78-11f1-bf54-d8b32fb49e62','asset:edit','Demo permission: asset:edit','2026-11-27 15:39:43'),('c4822bd3-ea78-11f1-bf54-d8b32fb49e62','asset:assign','Demo permission: asset:assign','2026-11-27 15:39:43'),('c482496e-ea78-11f1-bf54-d8b32fb49e62','asset:transfer','Demo permission: asset:transfer','2026-11-27 15:39:43'),('c4826939-ea78-11f1-bf54-d8b32fb49e62','asset:revoke','Demo permission: asset:revoke','2026-11-27 15:39:43'),('c48286d7-ea78-11f1-bf54-d8b32fb49e62','audit:read','Demo permission: audit:read','2026-11-27 15:39:43'),('c482a051-ea78-11f1-bf54-d8b32fb49e62','policy:create','Demo permission: policy:create','2026-11-27 15:39:43'),('c482bead-ea78-11f1-bf54-d8b32fb49e62','policy:update','Demo permission: policy:update','2026-11-27 15:39:43'),('c482dd00-ea78-11f1-bf54-d8b32fb49e62','administration:manage','Demo permission: administration:manage','2026-11-27 15:39:43');
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `policies`
--

DROP TABLE IF EXISTS `policies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `policies` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `subjectRole` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resourceType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetClassification` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `organization` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `effect` enum('ALLOW','DENY','CHALLENGE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DENY',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `policies_match_idx` (`resourceType`,`action`,`active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `policies`
--

LOCK TABLES `policies` WRITE;
/*!40000 ALTER TABLE `policies` DISABLE KEYS */;
INSERT INTO `policies` VALUES ('e344b288-fb79-4315-8e14-0ea8a4a908fe','Highly sensitive transfer guard (demo catalog)','Users cannot transfer HIGHLY_SENSITIVE assets; other roles require step-up.','USER','ASSET','TRANSFER','HIGHLY_SENSITIVE',NULL,'DENY',1,'2026-11-27 15:39:45','2026-11-27 15:39:45');
/*!40000 ALTER TABLE `policies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pqc_key_records`
--

DROP TABLE IF EXISTS `pqc_key_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pqc_key_records` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `did` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `keyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `algorithm` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ML-DSA-65',
  `publicKey` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `publicKeyFingerprint` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `keySource` enum('REGISTERED','SERVER_DERIVED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'REGISTERED',
  `status` enum('ACTIVE','ROTATED','REVOKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `registeredByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supersededByKeyIdentifier` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `note` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `deactivatedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pqc_key_records_did_key_idx` (`did`,`keyIdentifier`),
  KEY `pqc_key_records_registeredByIdentityId_identities_id_fk` (`registeredByIdentityId`),
  KEY `pqc_key_records_identity_idx` (`identityId`),
  KEY `pqc_key_records_did_idx` (`did`),
  CONSTRAINT `pqc_key_records_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `pqc_key_records_registeredByIdentityId_identities_id_fk` FOREIGN KEY (`registeredByIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pqc_key_records`
--

LOCK TABLES `pqc_key_records` WRITE;
/*!40000 ALTER TABLE `pqc_key_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `pqc_key_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `public_keys`
--

DROP TABLE IF EXISTS `public_keys`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `public_keys` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `keyIdentifier` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `algorithm` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `publicKey` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','REVOKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `revokedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `public_keys_identity_key_idx` (`identityId`,`keyIdentifier`),
  KEY `public_keys_identity_idx` (`identityId`),
  CONSTRAINT `public_keys_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `public_keys`
--

LOCK TABLES `public_keys` WRITE;
/*!40000 ALTER TABLE `public_keys` DISABLE KEYS */;
/*!40000 ALTER TABLE `public_keys` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `research_briefs`
--

DROP TABLE IF EXISTS `research_briefs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `research_briefs` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetVersionId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `revision` int NOT NULL,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `sourceReferences` json NOT NULL,
  `generator` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `briefHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('DRAFT','APPROVED','REJECTED','SUPERSEDED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `createdByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reviewerIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reviewedAt` timestamp NULL DEFAULT NULL,
  `reviewNote` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `onChainTxHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `onChainBlockNumber` bigint DEFAULT NULL,
  `supersededById` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `research_briefs_request_revision_idx` (`requestId`,`revision`),
  KEY `research_briefs_assetVersionId_asset_content_versions_id_fk` (`assetVersionId`),
  KEY `research_briefs_createdByIdentityId_identities_id_fk` (`createdByIdentityId`),
  KEY `research_briefs_reviewerIdentityId_identities_id_fk` (`reviewerIdentityId`),
  KEY `research_briefs_request_idx` (`requestId`),
  KEY `research_briefs_asset_idx` (`assetId`),
  CONSTRAINT `research_briefs_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `research_briefs_assetVersionId_asset_content_versions_id_fk` FOREIGN KEY (`assetVersionId`) REFERENCES `asset_content_versions` (`id`),
  CONSTRAINT `research_briefs_createdByIdentityId_identities_id_fk` FOREIGN KEY (`createdByIdentityId`) REFERENCES `identities` (`id`),
  CONSTRAINT `research_briefs_requestId_research_requests_id_fk` FOREIGN KEY (`requestId`) REFERENCES `research_requests` (`id`),
  CONSTRAINT `research_briefs_reviewerIdentityId_identities_id_fk` FOREIGN KEY (`reviewerIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `research_briefs`
--

LOCK TABLES `research_briefs` WRITE;
/*!40000 ALTER TABLE `research_briefs` DISABLE KEYS */;
/*!40000 ALTER TABLE `research_briefs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `research_requests`
--

DROP TABLE IF EXISTS `research_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `research_requests` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assetVersionId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `requestedByIdentityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `organization` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `question` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sharedContext` json NOT NULL,
  `sharedFields` json NOT NULL,
  `status` enum('PENDING','PROCESSING','DRAFT_READY','APPROVED','REJECTED','FAILED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `stage` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'VALIDATING_PERMISSIONS',
  `stageTimeline` json DEFAULT NULL,
  `correlationId` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `provider` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TINYFISH',
  `searchResultCount` int NOT NULL DEFAULT '0',
  `fetchedSourceCount` int NOT NULL DEFAULT '0',
  `failureReason` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `startedAt` timestamp NULL DEFAULT NULL,
  `completedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `research_requests_assetVersionId_asset_content_versions_id_fk` (`assetVersionId`),
  KEY `research_requests_requestedByIdentityId_identities_id_fk` (`requestedByIdentityId`),
  KEY `research_requests_asset_idx` (`assetId`),
  KEY `research_requests_status_idx` (`status`),
  KEY `research_requests_organization_idx` (`organization`),
  CONSTRAINT `research_requests_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `research_requests_assetVersionId_asset_content_versions_id_fk` FOREIGN KEY (`assetVersionId`) REFERENCES `asset_content_versions` (`id`),
  CONSTRAINT `research_requests_requestedByIdentityId_identities_id_fk` FOREIGN KEY (`requestedByIdentityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `research_requests`
--

LOCK TABLES `research_requests` WRITE;
/*!40000 ALTER TABLE `research_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `research_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `research_sources`
--

DROP TABLE IF EXISTS `research_sources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `research_sources` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requestId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `position` int NOT NULL,
  `title` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `canonicalUrl` varchar(2048) COLLATE utf8mb4_unicode_ci NOT NULL,
  `domain` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `excerpt` text COLLATE utf8mb4_unicode_ci,
  `normalizedSummary` text COLLATE utf8mb4_unicode_ci,
  `contentHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `publishedDate` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `retrievedAt` timestamp NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `research_sources_request_position_idx` (`requestId`,`position`),
  KEY `research_sources_request_idx` (`requestId`),
  CONSTRAINT `research_sources_requestId_research_requests_id_fk` FOREIGN KEY (`requestId`) REFERENCES `research_requests` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `research_sources`
--

LOCK TABLES `research_sources` WRITE;
/*!40000 ALTER TABLE `research_sources` DISABLE KEYS */;
/*!40000 ALTER TABLE `research_sources` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `roleId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `permissionId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`roleId`,`permissionId`),
  KEY `role_permissions_permissionId_permissions_id_fk` (`permissionId`),
  CONSTRAINT `role_permissions_permissionId_permissions_id_fk` FOREIGN KEY (`permissionId`) REFERENCES `permissions` (`id`),
  CONSTRAINT `role_permissions_roleId_roles_id_fk` FOREIGN KEY (`roleId`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES ('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c480fd54-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c4814a50-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c48173b0-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c4819ee8-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c481c795-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c481e8d4-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c4820d27-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c4822bd3-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c482496e-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c4826939-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c48286d7-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c482a051-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c482bead-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ec777-ea78-11f1-bf54-d8b32fb49e62','c482dd00-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','c4814a50-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','c481e8d4-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','c4820d27-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','c4822bd3-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','c482496e-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','c48286d7-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c4803651-ea78-11f1-bf54-d8b32fb49e62','c4814a50-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c4803651-ea78-11f1-bf54-d8b32fb49e62','c481e8d4-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c4803651-ea78-11f1-bf54-d8b32fb49e62','c48286d7-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43'),('c48064d9-ea78-11f1-bf54-d8b32fb49e62','c481e8d4-ea78-11f1-bf54-d8b32fb49e62','2026-11-27 15:39:43');
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `roles_name_unique` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES ('c47ec777-ea78-11f1-bf54-d8b32fb49e62','ADMIN','Full administrative control: identities, roles, assets, policies, audit, access grants.','2026-11-27 15:39:43'),('c47ffd06-ea78-11f1-bf54-d8b32fb49e62','MANAGER','Operate on permitted assets: edit content, create versions, assign and transfer custody.','2026-11-27 15:39:43'),('c4803651-ea78-11f1-bf54-d8b32fb49e62','AUDITOR','Read-only inspection of assets, provenance, and the audit trail. No mutation.','2026-11-27 15:39:43'),('c48064d9-ea78-11f1-bf54-d8b32fb49e62','USER','Explicitly permitted operations only (asset:read). No content or custody mutations.','2026-11-27 15:39:43');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `security_alerts`
--

DROP TABLE IF EXISTS `security_alerts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `security_alerts` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `severity` enum('LOW','MEDIUM','HIGH','CRITICAL') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'MEDIUM',
  `status` enum('OPEN','INVESTIGATING','RESOLVED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OPEN',
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `assetId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `riskScore` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `resolvedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `security_alerts_identityId_identities_id_fk` (`identityId`),
  KEY `security_alerts_assetId_assets_id_fk` (`assetId`),
  CONSTRAINT `security_alerts_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets` (`id`),
  CONSTRAINT `security_alerts_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `security_alerts`
--

LOCK TABLES `security_alerts` WRITE;
/*!40000 ALTER TABLE `security_alerts` DISABLE KEYS */;
INSERT INTO `security_alerts` VALUES ('8732e45e-f367-483d-930b-668ae19600e7','Blockchain submission failures (4)','HIGH','OPEN',NULL,NULL,'Advisory rule R3: 4 blockchain transaction/anchor failure(s) in the recent audit window. Anchoring is best-effort by design, but clusters of failures may indicate chain or operator-key issues. [rule-fingerprint:R3-CHAIN-FAILURES:system:2026-11-27]',75,'2026-11-27 15:46:51',NULL),('9681ef4f-8c1d-4a07-80e9-54605b6d1cd9','Repeated login failures (5)','MEDIUM','OPEN',NULL,NULL,'Advisory rule R7: 5 failed/throttled login attempt(s) in the recent audit window — possible credential guessing against local accounts. Per-account throttling is enforced by the login path; this signal is for investigators. [rule-fingerprint:R7-LOGIN-FAILURES:system:2026-11-27]',50,'2026-11-27 22:22:22',NULL);
/*!40000 ALTER TABLE `security_alerts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sessions`
--

DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sessionId` varchar(512) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `revokedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `sessions_sessionId_unique` (`sessionId`),
  KEY `sessions_identityId_identities_id_fk` (`identityId`),
  CONSTRAINT `sessions_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
INSERT INTO `sessions` VALUES ('0da2ae33-3e9f-44a0-8bd5-a5caab37ecdf','885639c8-3827-4271-862a-e2ce7cab1ede','1cb4968a57834ab35e52580f97ee20427f20683921b79b14324ef7b7e8cefcf5','2026-12-04 10:22:33',NULL,'2026-11-27 15:52:32'),('13a9a024-91cf-4730-900d-d88018ae9088','885639c8-3827-4271-862a-e2ce7cab1ede','5354752827dc1db60a3043794ad6177b180e0a9b7c43567cc2705e32c9d7329d','2026-12-04 17:03:34',NULL,'2026-11-27 22:33:34'),('4dfa1dff-6813-44f2-9e84-0013dd4a8f97','885639c8-3827-4271-862a-e2ce7cab1ede','fc66d397cd55f627e5e6156f33e9c986f16d0580ee07e0ad656d7b7f1aee0150','2026-12-04 16:52:20',NULL,'2026-11-27 22:22:19'),('5029f73f-059d-441c-9c80-23e48c7c3a26','5da1afcc-811f-4b7f-8dc1-2de27ea08b29','902e0927170d37cb21c7aee7b5731ae8cba7ef19005d4ad8a96668ff5d4d7693','2026-12-06 08:43:18',NULL,'2026-11-29 14:13:18'),('602b7895-2783-422c-93dc-1d38cb3ace6b','5da1afcc-811f-4b7f-8dc1-2de27ea08b29','83eb8fc13c9fdc4c4417ce6887781c6ae366eeea0ac766e97220c93284b6de1d','2026-12-06 08:43:12',NULL,'2026-11-29 14:13:11'),('61e56bbb-3487-4c6a-9302-8e1f50cb9fa3','0ebb0d8d-59a3-40d2-88c0-5ab8f7644f15','164a932c90947a326550cc01261b40abb0ac0d675e7dea6b8b05570e2672e200','2026-12-04 16:53:07',NULL,'2026-11-27 22:23:06'),('922d13d3-9a5f-48f5-9c6b-967e73647a79','885639c8-3827-4271-862a-e2ce7cab1ede','dbaa8f255a1a4e4cee9f58ef5c33c385ee983e0a62fded04d250fc91b915df74','2026-12-04 10:15:12',NULL,'2026-11-27 15:45:12'),('a83ea564-1e73-42f3-a93e-70530438de1a','5da1afcc-811f-4b7f-8dc1-2de27ea08b29','8ec9dd4a1a4d29a80adb73cb541b5dd5b36555b8c0f3be3594da7ae256b0946b','2026-12-04 16:52:20',NULL,'2026-11-27 22:22:20'),('b0d97553-9e34-40fb-acda-94e717e41314','3f018a81-36ac-4dfa-898b-1802f196987a','08afa666017af242118ee29e2470906b4e855baaefd66ebb0db6bd27591d2441','2026-12-06 08:47:55',NULL,'2026-11-29 14:17:55'),('cd31293c-f5d7-4415-931f-2a7b4be7d573','3f018a81-36ac-4dfa-898b-1802f196987a','cc81e74e0919e874cdc3705fa9fe10ed72d09c580fc3d6e95d2d6bd324644600','2026-12-06 08:40:31',NULL,'2026-11-29 14:10:30'),('fbd12908-9157-4e1a-a2b2-ec50fbe34b96','3f018a81-36ac-4dfa-898b-1802f196987a','8ebd15753a182e0cdb7f466fb7f5a3bf35d7d95264aa72d82600902537ba61ec','2026-12-06 09:13:25',NULL,'2026-11-29 14:43:25');
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `step_up_sessions`
--

DROP TABLE IF EXISTS `step_up_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `step_up_sessions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `identityId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `purpose` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nonce` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `consumedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `step_up_sessions_nonce_unique` (`nonce`),
  KEY `step_up_identity_idx` (`identityId`),
  CONSTRAINT `step_up_sessions_identityId_identities_id_fk` FOREIGN KEY (`identityId`) REFERENCES `identities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `step_up_sessions`
--

LOCK TABLES `step_up_sessions` WRITE;
/*!40000 ALTER TABLE `step_up_sessions` DISABLE KEYS */;
INSERT INTO `step_up_sessions` VALUES ('13f7cf88-e501-4682-96d4-5ba64a553a8d','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','71552d75783f66b42dbfd53c5f3492f9f881b914607c8c06','2026-11-27 10:28:45',NULL,'2026-11-27 15:53:45'),('2359959f-799d-4e45-a25e-2ac2053d9dc8','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','a5d2ec3da32f7ce6247372de98405d74526ad74acf63cfe6','2026-11-27 16:41:45',NULL,'2026-11-27 22:06:45'),('28a29861-62e2-4114-a665-29c872dee51a','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','aa6c7739ebdafb77f94d834a8b6889992fc022154f720d54','2026-11-27 10:27:47',NULL,'2026-11-27 15:52:46'),('2fe1564e-1cf0-42ed-959f-415bcbbe2662','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','81fb84c2560a18f5422b3d515ea12993e6922e12c77e30d8','2026-11-27 10:28:44',NULL,'2026-11-27 15:53:43'),('520337a6-c967-4fb9-bfc0-93c90ef11bfe','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','a698f55cf0d6910239c4d1f26331457a02ba2df337577678','2026-11-27 16:52:22',NULL,'2026-11-27 22:17:22'),('6a35d426-8560-4bd0-ac74-5c85268afbbc','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','96b6166c6f1c5c8de53d2253617b7ea24dd07c75f8ad9151','2026-11-27 16:48:41',NULL,'2026-11-27 22:13:40'),('6ffe7062-99b5-4074-ac6c-91d469037ca8','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','a4a2395ba562f63f009fe82e3b53e52fed566500032d7069','2026-11-27 10:27:49',NULL,'2026-11-27 15:52:48'),('7ab430ac-ebb6-4bb6-8680-9a68159fa4ca','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','196aba6634b28a2e51cbc31442335cf0acd6614790100799','2026-11-27 16:52:42',NULL,'2026-11-27 22:17:42'),('969f7bc8-0ef4-4c5e-95cf-8f89c3f2c8bc','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','03d5826a78f0ca1753d82995a13278107fafa6762c637dc9','2026-11-27 10:21:52',NULL,'2026-11-27 15:46:52'),('b4b60163-3e35-46f1-bc25-ea3c2cf94990','885639c8-3827-4271-862a-e2ce7cab1ede','content-view:1ec845d0-1187-41ba-8329-ccb580bbc51c','7925dcc6d33593a411fab397ca02bff56951ef3c6ebc63a0','2026-11-27 16:37:48',NULL,'2026-11-27 22:02:47');
/*!40000 ALTER TABLE `step_up_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `openId` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` text COLLATE utf8mb4_unicode_ci,
  `email` varchar(320) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loginMethod` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('user','admin') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `lastSignedIn` timestamp NOT NULL DEFAULT (now()),
  `passwordHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_openId_unique` (`openId`)
) ENGINE=InnoDB AUTO_INCREMENT=271 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'sampraan-dev-admin','Dev Admin','admin@sampraan.dev','password','admin','2026-11-27 15:39:44','2026-11-27 22:33:34','2026-11-27 17:03:34','scrypt$32768$8$1$uIYxp25VdpDJsY2-0uxgpQ$Whbaavt_MItOuxM-oILJszsCOMwh04qvjEBxpvYww6_Bx8e3lnVXybCANjB6uvMc0uK4YsZM7EHGrsZCSdr19A'),(2,'sampraan-dev-manager','Dev Manager','manager@sampraan.dev','password','user','2026-11-27 15:39:44','2026-11-27 22:23:53','2026-11-27 16:53:54','scrypt$32768$8$1$cHtEICjnlJf4nPWiTkidmg$qrtbpCGUgwZdVD07q5x2EhzmAjiDcbFzXc_JVPuoqTn0Z9gUYKUbBHo8Sta5AQHK-Bw0C69Ik9swHq0nteju2g'),(3,'sampraan-dev-auditor','Dev Auditor','auditor@sampraan.dev','password','user','2026-11-27 15:39:44','2026-11-29 14:44:17','2026-11-29 09:14:18','scrypt$32768$8$1$ZYvQdhIfHyhQhntRM4rHpw$tED2OipDdTZABpjN90vkISQTsDaxliceUCrVt-vy9u5c5CgRf19jrD9LavAmcwH17Ix1m3L2AiVppU3peMYNHA'),(4,'sampraan-dev-user','Dev User','user@sampraan.dev','password','user','2026-11-27 15:39:44','2026-11-29 14:17:54','2026-11-29 08:47:55','scrypt$32768$8$1$l7iOFMEoWklN67W7dtzk2A$KLeaLvRelB1mgbFYqDA_yo8gN8sqUd8HLLHKbJeZL0hn0nlj4N4IUgQiZpCmLP7dFhmJq380a1bp2XUU0aBTOQ');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'sampraan'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-29 20:14:34
