import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scryptAsync = promisify(scrypt);
const KEYLEN = 64;

/**
 * Hashes a password with a random 16-byte salt using scrypt.
 * Returns "hash.salt" (hex-encoded).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, KEYLEN)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

/**
 * Verifies a password against a stored "hash.salt" string.
 * Uses timing-safe comparison to prevent timing attacks.
 */
export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const [hash, salt] = stored.split(".");
  if (!hash || !salt) return false;
  const storedBuf = Buffer.from(hash, "hex");
  const suppliedBuf = (await scryptAsync(password, salt, KEYLEN)) as Buffer;
  return timingSafeEqual(storedBuf, suppliedBuf);
}
