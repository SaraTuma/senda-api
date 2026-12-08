
import { FastifyInstance } from 'fastify';
import { prisma } from '../../db';
import { exigirStaff } from '../../plugins/auth';

export async function backofficeRoutes(app: FastifyInstance) {

  // GET /backoffice/processos
  app.get('/backoffice/processos', {
    preHandler: exigirStaff(),
    schema: {
      tags: ['Backoffice'],
      summary: 'Listar processos',
      description: 'Devolve todos os processos registados na plataforma. Acesso exclusivo aos utilizadores STAFF.',
      security: [{ bearerAuth: [] }],
      response: {
        200: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                format: 'uuid',
                description: 'Identificador único do processo.',
              },
              codigo: {
                type: 'string',
                description: 'Código de identificação do processo.',
              },
              nomeFalecido: {
                type: 'string',
                description: 'Nome da pessoa falecida.',
              },
              estado: {
                type: 'string',
                description: 'Código do estado atual do processo.',
              },
              estadoRotulo: {
                type: 'string',
                description: 'Designação legível do estado.',
              },
              fase: {
                type: 'string',
                description: 'Fase atual do processo.',
              },
              atualizadoEm: {
                type: 'string',
                format: 'date-time',
                description: 'Data da última atualização.',
              },
            },
            required: [
              'id',
              'codigo',
              'nomeFalecido',
              'estado',
              'estadoRotulo',
              'fase',
              'atualizadoEm',
            ],
          },
        },
        401: {
          type: 'object',
          properties: {
            codigo: { type: 'string' },
            mensagem: { type: 'string' },
          },
          required: ['codigo', 'mensagem'],
        },
        500: {
          type: 'object',
          properties: {
            codigo: { type: 'string' },
            mensagem: { type: 'string' },
          },
          required: ['codigo', 'mensagem'],
        },
      },
    },
  }, async () => {
    return prisma.$queryRaw`
      SELECT
        p.id,
        p.codigo,
        p.nome_falecido AS "nomeFalecido",
        p.estado,
        e.rotulo AS "estadoRotulo",
        e.fase,
        p.atualizado_em AS "atualizadoEm"
      FROM core.processo p
      JOIN core.estado e ON e.codigo = p.estado
      ORDER BY p.atualizado_em DESC
    `;
  });
}
