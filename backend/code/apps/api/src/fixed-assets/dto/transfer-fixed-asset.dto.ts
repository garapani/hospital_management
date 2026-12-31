import { IsOptional, IsString, IsUUID } from 'class-validator';

export class TransferFixedAssetDto {
  @IsUUID()
  departmentId!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
