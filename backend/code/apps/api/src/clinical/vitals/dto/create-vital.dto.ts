import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateVitalDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  // decimal(5,2) columns (vital.entity.ts) cap out at 999.99 — these bounds are chosen well
  // inside that ceiling, at clinically plausible extremes, so a mistyped value fails validation
  // instead of either truncating or later blowing up calculateBmi's own column (see
  // VitalsService.calculateBmi).
  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  height?: number; // cm

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  weight?: number; // kg

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(20)
  @Max(45)
  temperature?: number; // Celsius

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(300)
  pulse?: number; // bpm

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(300)
  bpSystolic?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  bpDiastolic?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  respiratoryRate?: number; // breaths per minute

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  spO2?: number; // percentage

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  painScale?: number; // 0-10 scale

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  triageNotes?: string;

  @ApiProperty({ type: Date, required: false })
  @IsOptional()
  @IsDateString()
  recordedAt?: Date;
}
