import type { TenantTestContext } from './tenant-test-context.js';
import { Account } from '../accounts/entities/account.entity.js';
import { Bed } from '../master-data/entities/bed.entity.js';
import { Department } from '../master-data/entities/department.entity.js';
import { Ward } from '../master-data/entities/ward.entity.js';

/**
 * Platform-scope test fixture helpers for rows owned by another domain (Dev Standards §7/§160).
 * A spec that only needs a backing row — not a domain service's validation, numbering or
 * side effects — seeds it through these helpers instead of importing another domain's entity or
 * service, so fixture wiring never widens the production module-boundary graph.
 */
export async function seedStaffAccountRow(
  ctx: TenantTestContext,
  input: { displayName: string; id?: string; isActive?: boolean },
): Promise<Account> {
  return ctx.inTenant(() =>
    ctx.tenantConnection.runInTenantSchema((manager) => {
      const repository = manager.getRepository(Account);
      return repository.save(
        repository.create({
          ...(input.id ? { id: input.id } : {}),
          accountType: 'staff',
          displayName: input.displayName,
          isActive: input.isActive ?? true,
        }),
      );
    }),
  );
}

export async function seedDepartmentRow(
  ctx: TenantTestContext,
  input: { departmentCode: string; departmentName: string },
): Promise<Department> {
  return ctx.inTenant(() =>
    ctx.tenantConnection.runInTenantSchema((manager) => {
      const repository = manager.getRepository(Department);
      return repository.save(
        repository.create({
          departmentCode: input.departmentCode,
          departmentName: input.departmentName,
        }),
      );
    }),
  );
}

export async function seedWardRow(
  ctx: TenantTestContext,
  input: { wardCode: string; wardName: string },
): Promise<Ward> {
  return ctx.inTenant(() =>
    ctx.tenantConnection.runInTenantSchema((manager) => {
      const repository = manager.getRepository(Ward);
      return repository.save(
        repository.create({
          wardCode: input.wardCode,
          wardName: input.wardName,
        }),
      );
    }),
  );
}

export async function seedBedRow(
  ctx: TenantTestContext,
  input: { wardId: string; bedNumber: string },
): Promise<Bed> {
  return ctx.inTenant(() =>
    ctx.tenantConnection.runInTenantSchema((manager) => {
      const repository = manager.getRepository(Bed);
      return repository.save(
        repository.create({
          wardId: input.wardId,
          bedNumber: input.bedNumber,
          status: 'Available',
          isActive: true,
        }),
      );
    }),
  );
}
