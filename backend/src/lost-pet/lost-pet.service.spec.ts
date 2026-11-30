import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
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
    saveReport: jest.Mock;
    revokeAllForPet: jest.Mock;
    createSighting: jest.Mock;
    findSightingsByReportId: jest.Mock;
    countSightingsByReportId: jest.Mock;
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
      saveReport: jest.fn(),
      revokeAllForPet: jest.fn(),
      createSighting: jest.fn(),
      findSightingsByReportId: jest.fn(),
      countSightingsByReportId: jest.fn(),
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
      shareContactPhone: true,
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
      shareContactPhone: true,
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
      shareContactPhone: true,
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
      shareContactPhone: true,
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
    lostPetRepo.countSightingsByReportId.mockResolvedValue(0);
    lostPetRepo.findSightingsByReportId.mockResolvedValue([]);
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

  it('rechaza avistamientos con 429 SIGHTINGS_LIMIT_REACHED si se alcanza el máximo por reporte', async () => {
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
    lostPetRepo.countSightingsByReportId.mockResolvedValue(100);

    let thrown: unknown;
    try {
      await service.reportPublicSighting('tok123', { lat: -34.6037, lon: -58.3816 });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect((thrown as HttpException).getResponse()).toMatchObject({
      code: 'SIGHTINGS_LIMIT_REACHED',
    });
    expect(lostPetRepo.createSighting).not.toHaveBeenCalled();
  });

  it('rechaza con 409 DUPLICATE_SIGHTING si llega un avistamiento en la misma ubicación dentro de los 60s', async () => {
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
    lostPetRepo.countSightingsByReportId.mockResolvedValue(1);
    lostPetRepo.findSightingsByReportId.mockResolvedValue([
      {
        id: 'sig-prev',
        lat: -34.6037,
        lon: -58.3816,
        createdAt: new Date(Date.now() - 10_000),
      },
    ]);

    await expect(
      service.reportPublicSighting('tok123', { lat: -34.60372, lon: -58.38162 }),
    ).rejects.toThrow(ConflictException);
    expect(lostPetRepo.createSighting).not.toHaveBeenCalled();
  });

  it('permite un avistamiento en la misma ubicación si pasaron más de 60s desde el anterior', async () => {
    const createdAt = new Date('2026-11-22T12:15:00.000Z');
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
    lostPetRepo.countSightingsByReportId.mockResolvedValue(1);
    lostPetRepo.findSightingsByReportId.mockResolvedValue([
      {
        id: 'sig-prev',
        lat: -34.6037,
        lon: -58.3816,
        createdAt: new Date(Date.now() - 65_000),
      },
    ]);
    lostPetRepo.createSighting.mockResolvedValue({
      id: 'sig-2',
      reportId: 'rep-1',
      petId: 'pet-1',
      lat: -34.6037,
      lon: -58.3816,
      note: null,
      reporterName: null,
      reporterContact: null,
      createdAt,
    });

    const res = await service.reportPublicSighting('tok123', {
      lat: -34.6037,
      lon: -58.3816,
    });

    expect(res.id).toBe('sig-2');
    expect(lostPetRepo.createSighting).toHaveBeenCalledTimes(1);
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

  it('permite ocultar el teléfono del dueño al declarar mascota perdida (shareContactPhone=false)', async () => {
    const pet = { id: 'pet-1', ownerId: 'user-1', deviceId: null, isLost: false };
    const startedAt = new Date('2026-11-22T12:00:00.000Z');
    petsService.findOwnedOrThrow.mockResolvedValue(pet);
    lostPetRepo.findActiveByPetId.mockResolvedValue(null);
    lostPetRepo.createAndSave.mockResolvedValue({
      id: 'rep-1',
      petId: 'pet-1',
      publicToken: 'tok-private',
      shareContactPhone: false,
      startedAt,
    });
    petsRepo.save.mockResolvedValue({ ...pet, isLost: true });

    const res = await service.declareLost('pet-1', 'user-1', { shareContactPhone: false });

    expect(lostPetRepo.createAndSave).toHaveBeenCalledWith(
      expect.objectContaining({ shareContactPhone: false }),
    );
    expect(res.shareContactPhone).toBe(false);
  });

  it('expone contactPhone en getPublicLostPet si shareContactPhone es true y lo omite si es false', async () => {
    const startedAt = new Date('2026-11-22T12:00:00.000Z');
    petsRepo.findById.mockResolvedValue({
      id: 'pet-1',
      name: 'Blue',
      species: 'dog',
      breed: null,
      photoUrl: null,
      deviceId: null,
      isLost: true,
    });
    usersRepo.findById.mockResolvedValue({
      id: 'user-1',
      name: 'Tomas',
      phone: '+5491155550000',
    });
    lostPetRepo.findSightingsByReportId.mockResolvedValue([]);

    lostPetRepo.findActiveByToken.mockResolvedValueOnce({
      id: 'rep-1',
      petId: 'pet-1',
      ownerId: 'user-1',
      publicToken: 'tok-public',
      shareContactPhone: true,
      startedAt,
    });
    const publicRes = await service.getPublicLostPet('tok-public');
    expect(publicRes.contactPhone).toBe('+5491155550000');

    lostPetRepo.findActiveByToken.mockResolvedValueOnce({
      id: 'rep-2',
      petId: 'pet-1',
      ownerId: 'user-1',
      publicToken: 'tok-private',
      shareContactPhone: false,
      startedAt,
    });
    const privateRes = await service.getPublicLostPet('tok-private');
    expect(privateRes.contactPhone).toBeUndefined();
    expect(privateRes.ownerName).toBe('Tomas');
  });
});
