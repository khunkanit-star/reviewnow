import mysql from 'mysql2/promise';
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const parsed = new URL(url);
const pool = globalThis.reviewPool || mysql.createPool({host:parsed.hostname,port:Number(parsed.port||3306),user:decodeURIComponent(parsed.username),password:decodeURIComponent(parsed.password),database:parsed.pathname.slice(1),ssl:process.env.DB_SSL === 'true' ? {rejectUnauthorized:true}:undefined,connectionLimit:5});
if (process.env.NODE_ENV !== 'production') globalThis.reviewPool = pool;
export async function query(sql, values=[]) { const [rows] = await pool.execute(sql, values); return rows; }
export async function transaction(fn) { const connection=await pool.getConnection();try{await connection.beginTransaction();const result=await fn(async(sql,values=[])=>{const [rows]=await connection.execute(sql,values);return rows});await connection.commit();return result;}catch(e){await connection.rollback();throw e;}finally{connection.release();} }
