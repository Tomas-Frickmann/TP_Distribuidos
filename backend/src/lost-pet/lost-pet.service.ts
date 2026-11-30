import { randomBytes } from 'node:crypto';
import {ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException,} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OvenbirdService } from '@ovenbird/node/nest';
import { PetsRepository } from '../pets/pets.repository.js';
import { PetsService } from '../pets/pets.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { CreateSightingDto } from './dto/create-sighting.dto.js';
import { DeclareLostDto } from './dto/declare-lost.dto.js';
import { LostPetSightingEntity } from './entities/lost-pet-sighting.entity.js';
import { LostPetRepository } from './lost-pet.repository.js';

const LOST_REPORT_INTERVAL_S = 5;
const LOST_FIND_ME_S = 5;
const NORMAL_REPORT_INTERVAL_S = 60;
const AUTO_RESEND_COOLDOWN_MS = 15_000;
const MAX_SIGHTINGS_PER_REPORT = 100;
const DUPLICATE_SIGHTING_WINDOW_MS = 60_000;
const DUPLICATE_COORD_EPSILON = 0.0005;

/**
 * Servicio de la variante Mascota Perdida (Grupo 7):
 * - Declara mascota perdida, intensifica tracking (5s) + find_me y genera un enlace público
 *   (`publicToken` de 24 bytes aleatorios) sin vencimiento automático: permanece activo hasta `markFound()`.
 * - En cada consulta pública emite un `embedToken` de Ovenbird de corta duración (TTL = 300 s).
 * - Recibe avistamientos geolocalizados públicos (con tope por reporte y anti-duplicados) y reenvía la alerta si el collar vuelve a rango.
 * - Al marcar como encontrada (`markFound`), revoca el link inmediatamente y normaliza el intervalo del collar (60s).
 */
@Injectable()
export class LostPetService {
  private readonly logger = new Logger(LostPetService.name);
  private readonly lastAutoResendByDevice = new Map<string, number>();

  constructor(
    private readonly petsService: PetsService,
    private readonly petsRepo: PetsRepository,
    private readonly lostPetRepo: LostPetRepository,
    private readonly usersRepo: UsersRepository,
    private readonly ovenbird: OvenbirdService,
    private readonly config: ConfigService,
  ) {}

  async declareLost(petId: string, ownerId: string, dto?: DeclareLostDto) {
    const pet = await this.petsService.findOwnedOrThrow(petId, ownerId);

    // Idempotente: si ya tiene un reporte activo, reutiliza su token
    let report = await this.lostPetRepo.findActiveByPetId(pet.id);
    if (!report) {
      const publicToken = randomBytes(24).toString('hex');
      report = await this.lostPetRepo.createAndSave({
        petId: pet.id,
        ownerId,
        publicToken,
        shareContactPhone: dto?.shareContactPhone ?? true,
      });
    } else if (
      dto?.shareContactPhone !== undefined &&
      report.shareContactPhone !== dto.shareContactPhone
    ) {
      report.shareContactPhone = dto.shareContactPhone;
      report = await this.lostPetRepo.saveReport(report);
    }

    if (!pet.isLost) {
      pet.isLost = true;
      await this.petsRepo.save(pet);
    }

    let collarCommandSent = false;
    if (pet.deviceId) {
      collarCommandSent = await this.sendCollarCommandSafely(pet.deviceId, {
        report_interval_s: LOST_REPORT_INTERVAL_S,
        find_me: LOST_FIND_ME_S,
      });
    }

    return {
      petId: pet.id,
      isLost: true,
      publicToken: report.publicToken,
      publicUrl: this.buildPublicUrl(report.publicToken),
      startedAt: report.startedAt.toISOString(),
      shareContactPhone: report.shareContactPhone ?? true,
      collarCommandSent,
    };
  }

