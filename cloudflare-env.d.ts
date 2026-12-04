declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    DISCORD_CLIENT_ID?: string;
    DISCORD_CLIENT_SECRET?: string;
    DISCORD_GUILD_ID?: string;
    GUILD_ADMIN_KEY?: string;
    BUCKET?: R2Bucket;
  }
}
