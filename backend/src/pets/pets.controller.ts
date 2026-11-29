import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { UserEntity } from '../users/entities/user.entity.js';
import { AssignDeviceDto, CreatePetDto, UpdatePetDto } from './dto/pets.dto.js';
import { PetsService } from './pets.service.js';

@ApiTags('Pets')
@ApiBearerAuth()
@Controller('pets')
export class PetsController {
  constructor(private readonly petsService: PetsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar mascotas del usuario autenticado (paginado)' })
  list(@CurrentUser() user: UserEntity, @Query() query: PaginationQueryDto) {
    return this.petsService.list(user.id, query.page, query.limit);
  }

  @Post()
  @ApiOperation({ summary: 'Crear una mascota' })
  create(@CurrentUser() user: UserEntity, @Body() dto: CreatePetDto) {
    return this.petsService.create(user.id, dto);
  }

  @Get(':petId')
  @ApiOperation({ summary: 'Obtener detalle de una mascota propia' })
  getById(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.petsService.getById(petId, user.id);
  }

  @Patch(':petId')
  @ApiOperation({ summary: 'Actualizar datos de una mascota propia' })
  update(
    @CurrentUser() user: UserEntity,
    @Param('petId') petId: string,
    @Body() dto: UpdatePetDto,
  ) {
    return this.petsService.update(petId, user.id, dto);
  }

  @Delete(':petId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una mascota propia' })
  remove(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.petsService.remove(petId, user.id);
  }

  @Put(':petId/device')
  @ApiOperation({ summary: 'Vincular un dispositivo Ovenbird a una mascota' })
  assignDevice(
    @CurrentUser() user: UserEntity,
    @Param('petId') petId: string,
    @Body() dto: AssignDeviceDto,
  ) {
    return this.petsService.assignDevice(petId, user.id, dto);
  }

  @Delete(':petId/device')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Desvincular el dispositivo de una mascota' })
  unlinkDevice(@CurrentUser() user: UserEntity, @Param('petId') petId: string) {
    return this.petsService.unlinkDevice(petId, user.id);
  }
}
