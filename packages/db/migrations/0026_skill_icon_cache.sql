-- Issue 96. Skill logos come from four Iconify sets. The server keeps one row
-- per set (its license and the icon names it lists), then one row per icon the
-- owner API fetched and cleaned. Publish inlines the cleaned SVG from this
-- cache, so visitors never contact Iconify.
--
-- `skill_icon_set` and `skill_icon_name` are the index that tells the matcher
-- which names exist. The index is refreshed from Iconify at most once every 30
-- days and replaced in one batch. `skill_icon` rows are never deleted: a
-- published page keeps the logo it was built with. A null `svg` marks an icon
-- the cleaner rejected, so the matcher moves on to the next candidate.
CREATE TABLE `skill_icon_set` (
	`prefix` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`license_title` text NOT NULL,
	`license_spdx` text,
	`license_url` text,
	`author` text NOT NULL,
	`author_url` text,
	`icon_count` integer NOT NULL,
	`fetched_at` integer NOT NULL,
	CONSTRAINT `skill_icon_set_prefix` CHECK(`prefix` in ('logos','devicon','skill-icons','simple-icons')),
	CONSTRAINT `skill_icon_set_count` CHECK(`icon_count` >= 0)
) STRICT;
--> statement-breakpoint
CREATE TABLE `skill_icon_name` (
	`prefix` text NOT NULL REFERENCES `skill_icon_set`(`prefix`) ON DELETE CASCADE,
	`name` text NOT NULL,
	PRIMARY KEY(`prefix`, `name`),
	CONSTRAINT `skill_icon_name_shape` CHECK(length(`name`) between 1 and 100)
) STRICT, WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE `skill_icon` (
	`icon_id` text PRIMARY KEY NOT NULL,
	`prefix` text NOT NULL,
	`svg` text,
	`license_title` text NOT NULL,
	`license_spdx` text,
	`license_url` text,
	`author` text NOT NULL,
	`fetched_at` integer NOT NULL,
	CONSTRAINT `skill_icon_prefix` CHECK(`prefix` in ('logos','devicon','skill-icons','simple-icons')),
	CONSTRAINT `skill_icon_id` CHECK(`icon_id` glob `prefix` || ':*' AND length(`icon_id`) <= 128),
	CONSTRAINT `skill_icon_svg` CHECK(`svg` IS NULL OR length(cast(`svg` AS blob)) <= 24576)
) STRICT, WITHOUT ROWID;
