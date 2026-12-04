import { copyFile, mkdir, readdir } from 'node:fs/promises';

// Wrangler resolves its default migrations directory relative to its generated config.
const destination = new URL('../dist/server/migrations/', import.meta.url);
const source = new URL('../drizzle/', import.meta.url);
await mkdir(destination, {recursive: true});
for (const file of await readdir(source)) {
  if (file.endsWith('.sql')) await copyFile(new URL(file, source), new URL(file, destination));
}
