import { IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/** wardId omitted or null clears the assignment (tenant-wide access); a uuid assigns it. */
export class SetWardDto {
  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsUUID()
  wardId?: string | null;
}
