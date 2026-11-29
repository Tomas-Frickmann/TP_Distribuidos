import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { UserEntity } from '../users/entities/user.entity.js';
import { DevicesService } from './devices.service.js';
import { CreateEmbedTokenDto, CreatePairingCodeDto } from './dto/devices.dto.js';

@ApiTags('Devices & Ovenbird')
@ApiBearerAuth()
@Controller()
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post('pairing-codes')
  @ApiOperation({ summary: 'Generar código de emparejamiento de 10 minutos en Ovenbird' })
  createPairingCode(@CurrentUser() user: UserEntity, @Body() dto: CreatePairingCodeDto) {
    return this.devicesService.createPairingCode(user.id, dto);
  }

  @Get('devices')
  @ApiOperation({
    summary: 'Listar dispositivos Ovenbird vinculados al usuario o dentro de la ventana de emparejamiento',
  })
  listDevices(@CurrentUser() user: UserEntity, @Query() query: PaginationQueryDto) {
    return this.devicesService.listDevices(user.id, query.page, query.limit);
  }

  @Post('embed-token')
  @ApiOperation({ summary: 'Solicitar token efímero para mostrar el mapa embebido de Ovenbird' })
  createEmbedToken(@CurrentUser() user: UserEntity, @Body() dto: CreateEmbedTokenDto) {
    return this.devicesService.createEmbedToken(user.id, dto);
  }
}
