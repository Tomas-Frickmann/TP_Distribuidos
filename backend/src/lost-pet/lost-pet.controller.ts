import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiExtension, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '@nestjs/authentication';
import { UserEntity } from '../users/entities/user.entity.js';
import { CreateSightingDto } from './dto/create-sighting.dto.js';
import { LostPetService } from './lost-pet.service.js';

@ApiTags('Lost Pet (Variante Grupo 7)')
@Controller()
export class LostPetController {
  constructor(private readonly lostPetService: LostPetService) {}

  @ApiBearerAuth()
  @ApiExtension('x-variant', 'lost-pet')
  @Get('pets/:petId/lost')
  @ApiOperation({
    summary: 'Obtener el reporte y enlace público activo de una mascota perdida',
  })
  getActiveLost(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.lostPetService.getActiveLost(petId, user.id);
  }

  @ApiBearerAuth()
  @ApiExtension('x-variant', 'lost-pet')
  @Post('pets/:petId/lost')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Declarar mascota perdida, intensificar tracking (5s) y generar enlace público',
  })
  declareLost(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.lostPetService.declareLost(petId, user.id);
  }

  @ApiBearerAuth()
  @ApiExtension('x-variant', 'lost-pet')
  @Post('pets/:petId/lost/resend-alert')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reenviar comando de rastreo intensivo (5s) y aviso sonoro al collar',
  })
  resendAlert(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.lostPetService.resendLostAlert(petId, user.id);
  }

  @ApiBearerAuth()
  @ApiExtension('x-variant', 'lost-pet')
  @Delete('pets/:petId/lost')
  @ApiOperation({
    summary: 'Marcar mascota como encontrada, revocar enlace público y normalizar tracking (60s)',
  })
  markFound(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.lostPetService.markFound(petId, user.id);
  }

  @Public()
  @ApiExtension('x-variant', 'lost-pet')
  @Get('public/lost-pet/:token')
  @ApiOperation({
    summary: 'Consultar vista pública de mascota perdida sin necesidad de cuenta',
  })
  getPublicLostPet(@Param('token') token: string) {
    return this.lostPetService.getPublicLostPet(token);
  }

  @Public()
  @ApiExtension('x-variant', 'lost-pet')
  @Post('public/lost-pet/:token/sightings')
  @ApiOperation({
    summary: 'Reportar un avistamiento geolocalizado de una mascota perdida sin cuenta',
  })
  reportPublicSighting(@Param('token') token: string, @Body() dto: CreateSightingDto) {
    return this.lostPetService.reportPublicSighting(token, dto);
  }
}
