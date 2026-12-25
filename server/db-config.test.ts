import {test} from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {databaseUrl} from './db-config.ts';

test('PostgreSQL-Einzelwerte erhalten Sonderzeichen im Passwort unveraendert', () => {
 const password = 'pa@ss:/?#%$ with spaces';
 const client = new pg.Client({connectionString: databaseUrl({
  POSTGRES_PASSWORD: password, POSTGRES_USER: 'my-user',
  POSTGRES_DB: 'my-db', POSTGRES_PORT: '55432', POSTGRES_HOST: 'localhost',
 })});
 assert.equal(client.password, password);
 assert.equal(client.user, 'my-user');
 assert.equal(client.database, 'my-db');
 assert.equal(client.port, 55432);
 assert.equal(client.host, 'localhost');
});

test('Bestehende DATABASE_URL bleibt vorrangig und unveraendert', () => {
 const url = 'postgresql://existing:secret@localhost:5433/existing';
 assert.equal(databaseUrl({DATABASE_URL: url, POSTGRES_PASSWORD: 'different'}), url);
});

test('Fehlendes Passwort und ungueltiger Datenbankport liefern klare Fehler', () => {
 assert.throws(() => databaseUrl({}), /PostgreSQL-Passwort fehlt/);
 for (const port of ['abc', '0', '65536', '5432.5']) {
  assert.throws(() => databaseUrl({POSTGRES_PASSWORD: 'secret', POSTGRES_PORT: port}), /POSTGRES_PORT/);
 }
});
