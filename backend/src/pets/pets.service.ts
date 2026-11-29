import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { OvenbirdService } from '@ovenbird/node/nest';
import {
  buildPaginatedResponse,
  type PaginatedResponse,
} from '../common/interfaces/paginated-response.interface.js';
import { mapOvenbirdError } from '../ovenbird/ovenbird-error.mapper.js';
import { AssignDeviceDto, CreatePetDto, UpdatePetDto } from './dto/pets.dto.js';
import { PetEntity } from './entities/pet.entity.js';
import { PetsRepository } from './pets.repository.js';

export interface PetResponseDto {
  id: string;
  name: string;
  species: string;
  breed: string | null;
  birthDate: string | null;
  photoUrl: string | null;
  deviceId: string | null;
  isLost: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Servicio de mascotas: CRUD aislado por dueño y vinculación/desvinculación de collares.
 */
@Injectable()
export class PetsService {
  constructor(
    private readonly petsRepo: PetsRepository,
    private readonly ovenbird: OvenbirdService,
  ) {}

  async list(ownerId: string, page: number, limit: number): Promise<PaginatedResponse<PetResponseDto>> {
    const [pets, total] = await this.petsRepo.findPaginatedByOwner(ownerId, page, limit);
    return buildPaginatedResponse(
      pets.map((pet) => this.toDto(pet)),
      total,
      page,
      limit,
    );
  }

  async create(ownerId: string, dto: CreatePetDto): Promise<PetResponseDto> {
    const pet = await this.petsRepo.createAndSave({
      ownerId,
      name: dto.name,
      species: dto.species,
      breed: dto.breed ?? null,
      birthDate: dto.birthDate ?? null,
      photoUrl: dto.photoUrl ?? null,
    });
    return this.toDto(pet);
  }

  async findOwnedOrThrow(petId: string, ownerId: string): Promise<PetEntity> {
    const pet = await this.petsRepo.findByIdAndOwner(petId, ownerId);
    if (!pet) {
      throw new NotFoundException({
        message: 'Mascota no encontrada',
        code: 'PET_NOT_FOUND',
      });
    }
    return pet;
  }

  async getById(petId: string, ownerId: string): Promise<PetResponseDto> {
    const pet = await this.findOwnedOrThrow(petId, ownerId);
    return this.toDto(pet);
  }

  async update(petId: string, ownerId: string, dto: UpdatePetDto): Promise<PetResponseDto> {
    const pet = await this.findOwnedOrThrow(petId, ownerId);

    if (dto.name !== undefined) pet.name = dto.name.trim();
    if (dto.species !== undefined) pet.species = dto.species.trim();
    if (dto.breed !== undefined) pet.breed = dto.breed;
    if (dto.birthDate !== undefined) pet.birthDate = dto.birthDate;
    if (dto.photoUrl !== undefined) pet.photoUrl = dto.photoUrl;

    const saved = await this.petsRepo.save(pet);
    return this.toDto(saved);
  }

  async remove(petId: string, ownerId: string): Promise<void> {
    const pet = await this.findOwnedOrThrow(petId, ownerId);
    if (pet.deviceId) {
      pet.deviceId = null;
      await this.petsRepo.save(pet);
    }
    await this.petsRepo.remove(pet);
  }

  async assignDevice(petId: string, ownerId: string, dto: AssignDeviceDto): Promise<PetResponseDto> {
    const pet = await this.findOwnedOrThrow(petId, ownerId);

    if (pet.deviceId === dto.deviceId) {
      return this.toDto(pet);
    }

    if (pet.deviceId && pet.deviceId !== dto.deviceId) {
      throw new ConflictException({
        message: 'La mascota ya tiene otro dispositivo vinculado. Desvinculalo primero.',
        code: 'PET_ALREADY_HAS_DEVICE',
      });
    }

    try {
      await this.ovenbird.devices.get(dto.deviceId);
    } catch (error) {
      mapOvenbirdError(error);
    }

    const existingOwner = await this.petsRepo.findByDeviceId(dto.deviceId);
    if (existingOwner && existingOwner.id !== pet.id) {
      throw new ConflictException({
        message: 'Ese dispositivo ya está vinculado a otra mascota',
        code: 'DEVICE_ALREADY_LINKED',
      });
    }

    pet.deviceId = dto.deviceId;
    const saved = await this.petsRepo.save(pet);
    return this.toDto(saved);
  }

  async unlinkDevice(petId: string, ownerId: string): Promise<void> {
    const pet = await this.findOwnedOrThrow(petId, ownerId);
    pet.deviceId = null;
    await this.petsRepo.save(pet);
  }

  toDto(pet: PetEntity): PetResponseDto {
    return {
      id: pet.id,
      name: pet.name,
      species: pet.species,
      breed: pet.breed ?? null,
      birthDate: pet.birthDate ?? null,
      photoUrl: pet.photoUrl ?? null,
      deviceId: pet.deviceId ?? null,
      isLost: pet.isLost,
      createdAt: pet.createdAt.toISOString(),
      updatedAt: pet.updatedAt.toISOString(),
    };
  }
}
