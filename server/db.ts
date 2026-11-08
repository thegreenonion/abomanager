import 'dotenv/config';
import pg from 'pg';
pg.types.setTypeParser(1082, value => value);
export const pool = new pg.Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:3000});
pool.on('error', error => console.error('PostgreSQL-Verbindung unterbrochen:',error.message));
