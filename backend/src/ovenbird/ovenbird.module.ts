import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OvenbirdModule as SdkOvenbirdModule } from '@ovenbird/node/nest';

/**
 * Módulo global que configura el SDK oficial @ovenbird/node con variables de entorno.
 * Nunca expone clientSecret al frontend.
 */
@Global()
@Module({
  imports: [
    SdkOvenbirdModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        baseUrl:
          config.get<string>('OVENBIRD_URL') ?? 'https://iotplatform.ovenbirdconsulting.com.ar',
        clientId: config.get<string>('OVENBIRD_CLIENT_ID') ?? '',
        clientSecret: config.get<string>('OVENBIRD_CLIENT_SECRET') ?? '',
      }),
    }),
  ],
  exports: [SdkOvenbirdModule],
})
export class OvenbirdIntegrationModule {}
