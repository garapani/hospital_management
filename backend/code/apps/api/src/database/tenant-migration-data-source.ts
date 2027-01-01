import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { TENANT_MIGRATIONS } from './migrations/index.js';

/**
 * A DataSource scoped to one tenant's schema via a Postgres startup option (`-c search_path=...`),
 * not TypeORM's `schema` DataSourceOption — that option only affects how TypeORM generates
 * entity-qualified SQL for repositories/QueryBuilder, it does NOT set the actual session
 * search_path, so raw `queryRunner.query()` calls inside migration `.up()` methods (unqualified
 * `CREATE TABLE accounts`) would still resolve against `public`. `-c search_path=...` is a
 * Postgres connection-startup parameter (via node-postgres's `options` field) that applies at the
 * protocol level to every connection this DataSource opens, including the internal one
 * `runMigrations()` creates for itself — so TypeORM's migration-tracking table ends up inside that
 * schema too, and re-running this against an already-migrated tenant only applies migrations that
 * specific schema hasn't seen yet. Safe to interpolate unquoted: `schemaName` is always
 * `tenant_<id>` where `<id>` was already validated against `/^[a-z0-9_]+$/` by the caller.
 *
 * `public` is deliberately NOT in this search_path. If a tenant schema is dropped concurrently
 * after the caller's existence check, an unqualified `CREATE TABLE` must fail loudly instead of
 * falling through into `public` and recreating the entire tenant baseline there (the race that
 * made the public-schema purity guard flaky under the parallel suite). The only tenant migration
 * that used a public-schema extension function (0105/0106 `uuid_generate_v4()` from pgcrypto) now
 * uses the built-in `gen_random_uuid()`.
 *
 * @param migrations Defaults to the full `TENANT_MIGRATIONS` list. The migrate-tenants-backfill
 * gate spec overrides this with a truncated prefix to provision a schema stuck at an older
 * migration point, then runs the real `runTenantMigrations()` against it.
 */
export function createTenantMigrationDataSource(
  schemaName: string,
  migrations: typeof TENANT_MIGRATIONS = TENANT_MIGRATIONS,
): DataSource {
  return new DataSource({
    type: 'postgres',
    host: process.env['DB_HOST'] ?? 'localhost',
    port: Number(process.env['DB_PORT'] ?? 5433),
    username: process.env['DB_USERNAME'] ?? 'hospital_db_user',
    password: process.env['DB_PASSWORD'] ?? 'hospital_db_password',
    database: process.env['DB_DATABASE'] ?? 'hospital_db',
    migrations,
    synchronize: false,
    extra: {
      connectionTimeoutMillis: 5000,
      options: `-c search_path=${schemaName}`,
    },
  });
}
