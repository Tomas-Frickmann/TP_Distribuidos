import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, IsUrl, MinLength } from 'class-validator';

export class CreatePetDto {
  @ApiProperty({ example: 'Firulais' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ example: 'dog', description: 'Ej: dog, cat, perro, gato' })
  @IsString()
  @MinLength(1)
  species!: string;

  @ApiPropertyOptional({ example: 'Mestizo' })
  @IsOptional()
  @IsString()
  breed?: string;

  @ApiPropertyOptional({ example: '2022-05-10' })
  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @ApiPropertyOptional({ example: 'https://ejemplo.com/firulais.jpg' })
  @IsOptional()
  @IsUrl()
  photoUrl?: string;
}

export class UpdatePetDto {
  @ApiPropertyOptional({ example: 'Firulais' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiPropertyOptional({ example: 'dog' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  species?: string;

  @ApiPropertyOptional({ example: 'Labrador' })
  @IsOptional()
  @IsString()
  breed?: string | null;

  @ApiPropertyOptional({ example: '2022-05-10' })
  @IsOptional()
  @IsDateString()
  birthDate?: string | null;

  @ApiPropertyOptional({ example: 'https://ejemplo.com/firulais.jpg' })
  @IsOptional()
  @IsUrl()
  photoUrl?: string | null;
}

export class AssignDeviceDto {
  @ApiProperty({ example: 'dev_01abc...', description: 'ID del dispositivo en Ovenbird Cloud' })
  @IsString()
  @MinLength(1)
  deviceId!: string;
}
