export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
 if (env.DATABASE_URL) return env.DATABASE_URL;
 const port = Number(env.POSTGRES_PORT || '5432');
 if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('POSTGRES_PORT muss eine ganze Zahl zwischen 1 und 65535 sein.');
 }
 if (!env.POSTGRES_PASSWORD) {
  throw new Error('PostgreSQL-Passwort fehlt. Setze POSTGRES_PASSWORD in .env oder verwende DATABASE_URL.');
 }
 const url = new URL('postgresql://127.0.0.1');
 url.hostname = env.POSTGRES_HOST || '127.0.0.1';
 url.port = String(port);
 url.username = encodeURIComponent(env.POSTGRES_USER || 'abomanager');
 url.password = encodeURIComponent(env.POSTGRES_PASSWORD);
 url.pathname = '/' + encodeURIComponent(env.POSTGRES_DB || 'abomanager');
 return url.toString();
}
