import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { SoftDeletableEntity } from '../../database/auditable.entity.js';
import { numericTransformer } from './numeric.transformer.js';

export type HsnSacCategory = 'HSN' | 'SAC';

@Entity('hsn_sac_tax_rates')
export class HsnSacTaxRate extends SoftDeletableEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 255 })
  description!: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0, transformer: numericTransformer })
  ratePercent!: number;

  @Column({ type: 'varchar', length: 10 })
  category!: HsnSacCategory;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
}
