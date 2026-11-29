import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'ana@ejemplo.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'secreto123', minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: 'Ana García' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiPropertyOptional({ example: '+5491112345678', description: 'Opcional para compatibilidad entre frontends' })
  @IsOptional()
  @IsString()
  phone?: string;
}

export class LoginDto {
  @ApiProperty({ example: 'ana@ejemplo.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'secreto123' })
  @IsString()
  @MinLength(1)
  password!: string;
}

export class RefreshTokenDto {
  @ApiProperty({ description: 'Token de refresco opaco devuelto en login/register/refresh' })
  @IsString()
  @MinLength(1)
  refreshToken!: string;
}
