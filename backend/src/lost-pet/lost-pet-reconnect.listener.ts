import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OvenbirdService } from '@ovenbird/node/nest';
import { LostPetService } from './lost-pet.service.js';

/**
 * Escucha eventos SSE de Ovenbird Cloud (device.online) para reenviar automáticamente
 * el comando de rastreo intensivo (5s + find_me) cuando el collar de una mascota perdida
 * vuelve a entrar en rango LoRa/BLE.
 */
@Injectable()
export class LostPetReconnectListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LostPetReconnectListener.name);
  private subscription: { close: () => void } | null = null;

  constructor(
    private readonly ovenbird: OvenbirdService,
    private readonly lostPetService: LostPetService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const clientId = this.config.get<string>('OVENBIRD_CLIENT_ID');
    const clientSecret = this.config.get<string>('OVENBIRD_CLIENT_SECRET');
    if (
      !clientId ||
      !clientSecret ||
      typeof this.ovenbird.events?.subscribe !== 'function'
    ) {
      return;
    }

    this.subscription = this.ovenbird.events.subscribe({
      types: ['device.online'],
      onEvent: (event) => {
        if (event.type === 'device.online') {
          void this.lostPetService.handleDeviceOnline(event.data.deviceId);
        }
      },
      onError: (err) => {
        this.logger.warn(`SSE Ovenbird reconnect listener error: ${err.message}`);
      },
    });
  }

  onModuleDestroy(): void {
    this.subscription?.close();
    this.subscription = null;
  }
}
