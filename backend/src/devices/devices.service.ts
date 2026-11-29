import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OvenbirdService } from '@ovenbird/node/nest';
import {
  buildPaginatedResponse,
  type PaginatedResponse,
} from '../common/interfaces/paginated-response.interface.js';
import { mapOvenbirdError } from '../ovenbird/ovenbird-error.mapper.js';
import { PetsRepository } from '../pets/pets.repository.js';
import { CreateEmbedTokenDto, CreatePairingCodeDto } from './dto/devices.dto.js';
import { PairingCodesRepository } from './pairing-codes.repository.js';

export interface DeviceSummaryDto {
  deviceId: string;
  productId: string;
  uid: string;
  name: string;
  online: boolean;
  lastSeenAt: string | null;
  petId: string | null;
  createdAt: string;
  connection: 'mqtt' | 'ble-bridge';
}

/**
 * Servicio de dispositivos y tokens de embebido para Ovenbird Cloud.
 */
@Injectable()
export class DevicesService {
  constructor(
    private readonly ovenbird: OvenbirdService,
    private readonly pairingCodesRepo: PairingCodesRepository,
    private readonly petsRepo: PetsRepository,
  ) {}

  async createPairingCode(userId: string, dto: CreatePairingCodeDto) {
    try {
      const result = await this.ovenbird.pairing.createCode({ label: dto.label });
      await this.pairingCodesRepo.createAndSave({
        userId,
        code: result.code,
        label: dto.label ?? null,
        expiresAt: result.expiresAt,
      });

      return {
        code: result.code,
        expiresAt: result.expiresAt.toISOString(),
      };
    } catch (error) {
      mapOvenbirdError(error);
    }
  }

  async listDevices(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<DeviceSummaryDto>> {
    const now = new Date();
    const [linkedPets, activeCodes] = await Promise.all([
      this.petsRepo.findLinkedByOwner(userId),
      this.pairingCodesRepo.findActiveByUser(userId, now),
    ]);

    const linkedDeviceToPetId = new Map<string, string>();
    for (const pet of linkedPets) {
      if (pet.deviceId) {
        linkedDeviceToPetId.set(pet.deviceId, pet.id);
      }
    }
    const earliestActiveCodeAt =
      activeCodes.length > 0
        ? activeCodes.reduce(
            (min, code) => (code.createdAt < min ? code.createdAt : min),
            activeCodes[0].createdAt,
          )
        : null;

    let allDevices;
    try {
      const pageResult = await this.ovenbird.devices.list({ limit: 100 });
      allDevices = pageResult.items;
    } catch (error) {
      mapOvenbirdError(error);
    }

    const visibleDevices: DeviceSummaryDto[] = [];
    for (const dev of allDevices) {
      const ownedPetId = linkedDeviceToPetId.get(dev.deviceId) ?? null;
      const isOwnedByUser = ownedPetId !== null;
      const isAvailableInPairingWindow =
        earliestActiveCodeAt !== null &&
        (dev.createdAt >= earliestActiveCodeAt ||
          (dev.lastSeenAt !== null && dev.lastSeenAt >= earliestActiveCodeAt) ||
          dev.online);

      if (!isOwnedByUser && !isAvailableInPairingWindow) {
        continue;
      }

      if (!isOwnedByUser) {
        const ownerPet = await this.petsRepo.findByDeviceId(dev.deviceId);
        if (ownerPet && ownerPet.ownerId !== userId) {
          continue;
        }
      }

      visibleDevices.push({
        deviceId: dev.deviceId,
        productId: dev.productId,
        uid: dev.uid,
        name: dev.name,
        online: dev.online,
        lastSeenAt: dev.lastSeenAt ? dev.lastSeenAt.toISOString() : null,
        petId: ownedPetId,
        createdAt: dev.createdAt.toISOString(),
        connection: dev.connection,
      });
    }

    const total = visibleDevices.length;
    const start = (page - 1) * limit;
    const sliced = visibleDevices.slice(start, start + limit);
    return buildPaginatedResponse(sliced, total, page, limit);
  }

  async createEmbedToken(userId: string, dto: CreateEmbedTokenDto) {
    let resolvedDeviceIds: string[] = [];

    if (dto.petId) {
      const pet = await this.petsRepo.findByIdAndOwner(dto.petId, userId);
      if (!pet) {
        throw new NotFoundException({
          message: 'Mascota no encontrada',
          code: 'PET_NOT_FOUND',
        });
      }
      if (!pet.deviceId) {
        throw new BadRequestException({
          message: 'La mascota no tiene un collar vinculado',
          code: 'PET_HAS_NO_DEVICE',
        });
      }
      resolvedDeviceIds = [pet.deviceId];
    } else if (dto.deviceId) {
      const pet = await this.petsRepo.findByDeviceId(dto.deviceId);
      if (!pet || pet.ownerId !== userId) {
        throw new ForbiddenException({
          message: 'Dispositivo no encontrado o no pertenece al usuario',
          code: 'FORBIDDEN_DEVICE',
        });
      }
      resolvedDeviceIds = [dto.deviceId];
    } else if (dto.deviceIds && dto.deviceIds.length > 0) {
      const linkedPets = await this.petsRepo.findLinkedByOwner(userId);
      const allowedIds = new Set(
        linkedPets.map((p) => p.deviceId).filter((id): id is string => Boolean(id)),
      );
      for (const id of dto.deviceIds) {
        if (!allowedIds.has(id)) {
          throw new ForbiddenException({
            message: 'Uno o más dispositivos no pertenecen al usuario',
            code: 'FORBIDDEN_DEVICE',
          });
        }
      }
      resolvedDeviceIds = dto.deviceIds.slice(0, 50);
    } else {
      const linkedPets = await this.petsRepo.findLinkedByOwner(userId);
      resolvedDeviceIds = linkedPets
        .map((p) => p.deviceId)
        .filter((id): id is string => Boolean(id))
        .slice(0, 50);

      if (resolvedDeviceIds.length === 0) {
        throw new ConflictException({
          message: 'No hay dispositivos vinculados a tus mascotas',
          code: 'NO_LINKED_DEVICES',
        });
      }
    }

    try {
      const result = await this.ovenbird.embed.createToken({
        deviceIds: resolvedDeviceIds,
        ttlS: dto.ttlS ?? 900,
      });
      return {
        token: result.token,
        expiresAt: result.expiresAt.toISOString(),
        deviceId: resolvedDeviceIds[0],
      };
    } catch (error) {
      mapOvenbirdError(error);
    }
  }
}
