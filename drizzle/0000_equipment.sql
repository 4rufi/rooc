CREATE TABLE `equipment` (
 `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
 `character` text NOT NULL,
 `job` text DEFAULT '' NOT NULL,
 `slot` text NOT NULL,
 `name` text NOT NULL,
 `refine` integer DEFAULT 0 NOT NULL,
 `cards` text DEFAULT '' NOT NULL,
 `notes` text DEFAULT '' NOT NULL,
 `updated_at` text NOT NULL
);
