import { ApiProperty } from '@nestjs/swagger';

export class HsnSacOverrideVersionResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  overrideId!: string;

  @ApiProperty({ type: Number })
  ratePercent!: number;

  @ApiProperty({ type: String, example: '2027-04-01' })
  effectiveFrom!: string;

  @ApiProperty({ type: Boolean, description: 'True while effectiveFrom is on/after today (India date); passed versions are immutable history.' })
  editable!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  createdBy!: string | null;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  updatedBy!: string | null;
}