  async getActiveLost(petId: string, ownerId: string) {
    const pet = await this.petsService.findOwnedOrThrow(petId, ownerId);
    const report = await this.lostPetRepo.findActiveByPetId(pet.id);
    if (!pet.isLost || !report) {
      throw new NotFoundException({
        message: 'La mascota no tiene un reporte de pérdida activo',
        code: 'LOST_PET_NOT_ACTIVE',
      });
    }

    const sightings = await this.lostPetRepo.findSightingsByReportId(report.id);

    return {
      petId: pet.id,
      isLost: true as const,
      publicToken: report.publicToken,
      publicUrl: this.buildPublicUrl(report.publicToken),
      startedAt: report.startedAt.toISOString(),
      shareContactPhone: report.shareContactPhone ?? true,
      sightings: sightings.map((s) => this.toSightingDto(s, true)),
    };
  }

  async resendLostAlert(petId: string, ownerId: string) {
    const pet = await this.petsService.findOwnedOrThrow(petId, ownerId);
    if (!pet.isLost) {
      throw new NotFoundException({
        message: 'La mascota no tiene un reporte de pérdida activo',
        code: 'LOST_PET_NOT_ACTIVE',
      });
    }

    let collarCommandSent = false;
    if (pet.deviceId) {
      collarCommandSent = await this.sendCollarCommandSafely(pet.deviceId, {
        report_interval_s: LOST_REPORT_INTERVAL_S,
        find_me: LOST_FIND_ME_S,
      });
    }

    return {
      petId: pet.id,
      collarCommandSent,
    };
  }

  async handleDeviceOnline(deviceId: string): Promise<boolean> {
    const pet = await this.petsRepo.findByDeviceId(deviceId);
    if (!pet || !pet.isLost) {
      return false;
    }

    const now = Date.now();
    const last = this.lastAutoResendByDevice.get(deviceId) ?? 0;
    if (now - last < AUTO_RESEND_COOLDOWN_MS) {
      return false;
    }

    this.lastAutoResendByDevice.set(deviceId, now);
    this.logger.log(
      `Collar reconectado para mascota perdida (petId=${pet.id}, deviceId=${deviceId}): reenviando alerta 5s + find_me`,
    );

    return this.sendCollarCommandSafely(deviceId, {
      report_interval_s: LOST_REPORT_INTERVAL_S,
      find_me: LOST_FIND_ME_S,
    });
  }

  private buildPublicUrl(publicToken: string): string {
    const publicBaseUrl =
      this.config.get<string>('PUBLIC_APP_URL') ?? 'http://localhost:3000';
    return `${publicBaseUrl.replace(/\/$/, '')}/lost/${publicToken}`;
  }

  private toSightingDto(s: LostPetSightingEntity, includeContact: boolean) {
    return {
      id: s.id,
      lat: s.lat,
      lon: s.lon,
      note: s.note ?? null,
      reporterName: s.reporterName ?? null,
      ...(includeContact ? { reporterContact: s.reporterContact ?? null } : {}),
      createdAt: s.createdAt.toISOString(),
    };
  }

  async markFound(petId: string, ownerId: string) {
    const pet = await this.petsService.findOwnedOrThrow(petId, ownerId);

    pet.isLost = false;
    await this.petsRepo.save(pet);
    await this.lostPetRepo.revokeAllForPet(pet.id, new Date());

    let collarCommandSent = false;
    if (pet.deviceId) {
      collarCommandSent = await this.sendCollarCommandSafely(pet.deviceId, {
        report_interval_s: NORMAL_REPORT_INTERVAL_S,
      });
    }

    return {
      petId: pet.id,
      isLost: false,
      collarCommandSent,
    };
  }

