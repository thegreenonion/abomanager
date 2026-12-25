import 'dotenv/config';
import pg from 'pg';
import {databaseUrl} from './db-config.ts';
pg.types.setTypeParser(1082, value => value);
export const pool = new pg.Pool({connectionString:databaseUrl(),connectionTimeoutMillis:3000});
pool.on('error', error => console.error('PostgreSQL-Verbindung unterbrochen:',error.message));
