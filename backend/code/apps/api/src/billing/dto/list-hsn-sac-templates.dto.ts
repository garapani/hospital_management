import { IsOptional, IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ListHsnSacTemplatesQueryDto {
  @ApiProperty({
    type: String,
    required: false,
    example: '2027-04-01',
    description:
      "Date used to show each template entry's effective rate (YYYY-MM-DD). Defaults to today's India business date.",
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'effectiveOn must be a date in YYYY-MM-DD format',
  })
  effectiveOn?: string;
}