  async getPublicLostPet(token: string) {
    const report = await this.lostPetRepo.findActiveByToken(token);
    if (!report) {
      throw new NotFoundException({
        message: 'El enlace público de mascota perdida no existe o fue revocado',
        code: 'LOST_PET_LINK_NOT_FOUND',
      });
    }

    const [pet, owner, sightings] = await Promise.all([
      this.petsRepo.findById(report.petId),
      this.usersRepo.findById(report.ownerId),
      this.lostPetRepo.findSightingsByReportId(report.id),
    ]);
    if (!pet || !pet.isLost) {
      throw new NotFoundException({
        message: 'La mascota ya no figura como perdida',
        code: 'LOST_PET_LINK_NOT_FOUND',
      });
    }

    let status: {
      online: boolean;
      lastSeenAt: string | null;
      dps: Record<string, { value: unknown; ts: string }>;
    } | null = null;
    let embedToken: string | undefined;

    if (pet.deviceId) {
      try {
        const deviceStatus = await this.ovenbird.devices.status(pet.deviceId);
        const dps: Record<string, { value: unknown; ts: string }> = {};
        for (const [key, dp] of Object.entries(deviceStatus.dps)) {
          dps[key] = {
            value: dp.value,
            ts: dp.ts.toISOString(),
          };
        }
        status = {
          online: deviceStatus.online,
          lastSeenAt: deviceStatus.lastSeenAt ? deviceStatus.lastSeenAt.toISOString() : null,
          dps,
        };
      } catch (error) {
        this.logger.warn(
          `No se pudo obtener telemetría pública de Ovenbird para deviceId=${pet.deviceId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      try {
        const tokenRes = await this.ovenbird.embed.createToken({
          deviceIds: [pet.deviceId],
          ttlS: 300,
        });
        embedToken = tokenRes.token;
      } catch (error) {
        this.logger.warn(
          `No se pudo generar embedToken público para deviceId=${pet.deviceId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return {
      pet: {
        id: pet.id,
        name: pet.name,
        species: pet.species,
        breed: pet.breed ?? null,
        photoUrl: pet.photoUrl ?? null,
        isLost: pet.isLost,
      },
      startedAt: report.startedAt.toISOString(),
      status,
      sightings: sightings.map((s) => this.toSightingDto(s, false)),
      ownerName: owner?.name,
      contactPhone:
        report.shareContactPhone === false ? undefined : (owner?.phone ?? undefined),
      deviceId: pet.deviceId ?? undefined,
      embedToken,
    };
  }

  async reportPublicSighting(token: string, dto: CreateSightingDto) {
    const report = await this.lostPetRepo.findActiveByToken(token);
    if (!report) {
      throw new NotFoundException({
        message: 'El enlace público de mascota perdida no existe o fue revocado',
        code: 'LOST_PET_LINK_NOT_FOUND',
      });
    }

    const pet = await this.petsRepo.findById(report.petId);
    if (!pet || !pet.isLost) {
      throw new NotFoundException({
        message: 'La mascota ya no figura como perdida',
        code: 'LOST_PET_LINK_NOT_FOUND',
      });
    }

    const currentCount = await this.lostPetRepo.countSightingsByReportId(report.id);
    if (currentCount >= MAX_SIGHTINGS_PER_REPORT) {
      throw new HttpException(
        {
          message: 'Este reporte alcanzó el límite máximo de avistamientos permitidos.',
          code: 'SIGHTINGS_LIMIT_REACHED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const recentSightings = await this.lostPetRepo.findSightingsByReportId(report.id, 20);
    const now = Date.now();
    const hasRecentDuplicate = recentSightings.some(
      (s) =>
        now - s.createdAt.getTime() < DUPLICATE_SIGHTING_WINDOW_MS &&
        Math.abs(s.lat - dto.lat) < DUPLICATE_COORD_EPSILON &&
        Math.abs(s.lon - dto.lon) < DUPLICATE_COORD_EPSILON,
    );
    if (hasRecentDuplicate) {
      throw new ConflictException({
        message: 'Ya se registró un avistamiento en esta ubicación hace unos instantes.',
        code: 'DUPLICATE_SIGHTING',
      });
    }

    const cleanOptional = (value?: string): string | null => {
      const trimmed = value?.trim();
      return trimmed ? trimmed : null;
    };

    const saved = await this.lostPetRepo.createSighting({
      reportId: report.id,
      petId: pet.id,
      lat: dto.lat,
      lon: dto.lon,
      note: cleanOptional(dto.note),
      reporterName: cleanOptional(dto.reporterName),
      reporterContact: cleanOptional(dto.reporterContact),
    });

    return this.toSightingDto(saved, false);
  }

  private async sendCollarCommandSafely(
    deviceId: string,
    dps: Record<string, unknown>,
  ): Promise<boolean> {
    try {
      await this.ovenbird.commands.send(deviceId, { dps });
      return true;
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar comando a Ovenbird (deviceId=${deviceId}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
