import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OvenbirdService } from '@ovenbird/node/nest';
import { PetsRepository } from './pets.repository.js';
import { PetsService } from './pets.service.js';

describe('PetsService', () => {
  let service: PetsService;
  let petsRepo: {
    findPaginatedByOwner: jest.Mock;
    findByIdAndOwner: jest.Mock;
    findByDeviceId: jest.Mock;
    createAndSave: jest.Mock;
    save: jest.Mock;
    remove: jest.Mock;
  };
  let ovenbird: {
    devices: {
      get: jest.Mock;
    };
  };

  const now = new Date('2026-11-22T12:00:00.000Z');

  beforeEach(async () => {
    petsRepo = {
      findPaginatedByOwner: jest.fn(),
      findByIdAndOwner: jest.fn(),
      findByDeviceId: jest.fn(),
      createAndSave: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    };
    ovenbird = {
      devices: {
        get: jest.fn(),
      },
    };

    const module = await Test.createTestingModule({
      providers: [
        PetsService,
        { provide: PetsRepository, useValue: petsRepo },
        { provide: OvenbirdService, useValue: ovenbird },
      ],
    }).compile();

    service = module.get(PetsService);
  });

  it('lista mascotas paginadas en formato { data, meta }', async () => {
    petsRepo.findPaginatedByOwner.mockResolvedValue([
      [
        {
          id: 'pet-1',
          ownerId: 'user-1',
          name: 'Firulais',
          species: 'dog',
          breed: null,
          birthDate: null,
          photoUrl: null,
          deviceId: null,
          isLost: false,
          createdAt: now,
          updatedAt: now,
        },
      ],
      1,
    ]);

    const res = await service.list('user-1', 1, 20);

    expect(res.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(res.data).toHaveLength(1);
    expect(res.data[0].name).toBe('Firulais');
  });

  it('lanza NotFoundException si la mascota no existe o pertenece a otro usuario', async () => {
    petsRepo.findByIdAndOwner.mockResolvedValue(null);

    await expect(service.getById('pet-99', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('vincula un collar Ovenbird verificado a la mascota', async () => {
    const pet = {
      id: 'pet-1',
      ownerId: 'user-1',
      name: 'Firulais',
      species: 'dog',
      breed: null,
      birthDate: null,
      photoUrl: null,
      deviceId: null,
      isLost: false,
      createdAt: now,
      updatedAt: now,
    };
    petsRepo.findByIdAndOwner.mockResolvedValue(pet);
    ovenbird.devices.get.mockResolvedValue({ deviceId: 'dev-1' });
    petsRepo.findByDeviceId.mockResolvedValue(null);
    petsRepo.save.mockResolvedValue({ ...pet, deviceId: 'dev-1' });

    const updated = await service.assignDevice('pet-1', 'user-1', {
      deviceId: 'dev-1',
    });

    expect(ovenbird.devices.get).toHaveBeenCalledWith('dev-1');
    expect(updated.deviceId).toBe('dev-1');
  });

  it('rechaza con ConflictException si el collar ya pertenece a otra mascota', async () => {
    petsRepo.findByIdAndOwner.mockResolvedValue({ id: 'pet-1', ownerId: 'user-1', deviceId: null });
    ovenbird.devices.get.mockResolvedValue({ deviceId: 'dev-1' });
    petsRepo.findByDeviceId.mockResolvedValue({ id: 'pet-2', ownerId: 'user-2' });

    await expect(
      service.assignDevice('pet-1', 'user-1', { deviceId: 'dev-1' }),
    ).rejects.toThrow(ConflictException);
  });

  it('rechaza con ConflictException si la mascota ya tiene otro collar distinto', async () => {
    petsRepo.findByIdAndOwner.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      deviceId: 'dev-old',
    });

    await expect(
      service.assignDevice('pet-1', 'user-1', { deviceId: 'dev-new' }),
    ).rejects.toThrow(ConflictException);
  });
});
