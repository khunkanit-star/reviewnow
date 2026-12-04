import { scryptSync, timingSafeEqual } from 'node:crypto';

export function verifyAdminPassword(password, encoded) {
  if (typeof password !== 'string' || password.length > 256 || typeof encoded !== 'string') return false;
  const [algorithm, salt, digest, extra] = encoded.split(':');
  if (algorithm !== 'scrypt' || !/^[0-9a-f]{32}$/i.test(salt || '') || !/^[0-9a-f]{128}$/i.test(digest || '') || extra !== undefined) return false;
  const expected = Buffer.from(digest, 'hex');
  return timingSafeEqual(expected, scryptSync(password, Buffer.from(salt, 'hex'), expected.length));
}
