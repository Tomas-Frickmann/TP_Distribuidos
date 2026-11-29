import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OvenbirdService } from '@ovenbird/node/nest';
import { PetsRepository } from '../pets/pets.repository.js';
import { DevicesService } from './devices.service.js';
import { PairingCodesRepository } from './pairing-codes.repository.js';

describe('DevicesService', () => {
  let service: DevicesService;
  let ovenbird: {
    pairing: { createCode: jest.Mock };
    devices: { list: jest.Mock };
    embed: { createToken: jest.Mock };
  };
  let pairingCodesRepo: {
    createAndSave: jest.Mock;
    findActiveByUser: jest.Mock;
  };
  let petsRepo: {
    findLinkedByOwner: jest.Mock;
    findByDeviceId: jest.Mock;
    findByIdAndOwner: jest.Mock;
  };

  beforeEach(async () => {
    ovenbird = {
      pairing: { createCode: jest.fn() },
      devices: { list: jest.fn() },
      embed: { createToken: jest.fn() },
    };
    pairingCodesRepo = {
      createAndSave: jest.fn(),
      findActiveByUser: jest.fn(),
    };
    petsRepo = {
      findLinkedByOwner: jest.fn(),
      findByDeviceId: jest.fn(),
      findByIdAndOwner: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        DevicesService,
        { provide: OvenbirdService, useValue: ovenbird },
        { provide: PairingCodesRepository, useValue: pairingCodesRepo },
        { provide: PetsRepository, useValue: petsRepo },
      ],
    }).compile();

    service = module.get(DevicesService);
  });

  it('crea código de emparejamiento en Ovenbird y lo guarda localmente', async () => {
    const expiresAt = new Date('2026-11-22T12:10:00.000Z');
    ovenbird.pairing.createCode.mockResolvedValue({ code: 'ABC123', expiresAt });
    pairingCodesRepo.createAndSave.mockResolvedValue({});

    const res = await service.createPairingCode('user-1', { label: 'Collar' });

    expect(res).toEqual({ code: 'ABC123', expiresAt: '2026-11-22T12:10:00.000Z' });
    expect(pairingCodesRepo.createAndSave).toHaveBeenCalledTimes(1);
  });

  it('filtra dispositivos visibles solo a los vinculados o creados dentro de la ventana de emparejamiento', async () => {
    const codeCreatedAt = new Date('2026-11-22T12:00:00.000Z');
    petsRepo.findLinkedByOwner.mockResolvedValue([{ id: 'pet-owned', deviceId: 'dev-owned' }]);
    pairingCodesRepo.findActiveByUser.mockResolvedValue([{ createdAt: codeCreatedAt }]);
    petsRepo.findByDeviceId.mockResolvedValue(null);

    ovenbird.devices.list.mockResolvedValue({
      items: [
        {
          deviceId: 'dev-owned',
          productId: 'ob.lora.unit',
          uid: 'u1',
          name: 'Collar 1',
          online: true,
          lastSeenAt: null,
          createdAt: new Date('2026-11-20T10:00:00.000Z'),
          connection: 'mqtt',
        },
        {
          deviceId: 'dev-new',
          productId: 'ob.lora.unit',
          uid: 'u2',
          name: 'Collar Nuevo',
          online: true,
          lastSeenAt: null,
          createdAt: new Date('2026-11-22T12:02:00.000Z'),
          connection: 'mqtt',
        },
        {
          deviceId: 'dev-stranger',
          productId: 'ob.lora.unit',
          uid: 'u3',
          name: 'Collar Ajeno',
          online: false,
          lastSeenAt: null,
          createdAt: new Date('2026-11-19T10:00:00.000Z'),
          connection: 'mqtt',
        },
      ],
    });

    const res = await service.listDevices('user-1', 1, 20);

    expect(res.data.map((d) => d.deviceId)).toEqual(['dev-owned', 'dev-new']);
    expect(res.data[0].petId).toBe('pet-owned');
    expect(res.data[1].petId).toBeNull();
    expect(res.meta.total).toBe(2);
  });

  it('incluye dispositivos preexistentes online o vistos recientemente durante ventana activa y excluye los de otro usuario', async () => {
    const codeCreatedAt = new Date('2026-11-22T12:00:00.000Z');
    petsRepo.findLinkedByOwner.mockResolvedValue([]);
    pairingCodesRepo.findActiveByUser.mockResolvedValue([{ createdAt: codeCreatedAt }]);
    petsRepo.findByDeviceId.mockImplementation(async (deviceId: string) => {
      if (deviceId === 'dev-other-user') {
        return { id: 'pet-other', ownerId: 'user-2', deviceId: 'dev-other-user' };
      }
      return null;
    });

    ovenbird.devices.list.mockResolvedValue({
      items: [
        {
          deviceId: 'dev-repaired-lastseen',
          productId: 'ob.lora.unit',
          uid: 'u1',
          name: 'OB-EE10',
          online: false,
          lastSeenAt: new Date('2026-11-22T12:03:00.000Z'),
          createdAt: new Date('2026-11-18T10:00:00.000Z'),
          connection: 'ble-bridge',
        },
        {
          deviceId: 'dev-repaired-online',
          productId: 'ob.lora.unit',
          uid: 'u2',
          name: 'Virtual Preexistente',
          online: true,
          lastSeenAt: null,
          createdAt: new Date('2026-11-18T10:00:00.000Z'),
          connection: 'mqtt',
        },
        {
          deviceId: 'dev-other-user',
          productId: 'ob.lora.unit',
          uid: 'u3',
          name: 'Collar Otro Dueño',
          online: true,
          lastSeenAt: new Date('2026-11-22T12:04:00.000Z'),
          createdAt: new Date('2026-11-22T12:01:00.000Z'),
          connection: 'mqtt',
        },
      ],
    });

    const res = await service.listDevices('user-1', 1, 20);

    expect(res.data.map((d) => d.deviceId)).toEqual([
      'dev-repaired-lastseen',
      'dev-repaired-online',
    ]);
    expect(res.meta.total).toBe(2);
  });

  it('genera embed-token usando todos los collares vinculados si el body viene vacío', async () => {
    petsRepo.findLinkedByOwner.mockResolvedValue([{ id: 'pet-1', deviceId: 'dev-1' }]);
    const expiresAt = new Date('2026-11-22T12:15:00.000Z');
    ovenbird.embed.createToken.mockResolvedValue({ token: 'emb-all', expiresAt });

    const res = await service.createEmbedToken('user-1', {});

    expect(ovenbird.embed.createToken).toHaveBeenCalledWith({
      deviceIds: ['dev-1'],
      ttlS: 900,
    });
    expect(res.token).toBe('emb-all');
  });

  it('rechaza embed-token con 409 NO_LINKED_DEVICES si el usuario no tiene collares vinculados', async () => {
    petsRepo.findLinkedByOwner.mockResolvedValue([]);

    await expect(service.createEmbedToken('user-1', {})).rejects.toThrow(ConflictException);
  });

  it('genera embed-token solo si la mascota pertenece al usuario y tiene collar', async () => {
    petsRepo.findByIdAndOwner.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      deviceId: 'dev-1',
    });
    const expiresAt = new Date('2026-11-22T12:15:00.000Z');
    ovenbird.embed.createToken.mockResolvedValue({ token: 'emb-tok', expiresAt });

    const res = await service.createEmbedToken('user-1', { petId: 'pet-1' });

    expect(ovenbird.embed.createToken).toHaveBeenCalledWith({
      deviceIds: ['dev-1'],
      ttlS: 900,
    });
    expect(res.token).toBe('emb-tok');
  });

  it('rechaza embed-token si la mascota no tiene collar vinculado', async () => {
    petsRepo.findByIdAndOwner.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      deviceId: null,
    });

    await expect(service.createEmbedToken('user-1', { petId: 'pet-1' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rechaza embed-token si la mascota no existe', async () => {
    petsRepo.findByIdAndOwner.mockResolvedValue(null);

    await expect(service.createEmbedToken('user-1', { petId: 'pet-404' })).rejects.toThrow(
      NotFoundException,
    );
  });
});
