process.env.DB_PATH = ':memory:';
process.env.DB_SYNCHRONIZE = 'true';
process.env.JWT_SECRET = 'e2e-test-secret-key-min-32-characters!!';
process.env.JWT_ISSUER = 'http://localhost:3001';
process.env.JWT_AUDIENCE = 'collar-iot-web';
process.env.PUBLIC_APP_URL = 'http://localhost:3000';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OvenbirdService } from '@ovenbird/node/nest';
import { jest } from '@jest/globals';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { ProblemDetailsExceptionFilter } from '../src/common/filters/problem-details.filter.js';

describe('API REST E2E (Supertest + SQLite en memoria)', () => {
  let app: INestApplication;

  const ovenbirdMock = {
    getDeviceStatus: jest.fn(async () => ({
      deviceId: 'OB-TEST-1',
      online: true,
      lastSeenAt: new Date().toISOString(),
      dps: {
        location: { value: { lat: -34.6037, lon: -58.3816, fix: '3d' }, ts: new Date().toISOString() },
        battery_pct: { value: 92, ts: new Date().toISOString() },
      },
    })),
    sendCommand: jest.fn(async () => ({ ok: true })),
    createEmbedToken: jest.fn(async () => ({
      token: 'mock-embed-token',
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    })),
    createPairingCode: jest.fn(async () => ({
      code: 'ABC123',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    })),
    listDevices: jest.fn(async () => []),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(OvenbirdService)
      .useValue(ovenbirdMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: false,
        transform: true,
      }),
    );
    app.useGlobalFilters(new ProblemDetailsExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/capabilities expone variante lost-pet sin autenticación', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/capabilities')
      .expect(200);

    expect(res.body.apiVersion).toBe('1');
    expect(res.body.variants).toContain('lost-pet');
  });

  it('rechaza acceso sin JWT a rutas protegidas con RFC 9457 (401)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pets')
      .expect(401);

    expect(res.body.status).toBe(401);
  });

  it('ejecuta flujo completo: register -> refresh -> CRUD paginado -> lost-pet -> avistamiento -> revocación', async () => {
    // 1. Register
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'blue-owner@example.com',
        password: 'Password123!',
        name: 'Tomas',
        phone: '+5491155550000',
      })
      .expect(201);

    expect(regRes.body.accessToken).toBeDefined();
    expect(regRes.body.refreshToken).toBeDefined();
    const initialRefresh = regRes.body.refreshToken as string;

    // 2. Refresh token rotation
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh })
      .expect(200);

    const accessToken = refreshRes.body.accessToken as string;
    expect(accessToken).toBeDefined();

    // 3. Reuso de refresh token anterior debe fallar con 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh })
      .expect(401);

    // 4. Validación DTO (falta species -> 400)
    await request(app.getHttpServer())
      .post('/api/v1/pets')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Blue' })
      .expect(400);

    // 5. Crear mascota válida
    const createPetRes = await request(app.getHttpServer())
      .post('/api/v1/pets')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Blue', species: 'dog', breed: 'Mestizo' })
      .expect(201);

    const petId = createPetRes.body.id as string;
    expect(createPetRes.body.name).toBe('Blue');
    expect(createPetRes.body.isLost).toBe(false);

    // 6. Listado paginado { data, meta }
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/pets?page=1&limit=10')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta).toMatchObject({ page: 1, limit: 10, total: 1 });

    // 7. Declarar mascota perdida -> genera publicToken
    const lostRes = await request(app.getHttpServer())
      .post(`/api/v1/pets/${petId}/lost`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const publicToken = lostRes.body.publicToken as string;
    expect(publicToken).toBeTruthy();

    // 8. Vista pública sin autenticación
    const publicRes = await request(app.getHttpServer())
      .get(`/api/v1/public/lost-pet/${publicToken}`)
      .expect(200);

    expect(publicRes.body.pet.name).toBe('Blue');
    expect(publicRes.body.ownerName).toBe('Tomas');
    expect(publicRes.body.contactPhone).toBe('+5491155550000');

    // 9. Reportar avistamiento público sin cuenta
    const sightingRes = await request(app.getHttpServer())
      .post(`/api/v1/public/lost-pet/${publicToken}/sightings`)
      .send({
        lat: -34.603722,
        lon: -58.381592,
        note: 'Vista en la plaza',
        reporterName: 'Ana',
      })
      .expect(201);

    expect(sightingRes.body.reporterName).toBe('Ana');

    // 10. Marcar como encontrada -> revoca token público
    await request(app.getHttpServer())
      .delete(`/api/v1/pets/${petId}/lost`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    // 11. Token revocado devuelve 404
    await request(app.getHttpServer())
      .get(`/api/v1/public/lost-pet/${publicToken}`)
      .expect(404);
  });

  it('protege POST /api/v1/public/lost-pet/:token/sightings con rate limit por IP y bloqueo de duplicados', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'rate-limit-owner@example.com',
        password: 'Password123!',
        name: 'Lucia',
        phone: '+5491199998888',
      })
      .expect(201);

    const accessToken = regRes.body.accessToken as string;
    const petRes = await request(app.getHttpServer())
      .post('/api/v1/pets')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Milo', species: 'dog' })
      .expect(201);

    const lostRes = await request(app.getHttpServer())
      .post(`/api/v1/pets/${petRes.body.id}/lost`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ shareContactPhone: false })
      .expect(200);

    const publicToken = lostRes.body.publicToken as string;
    expect(lostRes.body.shareContactPhone).toBe(false);

    const publicHiddenRes = await request(app.getHttpServer())
      .get(`/api/v1/public/lost-pet/${publicToken}`)
      .expect(200);

    expect(publicHiddenRes.body.contactPhone).toBeUndefined();

    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/v1/public/lost-pet/${publicToken}/sightings`)
        .set('X-Forwarded-For', '203.0.113.10')
        .send({
          lat: -34.6 + i * 0.01,
          lon: -58.38 + i * 0.01,
          note: `Avistamiento ${i + 1}`,
        })
        .expect(201);
    }

    const throttledRes = await request(app.getHttpServer())
      .post(`/api/v1/public/lost-pet/${publicToken}/sightings`)
      .set('X-Forwarded-For', '203.0.113.10')
      .send({
        lat: -34.7,
        lon: -58.48,
      })
      .expect(429);

    expect(throttledRes.body.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(throttledRes.headers['retry-after']).toBeDefined();

    const duplicateRes = await request(app.getHttpServer())
      .post(`/api/v1/public/lost-pet/${publicToken}/sightings`)
      .set('X-Forwarded-For', '203.0.113.11')
      .send({
        lat: -34.56,
        lon: -58.34,
      })
      .expect(409);

    expect(duplicateRes.body.code).toBe('DUPLICATE_SIGHTING');
  });
});
