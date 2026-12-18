import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types';
import { configureApp } from '../../src/app.setup';

/**
 * configureApp() on a small app with one route, so the shared HTTP pipeline
 * (helmet, CORS from CORS_ORIGINS, ValidationPipe, error filter, response
 * wrapper) is checked without a database.
 */
class EchoDto {
  @IsString()
  name!: string;
}

@Controller('probe')
class ProbeController {
  @Get()
  get() {
    return { ok: true };
  }

  @Post()
  post(@Body() dto: EchoDto) {
    return dto;
  }
}

async function boot(
  corsOrigins: string | undefined,
): Promise<INestApplication> {
  const previous = process.env.CORS_ORIGINS;
  if (corsOrigins === undefined) delete process.env.CORS_ORIGINS;
  else process.env.CORS_ORIGINS = corsOrigins;
  try {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    return app;
  } finally {
    if (previous === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = previous;
  }
}

const http = (app: INestApplication) => request(app.getHttpServer() as App);

describe('configureApp', () => {
  describe('CORS origins from CORS_ORIGINS', () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await boot(' https://hr.example.test , ,http://localhost:5173,');
    });
    afterAll(() => app.close());

    it.each(['https://hr.example.test', 'http://localhost:5173'])(
      'allows %s with credentials, after trimming the list',
      async (origin) => {
        const res = await http(app).get('/probe').set('Origin', origin);
        expect(res.headers['access-control-allow-origin']).toBe(origin);
        expect(res.headers['access-control-allow-credentials']).toBe('true');
      },
    );

    it('gives no CORS header to an origin that is not listed', async () => {
      const res = await http(app)
        .get('/probe')
        .set('Origin', 'https://evil.example.test');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('answers a preflight from an unlisted origin without allowing it', async () => {
      const res = await http(app)
        .options('/probe')
        .set('Origin', 'https://evil.example.test')
        .set('Access-Control-Request-Method', 'POST');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('does not treat an empty entry as "any origin"', async () => {
      const res = await http(app).get('/probe').set('Origin', 'null');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('defaults', () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await boot(undefined);
    });
    afterAll(() => app.close());

    it('allows only the local frontend when CORS_ORIGINS is not set', async () => {
      const local = await http(app)
        .get('/probe')
        .set('Origin', 'http://localhost:5173');
      expect(local.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      const other = await http(app)
        .get('/probe')
        .set('Origin', 'http://localhost:3000');
      expect(other.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('sends the helmet security headers and hides the framework', async () => {
      const res = await http(app).get('/probe');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['content-security-policy']).toContain(
        "default-src 'self'",
      );
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('wraps a success in { success, data, timestamp }', async () => {
      const res = await http(app).get('/probe').expect(200);
      expect(res.body).toEqual({
        success: true,
        data: { ok: true },
        timestamp: expect.any(String) as unknown,
      });
    });

    it('refuses unknown body fields with a 400 in the error shape', async () => {
      const res = await http(app)
        .post('/probe')
        .send({ name: 'Lina', role: 'hr_admin' })
        .expect(400);
      expect(res.body).toMatchObject({
        statusCode: 400,
        path: '/probe',
      });
      expect(
        JSON.stringify((res.body as { message: unknown }).message),
      ).toContain('property role should not exist');
    });

    it('refuses a body of the wrong type', async () => {
      await http(app).post('/probe').send({ name: 42 }).expect(400);
    });
  });
});
