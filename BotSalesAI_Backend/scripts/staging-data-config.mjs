import { readDatabaseUrl } from '../apps/api/dist/config.js';
import { readRedisConnection } from '../apps/worker/src/redis-config.mjs';
import { matchesProbeScope } from './probe-target.mjs';

const overrides = new Set(['host', 'port', 'user', 'password', 'database', 'dbname']);

function expectedTls(url, flags, caKey) {
    const entries = Object.entries(flags);
    return url.searchParams.size === entries.length + 1 && Boolean(url.searchParams.get(caKey)) &&
        entries.every(([key, value]) => url.searchParams.get(key) === value);
}

export function postgresTargets(env, scope = false) {
    const runtime = new URL(readDatabaseUrl(env));
    const migrator = new URL(readDatabaseUrl({ DATABASE_URL: env.MIGRATION_DATABASE_URL }));
    const pilot = scope === 'supabase-pilot';
    const fixture = scope === true;
    const reference = env.BOTSALES_SUPABASE_PROJECT_REF ?? '';
    const suffix = pilot ? '.' + reference : '';
    if ([runtime, migrator].some(url => [...url.searchParams].some(([key, value]) =>
        overrides.has(key) || (key === 'schema' && value !== 'public'))) ||
        runtime.username !== 'botsales_runtime' + suffix || migrator.username !== 'botsales_migrator' + suffix ||
        runtime.hostname !== migrator.hostname || (runtime.port || '5432') !== (migrator.port || '5432') ||
        runtime.pathname !== migrator.pathname || !matchesProbeScope(runtime.hostname, fixture) ||
        (!fixture && runtime.pathname === '/botsales_be_dev')) {
        throw new Error('Expected separate PostgreSQL roles for the same direct database');
    }
    if (pilot) {
        if (!/^[a-z0-9]{20}$/.test(reference) || !runtime.hostname.endsWith('.pooler.supabase.com') ||
            runtime.port !== '5432' || migrator.port !== '5432' || runtime.pathname !== '/postgres' ||
            !expectedTls(runtime, { sslmode: 'verify-full' }, 'sslrootcert') ||
            !expectedTls(migrator, { sslmode: 'require', sslaccept: 'strict' }, 'sslcert')) {
            throw new Error('Expected the Supabase pilot session pooler and verified TLS for both roles');
        }
        // Prisma CLI calls its CA parameter sslcert. The Node PostgreSQL client uses sslrootcert.
        migrator.searchParams.set('sslrootcert', migrator.searchParams.get('sslcert'));
        migrator.searchParams.set('sslmode', 'verify-full');
        migrator.searchParams.delete('sslcert');
        migrator.searchParams.delete('sslaccept');
    }
    return { runtime: runtime.href, migrator: migrator.href };
}

export function redisTarget(env, scope = false) {
    const target = readRedisConnection(env);
    const loopback = scope === true || scope === 'supabase-pilot';
    if (!matchesProbeScope(target.host, loopback)) throw new Error('Redis endpoint does not match the probe scope');
    return target;
}
