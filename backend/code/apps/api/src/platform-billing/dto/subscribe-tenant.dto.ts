import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SubscribeTenantDto {
  @ApiProperty({ enum: ['monthly', 'annual'] })
  @IsIn(['monthly', 'annual'])
  billingCycle!: 'monthly' | 'annual';
}
