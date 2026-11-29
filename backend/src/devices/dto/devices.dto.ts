import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreatePairingCodeDto {
  @ApiPropertyOptional({ example: 'Collar de Firulais' })
  @IsOptional()
  @IsString()
  label?: string;
}

export class CreateEmbedTokenDto {
  @ApiPropertyOptional({ description: 'Lista de IDs de dispositivos Ovenbird (1..50). Si se omite, usa todos los vinculados al usuario.' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deviceIds?: string[];

  @ApiPropertyOptional({ description: 'ID de la mascota (opcional, alternativo a deviceIds)' })
  @IsOptional()
  @IsString()
  petId?: string;

  @ApiPropertyOptional({ description: 'ID de un dispositivo Ovenbird (opcional, alternativo a deviceIds)' })
  @IsOptional()
  @IsString()
  deviceId?: string;

  @ApiPropertyOptional({ default: 900, minimum: 60, maximum: 3600 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(3600)
  ttlS?: number;
}
