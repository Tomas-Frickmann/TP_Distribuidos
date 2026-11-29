import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { OvenbirdService } from '@ovenbird/node/nest';
import { PetsRepository } from '../pets/pets.repository.js';
import { PetsService } from '../pets/pets.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { LostPetRepository } from './lost-pet.repository.js';
import { LostPetService } from './lost-pet.service.js';

describe('LostPetService', () => {
  let service: LostPetService;
  let petsService: { findOwnedOrThrow: jest.Mock };
  let petsRepo: { save: jest.Mock; findById: jest.Mock; findByDeviceId: jest.Mock };
  let lostPetRepo: {
    findActiveByPetId: jest.Mock;
    findActiveByToken: jest.Mock;
    createAndSave: jest.Mock;
    revokeAllForPet: jest.Mock;
    createSighting: jest.Mock;
    findSightingsByReportId: jest.Mock;
  };
  let usersRepo: { findById: jest.Mock };
  let ovenbird: {
    commands: { send: jest.Mock };
    devices: { status: jest.Mock };
    embed: { createToken: jest.Mock };
  };

  beforeEach(async () => {
    petsService = { findOwnedOrThrow: jest.fn() };
    petsRepo = { save: jest.fn(), findById: jest.fn(), findByDeviceId: jest.fn() };
    lostPetRepo = {
      findActiveByPetId: jest.fn(),
      findActiveByToken: jest.fn(),
      createAndSave: jest.fn(),
      revokeAllForPet: jest.fn(),
      createSighting: jest.fn(),
      findSightingsByReportId: jest.fn(),
    };
    usersRepo = { findById: jest.fn() };
    ovenbird = {
      commands: { send: jest.fn() },
      devices: { status: jest.fn() },
      embed: { createToken: jest.fn() },
    };

    const module = await Test.createTestingModule({
      providers: [
        LostPetService,
        { provide: PetsService, useValue: petsService },
        { provide: PetsRepository, useValue: petsRepo },
        { provide: LostPetRepository, useValue: lostPetRepo },
        { provide: UsersRepository, useValue: usersRepo },
        { provide: OvenbirdService, useValue: ovenbird },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('http://localhost:3000') },
        },
      ],
    }).compile();

    service = module.get(LostPetService);
  });

  it('declara mascota perdida, intensifica tracking (5s + find_me) y genera enlace público', async () => {
    const pet = { id: 'pet-1', ownerId: 'user-1', deviceId: 'dev-1', isLost: false };
    const startedAt = new Date('2026-11-22T12:00:00.000Z');
    petsService.findOwnedOrThrow.mockResolvedValue(pet);
    lostPetRepo.findActiveByPetId.mockResolvedValue(null);
    lostPetRepo.createAndSave.mockResolvedValue({
      id: 'rep-1',
      petId: 'pet-1',
      publicToken: 'tok123',
      startedAt,
    });
    petsRepo.save.mockResolvedValue({ ...pet, isLost: true });
    ovenbird.commands.send.mockResolvedValue({});

    const res = await service.declareLost('pet-1', 'user-1');

    expect(ovenbird.commands.send).toHaveBeenCalledWith('dev-1', {
      dps: { report_interval_s: 5, find_me: 5 },
    });
    expect(res).toEqual({
      petId: 'pet-1',
      isLost: true,
      publicToken: 'tok123',
      publicUrl: 'http://localhost:3000/lost/tok123',
      startedAt: '2026-11-22T12:00:00.000Z',
      collarCommandSent: true,
    });
  });

  it('mantiene el reporte activo con collarCommandSent=false si Ovenbird falla al enviar comando', async () => {
    const pet = { id: 'pet-1', ownerId: 'user-1', deviceId: 'dev-1', isLost: false };
    const startedAt = new Date('2026-11-22T12:00:00.000Z');
    petsService.findOwnedOrThrow.mockResolvedValue(pet);
    lostPetRepo.findActiveByPetId.mockResolvedValue(null);
    lostPetRepo.createAndSave.mockResolvedValue({
      id: 'rep-1',
      petId: 'pet-1',
      publicToken: 'tok123',
      startedAt,
    });
    petsRepo.save.mockResolvedValue({ ...pet, isLost: true });
    ovenbird.commands.send.mockRejectedValue(new Error('Ovenbird timeout'));

    const res = await service.declareLost('pet-1', 'user-1');

    expect(res.isLost).toBe(true);
    expect(res.collarCommandSent).toBe(false);
  });

  it('marca mascota como encontrada, revoca reporte y normaliza intervalo a 60s', async () => {
    const pet = { id: 'pet-1', ownerId: 'user-1', deviceId: 'dev-1', isLost: true };
    petsService.findOwnedOrThrow.mockResolvedValue(pet);
    petsRepo.save.mockResolvedValue({ ...pet, isLost: false });
    lostPetRepo.revokeAllForPet.mockResolvedValue(undefined);
    ovenbird.commands.send.mockResolvedValue({});

    const res = await service.markFound('pet-1', 'user-1');

    expect(lostPetRepo.revokeAllForPet).toHaveBeenCalledTimes(1);
    expect(ovenbird.commands.send).toHaveBeenCalledWith('dev-1', {
      dps: { report_interval_s: 60 },
    });
    expect(res).toEqual({ petId: 'pet-1', isLost: false, collarCommandSent: true });
  });

  it('devuelve el reporte activo y el enlace público cuando la mascota sigue perdida', async () => {
    const pet = { id: 'pet-1', ownerId: 'user-1', deviceId: 'dev-1', isLost: true };
    const startedAt = new Date('2026-11-22T12:00:00.000Z');
    petsService.findOwnedOrThrow.mockResolvedValue(pet);
    lostPetRepo.findActiveByPetId.mockResolvedValue({
      id: 'rep-1',
      petId: 'pet-1',
      publicToken: 'tok123',
      startedAt,
    });
    lostPetRepo.findSightingsByReportId.mockResolvedValue([]);

    const res = await service.getActiveLost('pet-1', 'user-1');

    expect(res).toEqual({
      petId: 'pet-1',
      isLost: true,
      publicToken: 'tok123',
      publicUrl: 'http://localhost:3000/lost/tok123',
      startedAt: '2026-11-22T12:00:00.000Z',
      sightings: [],
    });
  });

  it('lanza NotFoundException en getActiveLost si la mascota no está perdida o no tiene reporte', async () => {
    petsService.findOwnedOrThrow.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      isLost: false,
    });
    lostPetRepo.findActiveByPetId.mockResolvedValue(null);

    await expect(service.getActiveLost('pet-1', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('registra un avistamiento público sin exponer reporterContact en la respuesta', async () => {
    const createdAt = new Date('2026-11-22T12:10:00.000Z');
    lostPetRepo.findActiveByToken.mockResolvedValue({
      id: 'rep-1',
      petId: 'pet-1',
      ownerId: 'user-1',
      publicToken: 'tok123',
    });
    petsRepo.findById.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      isLost: true,
    });
    lostPetRepo.createSighting.mockResolvedValue({
      id: 'sig-1',
      reportId: 'rep-1',
      petId: 'pet-1',
      lat: -34.6037,
      lon: -58.3816,
      note: 'En la plaza',
      reporterName: 'Ana',
      reporterContact: '+54 9 223 555-0000',
      createdAt,
    });

    const res = await service.reportPublicSighting('tok123', {
      lat: -34.6037,
      lon: -58.3816,
      note: ' En la plaza ',
      reporterName: ' Ana ',
      reporterContact: '+54 9 223 555-0000',
    });

    expect(lostPetRepo.createSighting).toHaveBeenCalledWith({
      reportId: 'rep-1',
      petId: 'pet-1',
      lat: -34.6037,
      lon: -58.3816,
      note: 'En la plaza',
      reporterName: 'Ana',
      reporterContact: '+54 9 223 555-0000',
    });
    expect(res).toEqual({
      id: 'sig-1',
      lat: -34.6037,
      lon: -58.3816,
      note: 'En la plaza',
      reporterName: 'Ana',
      createdAt: '2026-11-22T12:10:00.000Z',
    });
    expect('reporterContact' in res).toBe(false);
  });

  it('rechaza avistamientos con NotFoundException si el token fue revocado o no existe', async () => {
    lostPetRepo.findActiveByToken.mockResolvedValue(null);

    await expect(
      service.reportPublicSighting('revoked-tok', { lat: -34.6, lon: -58.38 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('reenvía comando de alerta al collar cuando la mascota está perdida', async () => {
    petsService.findOwnedOrThrow.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      deviceId: 'dev-1',
      isLost: true,
    });
    ovenbird.commands.send.mockResolvedValue({});

    const res = await service.resendLostAlert('pet-1', 'user-1');

    expect(ovenbird.commands.send).toHaveBeenCalledWith('dev-1', {
      dps: { report_interval_s: 5, find_me: 5 },
    });
    expect(res).toEqual({ petId: 'pet-1', collarCommandSent: true });
  });

  it('lanza NotFoundException en resendLostAlert si la mascota no está perdida', async () => {
    petsService.findOwnedOrThrow.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      deviceId: 'dev-1',
      isLost: false,
    });

    await expect(service.resendLostAlert('pet-1', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('reenvía automáticamente 5s + find_me al reconectarse el collar de una mascota perdida respetando cooldown', async () => {
    petsRepo.findByDeviceId.mockResolvedValue({
      id: 'pet-1',
      ownerId: 'user-1',
      deviceId: 'dev-1',
      isLost: true,
    });
    ovenbird.commands.send.mockResolvedValue({});

    const first = await service.handleDeviceOnline('dev-1');
    const second = await service.handleDeviceOnline('dev-1');

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(ovenbird.commands.send).toHaveBeenCalledTimes(1);
    expect(ovenbird.commands.send).toHaveBeenCalledWith('dev-1', {
      dps: { report_interval_s: 5, find_me: 5 },
    });
  });

  it('ignora reconexiones de collares cuya mascota no está perdida', async () => {
    petsRepo.findByDeviceId.mockResolvedValue({
      id: 'pet-2',
      ownerId: 'user-1',
      deviceId: 'dev-2',
      isLost: false,
    });

    const sent = await service.handleDeviceOnline('dev-2');

    expect(sent).toBe(false);
    expect(ovenbird.commands.send).not.toHaveBeenCalled();
  });

  it('lanza NotFoundException si el token público no existe o fue revocado', async () => {
    lostPetRepo.findActiveByToken.mockResolvedValue(null);

    await expect(service.getPublicLostPet('revoked-tok')).rejects.toThrow(
      NotFoundException,
    );
  });
});
