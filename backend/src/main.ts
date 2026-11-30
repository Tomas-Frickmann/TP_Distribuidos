import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ProblemDetailsExceptionFilter } from './common/filters/problem-details.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', 1);
  app.setGlobalPrefix('api/v1');
  app.enableCors();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  );

  app.useGlobalFilters(new ProblemDetailsExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Collar IoT - Grupo 7 (Mascota Perdida)')
    .setDescription(
      'API REST interoperable Front-Back con Ovenbird Cloud, autenticación JWT con rotación y variante Mascota Perdida.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`Backend escuchando en http://localhost:${port}/api/v1`);
  console.log(`Swagger UI disponible en http://localhost:${port}/api/docs`);
}

void bootstrap();
