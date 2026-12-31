import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SetTenantPackageDto {
  @ApiProperty({ type: String })
  @IsString()
  packageCode!: string;
}
