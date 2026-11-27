CREATE TABLE `research_briefs` (
	`id` varchar(36) NOT NULL,
	`requestId` varchar(36) NOT NULL,
	`assetId` varchar(36) NOT NULL,
	`assetVersionId` varchar(36),
	`revision` int NOT NULL,
	`content` text NOT NULL,
	`sourceReferences` json NOT NULL,
	`generator` varchar(60) NOT NULL,
	`briefHash` varchar(64) NOT NULL,
	`status` enum('DRAFT','APPROVED','REJECTED','SUPERSEDED') NOT NULL DEFAULT 'DRAFT',
	`createdByIdentityId` varchar(36) NOT NULL,
	`reviewerIdentityId` varchar(36),
	`reviewedAt` timestamp,
	`reviewNote` varchar(300),
	`onChainTxHash` varchar(255),
	`onChainBlockNumber` bigint,
	`supersededById` varchar(36),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `research_briefs_id` PRIMARY KEY(`id`),
	CONSTRAINT `research_briefs_request_revision_idx` UNIQUE(`requestId`,`revision`)
);
--> statement-breakpoint
CREATE TABLE `research_requests` (
	`id` varchar(36) NOT NULL,
	`assetId` varchar(36) NOT NULL,
	`assetVersionId` varchar(36),
	`requestedByIdentityId` varchar(36) NOT NULL,
	`organization` varchar(180) NOT NULL,
	`question` varchar(500) NOT NULL,
	`sharedContext` json NOT NULL,
	`sharedFields` json NOT NULL,
	`status` enum('PENDING','PROCESSING','DRAFT_READY','APPROVED','REJECTED','FAILED','CANCELLED') NOT NULL DEFAULT 'PENDING',
	`stage` varchar(60) NOT NULL DEFAULT 'VALIDATING_PERMISSIONS',
	`stageTimeline` json,
	`correlationId` varchar(64) NOT NULL,
	`provider` varchar(40) NOT NULL DEFAULT 'TINYFISH',
	`searchResultCount` int NOT NULL DEFAULT 0,
	`fetchedSourceCount` int NOT NULL DEFAULT 0,
	`failureReason` varchar(500),
	`startedAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `research_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `research_sources` (
	`id` varchar(36) NOT NULL,
	`requestId` varchar(36) NOT NULL,
	`position` int NOT NULL,
	`title` varchar(300),
	`canonicalUrl` varchar(2048) NOT NULL,
	`domain` varchar(255) NOT NULL,
	`excerpt` text,
	`normalizedSummary` text,
	`contentHash` varchar(64) NOT NULL,
	`publishedDate` varchar(64),
	`retrievedAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `research_sources_id` PRIMARY KEY(`id`),
	CONSTRAINT `research_sources_request_position_idx` UNIQUE(`requestId`,`position`)
);
--> statement-breakpoint
ALTER TABLE `research_briefs` ADD CONSTRAINT `research_briefs_requestId_research_requests_id_fk` FOREIGN KEY (`requestId`) REFERENCES `research_requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_briefs` ADD CONSTRAINT `research_briefs_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_briefs` ADD CONSTRAINT `research_briefs_assetVersionId_asset_content_versions_id_fk` FOREIGN KEY (`assetVersionId`) REFERENCES `asset_content_versions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_briefs` ADD CONSTRAINT `research_briefs_createdByIdentityId_identities_id_fk` FOREIGN KEY (`createdByIdentityId`) REFERENCES `identities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_briefs` ADD CONSTRAINT `research_briefs_reviewerIdentityId_identities_id_fk` FOREIGN KEY (`reviewerIdentityId`) REFERENCES `identities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_requests` ADD CONSTRAINT `research_requests_assetId_assets_id_fk` FOREIGN KEY (`assetId`) REFERENCES `assets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_requests` ADD CONSTRAINT `research_requests_assetVersionId_asset_content_versions_id_fk` FOREIGN KEY (`assetVersionId`) REFERENCES `asset_content_versions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_requests` ADD CONSTRAINT `research_requests_requestedByIdentityId_identities_id_fk` FOREIGN KEY (`requestedByIdentityId`) REFERENCES `identities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `research_sources` ADD CONSTRAINT `research_sources_requestId_research_requests_id_fk` FOREIGN KEY (`requestId`) REFERENCES `research_requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `research_briefs_request_idx` ON `research_briefs` (`requestId`);--> statement-breakpoint
CREATE INDEX `research_briefs_asset_idx` ON `research_briefs` (`assetId`);--> statement-breakpoint
CREATE INDEX `research_requests_asset_idx` ON `research_requests` (`assetId`);--> statement-breakpoint
CREATE INDEX `research_requests_status_idx` ON `research_requests` (`status`);--> statement-breakpoint
CREATE INDEX `research_requests_organization_idx` ON `research_requests` (`organization`);--> statement-breakpoint
CREATE INDEX `research_sources_request_idx` ON `research_sources` (`requestId`);