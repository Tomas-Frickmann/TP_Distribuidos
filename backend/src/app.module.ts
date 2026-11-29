import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { CapabilitiesModule } from './capabilities/capabilities.module.js';
import { LoggerMiddleware } from './common/middleware/logger.middleware.js';
import { DevicesModule } from './devices/devices.module.js';
import { LostPetModule } from './lost-pet/lost-pet.module.js';
import { OvenbirdIntegrationModule } from './ovenbird/ovenbird.module.js';
import { PetsModule } from './pets/pets.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'sqlite',
        database: config.get<string>('DB_PATH') ?? './data/dev.sqlite',
        autoLoadEntities: true,
        synchronize: config.get<string>('DB_SYNCHRONIZE') !== 'false',
      }),
    }),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const jwtSecret = config.get<string>('JWT_SECRET');
        const isProd = config.get<string>('NODE_ENV') === 'production';

        if (isProd && (!jwtSecret || jwtSecret.length < 32)) {
          throw new Error(
            'JWT_SECRET es obligatorio en producción y debe tener al menos 32 caracteres.',
          );
        }

        return {
          accessToken: {
            key: jwtSecret ?? 'dev-insecure-secret-key-min-32-chars!!',
            issuer: config.get<string>('JWT_ISSUER') ?? 'http://localhost:3001',
            audience: config.get<string>('JWT_AUDIENCE') ?? 'collar-iot-web',
            ttl: (config.get<string>('JWT_ACCESS_TTL') ?? '15m') as Duration,
          },
          refreshToken: {
            ttl: (config.get<string>('JWT_REFRESH_TTL') ?? '7d') as Duration,
          },
        };
      },
    }),
    OvenbirdIntegrationModule,
    UsersModule,
    AuthModule,
    PetsModule,
    DevicesModule,
    LostPetModule,
    CapabilitiesModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
