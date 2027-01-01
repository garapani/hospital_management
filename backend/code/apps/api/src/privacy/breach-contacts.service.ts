import { BadRequestException, Injectable } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import {
  BREACH_CONTACT_ROLES,
  BreachContact,
  type BreachContactRole,
} from './entities/breach-contact.entity.js';

const NAME_MAX_LENGTH = 150;
const EMAIL_MAX_LENGTH = 254;
const PHONE_MAX_LENGTH = 40;
const PHONE_PATTERN = /^[0-9+()\-.\s]{5,40}$/;
const MIN_PHONE_DIGITS = 5;

export interface UpsertBreachContactInput {
  name: string;
  email?: string | null;
  phone?: string | null;
}

export interface BreachContactView {
  id: string | null;
  role: BreachContactRole;
  configured: boolean;
  name: string | null;
  email: string | null;
  phone: string | null;
  updatedBy: string | null;
  updatedAt: Date | null;
}

/**
 * Validated storage for the named DPDP breach contacts (Incident Commander, DPO, Legal) from
 * Runbook.md §8. One row per role; unconfigured roles are returned as null slots. Updates go
 * through the repository so the generic `AuditSubscriber` records the change; there is no delete
 * API, so the audit trail retains the full succession of named contacts.
 */
@Injectable()
export class BreachContactsService {
  constructor(private readonly tenantConnection: TenantConnectionService) {}

  async listContacts(): Promise<BreachContactView[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const rows = await manager.getRepository(BreachContact).find();
      const byRole = new Map(rows.map((row) => [row.role, row]));
      return BREACH_CONTACT_ROLES.map((role) => {
        const row = byRole.get(role);
        return row ? this.toView(row) : this.unconfiguredView(role);
      });
    });
  }

  async upsertContact(
    roleInput: string,
    input: UpsertBreachContactInput,
  ): Promise<BreachContactView> {
    const role = this.requireRole(roleInput);
    const name = this.requireName(input.name);
    const email = this.normalizeEmail(input.email);
    const phone = this.normalizePhone(input.phone);
    if (email === null && phone === null) {
      throw new BadRequestException(
        'At least one of email or phone is required',
      );
    }

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repository = manager.getRepository(BreachContact);
      let contact = await repository.findOne({ where: { role } });
      if (!contact) {
        contact = repository.create({ role, name, email, phone });
      } else {
        contact.name = name;
        contact.email = email;
        contact.phone = phone;
      }
      return this.toView(await repository.save(contact));
    });
  }

  private toView(row: BreachContact): BreachContactView {
    return {
      id: row.id,
      role: row.role,
      configured: true,
      name: row.name,
      email: row.email,
      phone: row.phone,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt,
    };
  }

  private unconfiguredView(role: BreachContactRole): BreachContactView {
    return {
      id: null,
      role,
      configured: false,
      name: null,
      email: null,
      phone: null,
      updatedBy: null,
      updatedAt: null,
    };
  }

  private requireRole(value: unknown): BreachContactRole {
    if (
      typeof value !== 'string' ||
      !(BREACH_CONTACT_ROLES as readonly string[]).includes(value)
    ) {
      throw new BadRequestException(
        `role must be one of: ${BREACH_CONTACT_ROLES.join(', ')}`,
      );
    }
    return value as BreachContactRole;
  }

  private requireName(value: unknown): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('name is required');
    }
    const trimmed = value.trim();
    if (trimmed.length > NAME_MAX_LENGTH) {
      throw new BadRequestException(
        `name must be at most ${NAME_MAX_LENGTH} characters`,
      );
    }
    return trimmed;
  }

  private normalizeEmail(value: unknown): string | null {
    const email = this.optionalTrimmed(value, 'email', EMAIL_MAX_LENGTH);
    if (email !== null && !isEmail(email)) {
      throw new BadRequestException('email must be a valid email address');
    }
    return email;
  }

  private normalizePhone(value: unknown): string | null {
    const phone = this.optionalTrimmed(value, 'phone', PHONE_MAX_LENGTH);
    if (phone === null) return null;
    const digitCount = (phone.match(/\d/g) ?? []).length;
    if (!PHONE_PATTERN.test(phone) || digitCount < MIN_PHONE_DIGITS) {
      throw new BadRequestException(
        `phone must be 5-${PHONE_MAX_LENGTH} characters of digits, spaces, +, -, (, ), . with at least ${MIN_PHONE_DIGITS} digits`,
      );
    }
    return phone;
  }

  private optionalTrimmed(
    value: unknown,
    field: string,
    maxLength: number,
  ): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
      throw new BadRequestException(`${field} must be a string`);
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length > maxLength) {
      throw new BadRequestException(
        `${field} must be at most ${maxLength} characters`,
      );
    }
    return trimmed;
  }
}
