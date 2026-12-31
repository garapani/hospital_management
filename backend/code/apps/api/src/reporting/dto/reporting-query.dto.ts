import { IsDateString, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';

/** Shared date-range filters — previously raw @Query strings passed straight into SQL
 *  (code-review-findings-2026-08-25 reporting P3). */
export class DateRangeQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class ListEventsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  eventType?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  to?: string;
}
