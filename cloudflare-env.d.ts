declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    GUILD_ADMIN_KEY?: string;
    BUCKET?: R2Bucket;
  }
}
