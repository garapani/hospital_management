import { ApiProperty } from '@nestjs/swagger';

export class DirectoryDirectoryResolveResultResponseDto {
  @ApiProperty({ type: Object })
  patients!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  doctors!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  wards!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  beds!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  items!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  orderItems!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  tests!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  imagingItems!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  invoices!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  employees!: Record<string, unknown>;

  @ApiProperty({ type: Object })
  departments!: Record<string, unknown>;
}
