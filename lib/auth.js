import { cookies } from 'next/headers';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { query } from './db';
export const hash = value => createHash('sha256').update(value).digest('hex');
export const otpHash = (email,code) => createHmac('sha256',process.env.OTP_SECRET).update(email+':'+code).digest('hex');
export async function user() { const token=(await cookies()).get('reviewnow_session')?.value; if(!token) return null; const rows=await query('SELECT u.id,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>NOW()', [hash(token)]); return rows[0]||null; }
export async function makeSession(id) { const token=randomBytes(32).toString('hex'); await query('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 7 DAY))',[hash(token),id]); (await cookies()).set('reviewnow_session',token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:604800}); }
export async function accessible(u,id) { if(u.role==='admin') return true; return (await query('SELECT 1 FROM customer_access WHERE user_id=? AND customer_id=?',[u.id,id])).length>0; }
