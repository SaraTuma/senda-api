
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';
import { tratarErro } from './plugins/erros';
import { config } from './config';
import { authRoutes } from './modules/auth/auth.routes';
import { familiaRoutes } from './modules/familia/familia.routes';
import { backofficeRoutes } from './modules/backoffice/backoffice.routes';

async function main() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: config.jwtSecret });

  // 1. Configurar geração da especificação OpenAPI
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'Senda API',
        description: 'API de gestão da plataforma Senda',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  // 2. Registar as rotas da aplicação
  await app.register(authRoutes);
  await app.register(familiaRoutes);
  await app.register(backofficeRoutes);

  // 3. Disponibilizar a interface Swagger UI
  await app.register(swaggerUI, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });

  app.setErrorHandler(tratarErro);
  app.get('/saude', async () => ({ ok: true }));
  await app.listen({ port: config.porta, host: '0.0.0.0' });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
