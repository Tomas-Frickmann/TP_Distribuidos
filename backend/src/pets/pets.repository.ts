import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { PetEntity } from './entities/pet.entity.js';

export interface CreatePetData {
  ownerId: string;
  name: string;
  species: string;
  breed?: string | null;
  birthDate?: string | null;
  photoUrl?: string | null;
}

/**
 * Repositorio de mascotas con aislamiento estricto por usuario propietario.
 */
@Injectable()
export class PetsRepository {
  constructor(
    @InjectRepository(PetEntity)
    private readonly repo: Repository<PetEntity>,
  ) {}

  findPaginatedByOwner(ownerId: string, page: number, limit: number): Promise<[PetEntity[], number]> {
    return this.repo.findAndCount({
      where: { ownerId },
      order: { createdAt: 'ASC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  findByIdAndOwner(id: string, ownerId: string): Promise<PetEntity | null> {
    return this.repo.findOne({ where: { id, ownerId } });
  }

  findById(id: string): Promise<PetEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  findByDeviceId(deviceId: string): Promise<PetEntity | null> {
    return this.repo.findOne({ where: { deviceId } });
  }

  findLinkedByOwner(ownerId: string): Promise<PetEntity[]> {
    return this.repo.find({
      where: { ownerId, deviceId: Not(IsNull()) },
    });
  }

  createAndSave(data: CreatePetData): Promise<PetEntity> {
    const pet = this.repo.create({
      ownerId: data.ownerId,
      name: data.name.trim(),
      species: data.species.trim(),
      breed: data.breed ?? null,
      birthDate: data.birthDate ?? null,
      photoUrl: data.photoUrl ?? null,
      deviceId: null,
      isLost: false,
    });
    return this.repo.save(pet);
  }

  save(pet: PetEntity): Promise<PetEntity> {
    return this.repo.save(pet);
  }

  async remove(pet: PetEntity): Promise<void> {
    await this.repo.remove(pet);
  }
}
