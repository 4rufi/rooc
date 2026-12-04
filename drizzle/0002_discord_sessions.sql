CREATE TABLE `discord_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`guild_id` text NOT NULL,
	`access_token` text NOT NULL,
	`expires_at` integer NOT NULL,
	`checked_at` integer NOT NULL
);
