import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class DeclareLostDto {
  @ApiPropertyOptional({
    description: 'Indica si se muestra el teléfono del dueño en el enlace público',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  shareContactPhone?: boolean;
}
