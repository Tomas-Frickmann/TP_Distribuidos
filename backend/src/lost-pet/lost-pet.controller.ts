import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UseGuards} from '@nestjs/common';
import { ApiBearerAuth, ApiExtension, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '@nestjs/authentication';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard.js';
import { UserEntity } from '../users/entities/user.entity.js';
import { CreateSightingDto } from './dto/create-sighting.dto.js';
import { DeclareLostDto } from './dto/declare-lost.dto.js';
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
    description:
      'Genera un publicToken aleatorio sin vencimiento automático que permanece activo hasta ejecutar DELETE /pets/:petId/lost (markFound). Permite elegir si se expone el teléfono del dueño (shareContactPhone, por defecto true).',
  })
  declareLost(
    @CurrentUser() user: UserEntity,
    @Param('petId') petId: string,
    @Body() dto?: DeclareLostDto,
  ) {
    return this.lostPetService.declareLost(petId, user.id, dto);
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
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 30, windowMs: 60_000, keyPrefix: 'public-lost-pet-view' })
  @ApiExtension('x-variant', 'lost-pet')
  @Get('public/lost-pet/:token')
  @ApiOperation({
    summary: 'Consultar vista pública de mascota perdida sin necesidad de cuenta',
    description:
      'El enlace público (publicToken) permanece activo hasta que el dueño marca la mascota como encontrada (markFound). El embedToken de Ovenbird devuelto para el mapa en vivo expira automáticamente a los 300 segundos.',
  })
  @ApiResponse({ status: 429, description: 'Demasiadas consultas desde esta IP' })
  getPublicLostPet(@Param('token') token: string) {
    return this.lostPetService.getPublicLostPet(token);
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 5, windowMs: 10 * 60_000, keyPrefix: 'public-sightings' })
  @ApiExtension('x-variant', 'lost-pet')
  @Post('public/lost-pet/:token/sightings')
  @ApiOperation({
    summary: 'Reportar un avistamiento geolocalizado de una mascota perdida sin cuenta',
  })
  @ApiResponse({ status: 409, description: 'Avistamiento duplicado reciente en la misma ubicación' })
  @ApiResponse({
    status: 429,
    description: 'Límite de envíos por IP o máximo de avistamientos alcanzado',
  })
  reportPublicSighting(@Param('token') token: string, @Body() dto: CreateSightingDto) {
    return this.lostPetService.reportPublicSighting(token, dto);
  }
}
