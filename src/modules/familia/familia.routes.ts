
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db';
import { ErroNegocio } from '../../erros';
import { exigirFamilia } from '../../plugins/auth';

const paramsProcesso = z.object({
  id: z.string().uuid(),
});

const erroSchema = {
  type: 'object',
  properties: {
    codigo: { type: 'string' },
    mensagem: { type: 'string' },
  },
  required: ['codigo', 'mensagem'],
};

const processoSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    codigo: { type: 'string' },
    nomeFalecido: { type: 'string' },
    estado: { type: 'string' },
    estadoRotulo: { type: 'string' },
    fase: { type: 'string' },
    perfil: { type: 'string' },
  },
  required: [
    'id',
    'codigo',
    'nomeFalecido',
    'estado',
    'estadoRotulo',
    'fase',
    'perfil',
  ],
};

export async function familiaRoutes(app: FastifyInstance) {

  // GET /familia/processos
  app.get('/familia/processos', {
    preHandler: exigirFamilia,
    schema: {
      tags: ['Família'],
      summary: 'Listar processos da família',
      description: 'Devolve os processos em que o utilizador autenticado participa, incluindo o seu perfil em cada processo.',
      security: [{ bearerAuth: [] }],
      response: {
        200: {
          type: 'array',
          items: processoSchema,
        },
        401: erroSchema,
        500: erroSchema,
      },
    },
  }, async (req) => {
    return prisma.$queryRaw`
      SELECT
        p.id,
        p.codigo,
        p.nome_falecido AS "nomeFalecido",
        p.estado,
        e.rotulo AS "estadoRotulo",
        e.fase,
        pa.perfil
      FROM core.participante pa
      JOIN core.processo p ON p.id = pa.processo_id
      JOIN core.estado e ON e.codigo = p.estado
      WHERE pa.utilizador_id = ${req.user.sub}::uuid
      ORDER BY p.criado_em DESC
    `;
  });

  // GET /familia/processos/:id
  app.get('/familia/processos/:id', {
    preHandler: exigirFamilia,
    schema: {
      tags: ['Família'],
      summary: 'Consultar detalhes de um processo',
      description: 'Devolve o painel de um processo, incluindo o cabeçalho, histórico de eventos e documentos. Apenas o utilizador participante pode consultar.',
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Identificador único do processo.',
            examples: ['550e8400-e29b-41d4-a716-446655440000'],
          },
        },
        required: ['id'],
      },
      response: {
        200: {
          type: 'object',
          properties: {
            ...processoSchema.properties,
            eventos: {
              type: 'array',
              description: 'Histórico de eventos do processo.',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  tipo: { type: 'string' },
                  estado: { type: 'string' },
                  descricao: { type: 'string' },
                  data: {
                    type: 'string',
                    format: 'date-time',
                  },
                },
                required: ['id', 'tipo', 'estado', 'descricao', 'data'],
              },
            },
            documentos: {
              type: 'array',
              description: 'Lista de documentos associados ao processo.',
              items: {
                type: 'object',
                properties: {
                  tipo: { type: 'string' },
                  estado: { type: 'string' },
                },
                required: ['tipo', 'estado'],
              },
            },
          },
          required: [
            'id',
            'codigo',
            'nomeFalecido',
            'estado',
            'estadoRotulo',
            'fase',
            'perfil',
            'eventos',
            'documentos',
          ],
        },
        400: erroSchema,
        401: erroSchema,
        404: erroSchema,
        500: erroSchema,
      },
    },
  }, async (req) => {
    const { id } = paramsProcesso.parse(req.params);

    const cabecalho = await prisma.$queryRaw<
      {
        id: string;
        codigo: string;
        nomeFalecido: string;
        estado: string;
        estadoRotulo: string;
        fase: string;
        perfil: string;
      }[]
    >`
      SELECT
        p.id,
        p.codigo,
        p.nome_falecido AS "nomeFalecido",
        p.estado,
        e.rotulo AS "estadoRotulo",
        e.fase,
        pa.perfil
      FROM core.participante pa
      JOIN core.processo p ON p.id = pa.processo_id
      JOIN core.estado e ON e.codigo = p.estado
      WHERE pa.processo_id = ${id}::uuid
        AND pa.utilizador_id = ${req.user.sub}::uuid
    `;

    if (cabecalho.length === 0) {
      throw new ErroNegocio(
        'PROCESSO_NAO_ENCONTRADO',
        'Este processo não existe ou não está associado à sua conta.',
        404,
      );
    }

    const eventos = await prisma.$queryRaw`
      SELECT
        id::text AS id,
        tipo,
        estado_destino AS "estado",
        descricao,
        criado_em AS "data"
      FROM core.evento
      WHERE processo_id = ${id}::uuid
      ORDER BY id
    `;

    const documentos = await prisma.$queryRaw`
      SELECT tipo, estado
      FROM core.documento
      WHERE processo_id = ${id}::uuid
      ORDER BY tipo
    `;

    return {
      ...cabecalho[0],
      eventos,
      documentos,
    };
  });
}
