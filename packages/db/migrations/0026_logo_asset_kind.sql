-- Issue 96. Work experience entries get a logo upload and a fetched favicon,
-- both stored as assets of the new `logo` kind. SQLite cannot alter a CHECK,
-- so the asset table is rebuilt with the wider list. No table references
-- asset(id) by foreign key, and D1 runs migrations in a transaction, where
-- only deferred foreign key checks apply. Rows keep their ids, so the draft
-- and publication references to them stay valid.
PRAGMA defer_foreign_keys = on;--> statement-breakpoint
CREATE TABLE `__new_asset` (
	`id` text PRIMARY KEY NOT NULL,
	`portfolio_id` text NOT NULL,
	`kind` text NOT NULL,
	`content_type` text NOT NULL,
	`bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`portfolio_id`) REFERENCES `portfolio`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "asset_kind" CHECK("__new_asset"."kind" in ('avatar','banner','face','project','case_study','resume','og','logo')),
	CONSTRAINT "asset_status" CHECK("__new_asset"."status" in ('pending','ready','failed')),
	CONSTRAINT "asset_dimensions" CHECK("__new_asset"."bytes" >= 0 and ("__new_asset"."width" is null or "__new_asset"."width" > 0) and ("__new_asset"."height" is null or "__new_asset"."height" > 0))
);
--> statement-breakpoint
INSERT INTO `__new_asset`("id", "portfolio_id", "kind", "content_type", "bytes", "width", "height", "status", "created_at", "updated_at") SELECT "id", "portfolio_id", "kind", "content_type", "bytes", "width", "height", "status", "created_at", "updated_at" FROM `asset`;--> statement-breakpoint
DROP TABLE `asset`;--> statement-breakpoint
ALTER TABLE `__new_asset` RENAME TO `asset`;--> statement-breakpoint
PRAGMA defer_foreign_keys = off;--> statement-breakpoint
CREATE INDEX `asset_portfolio_idx` ON `asset` (`portfolio_id`);--> statement-breakpoint
CREATE INDEX `asset_collection_idx` ON `asset` (`status`,`updated_at`);
