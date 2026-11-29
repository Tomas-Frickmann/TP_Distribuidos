import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateSightingDto {
  @ApiProperty({ example: -34.603722, minimum: -90, maximum: 90 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @ApiProperty({ example: -58.381592, minimum: -180, maximum: 180 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lon!: number;

  @ApiPropertyOptional({ example: 'La vi corriendo hacia la plaza por calle Mitre', maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @ApiPropertyOptional({ example: 'Carlos', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  reporterName?: string;

  @ApiPropertyOptional({ example: '+54 9 223 555-1234', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  reporterContact?: string;
}
