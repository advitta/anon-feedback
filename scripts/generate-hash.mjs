#!/usr/bin/env node
/**
 * Generate a bcrypt hash for ADMIN_PASSWORD_HASH.
 * Usage: node scripts/generate-hash.mjs "your-password"
 *    or: ADMIN_PASSWORD=90906060 node scripts/generate-hash.mjs
 */
import bcrypt from "bcryptjs";

const password = process.argv[2] || process.env.ADMIN_PASSWORD || "90906060";

if (!password) {
  console.error("Usage: node scripts/generate-hash.mjs \"your-password\"");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
const escaped = hash.replace(/\$/g, "\\$");
console.log("\n# For a .env FILE (escape $ as \\$):");
console.log("ADMIN_PASSWORD_HASH='" + escaped + "'");
console.log("\n# For a hosting dashboard (Vercel/Render/Railway UI — plain, no backslashes):");
console.log("ADMIN_PASSWORD_HASH=" + hash);
console.log("\nNever commit the plain password.\n");
