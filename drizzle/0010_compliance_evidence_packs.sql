CREATE TABLE `evidence_packs` (
	`id` varchar(36) NOT NULL,
	`packId` varchar(64) NOT NULL,
	`organization` varchar(180) NOT NULL,
	`requestedByIdentityId` varchar(36) NOT NULL,
	`categories` json NOT NULL,
	`itemCount` int NOT NULL,
	`anchoredCount` int NOT NULL,
	`recordedCount` int NOT NULL,
	`unavailableCount` int NOT NULL,
	`integrityHash` varchar(64) NOT NULL,
	`contents` json NOT NULL,
	`advisory` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`lastExportedAt` timestamp,
	`exportCount` int NOT NULL DEFAULT 0,
	CONSTRAINT `evidence_packs_id` PRIMARY KEY(`id`),
	CONSTRAINT `evidence_packs_packId` UNIQUE(`packId`)
);
--> statement-breakpoint
CREATE INDEX `evidence_packs_org_idx` ON `evidence_packs` (`organization`,`createdAt`);
