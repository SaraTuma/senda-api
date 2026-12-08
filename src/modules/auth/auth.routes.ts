import { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../db';
import { ErroNegocio } from '../../erros';
import { autenticar, exigirStaff } from '../../plugins/auth';
import { criarUtilizador } from './utilizador.service';

// ---------------------------------------------------------------- validação (zod)
// O email limpa-se (espaços, maiúsculas) ANTES de validar: os teclados dos
// telemóveis costumam acrescentar um espaço no fim e isso não deve dar erro.
const email = z.string().trim().toLowerCase().pipe(z.email());

// Sem regras de complexidade (utilizadores em luto, muitos idosos). O limite de
// 72 bytes existe porque o bcrypt ignora o que passa disso.
const palavraPasseNova = z
  .string()
  .min(8)
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 72);

const corpoEntrar = z.object({ email, palavraPasse: z.string().min(1) });

const corpoRegistar = z.object({
  nome: z.string().trim().min(2).max(120),
  email,
  palavraPasse: palavraPasseNova,
});

// Só a administração usa esta. O tipo e o papel NUNCA vêm do registo público.
const corpoNovoUtilizador = corpoRegistar
  .extend({
    tipo: z.enum(['FAMILIA', 'STAFF']),
    papel: z.enum(['MORGUE', 'FUNERARIA', 'CEMITERIO', 'ADMIN']).optional(),
  })
  .refine((d) => (d.tipo === 'STAFF') === (d.papel !== undefined));

// ---------------------------------------------------------------- documentação (schemas JSON)
const erroSchema = {
  type: 'object',
  properties: {
    codigo: { type: 'string' },
    mensagem: { type: 'string' },
  },
  required: ['codigo', 'mensagem'],
};

const utilizadorSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    nome: { type: 'string' },
    email: { type: 'string', format: 'email' },
    tipo: { type: 'string', enum: ['FAMILIA', 'STAFF'] },
    papel: { type: 'string', nullable: true },
  },
  required: ['id', 'nome', 'email', 'tipo', 'papel'],
};

const sessaoSchema = {
  type: 'object',
  properties: {
    token: { type: 'string', description: 'Token JWT para autenticação.' },
    utilizador: utilizadorSchema,
  },
  required: ['token', 'utilizador'],
};

// Nota: nos corpos não se usa `format: 'email'`. O Fastify validaria o email
// antes do zod e recusaria o espaço no fim. A limpeza e a validação ficam no zod.
const campoEmail = { type: 'string', description: 'Email da conta.', examples: ['utilizador@email.com'] };

function apresentar(u: { id: string; nome: string; email: string; tipo: 'FAMILIA' | 'STAFF'; papelStaff: string | null }) {
  return { id: u.id, nome: u.nome, email: u.email, tipo: u.tipo, papel: u.papelStaff };
}

export async function authRoutes(app: FastifyInstance) {
  const emitirSessao = (u: Parameters<typeof apresentar>[0]) => ({
    token: app.jwt.sign(
      { sub: u.id, tipo: u.tipo, papel: u.papelStaff ?? undefined },
      { expiresIn: '8h' },
    ),
    utilizador: apresentar(u),
  });

  // POST /auth/entrar
  app.post('/auth/entrar', {
    schema: {
      tags: ['Autenticação'],
      summary: 'Iniciar sessão',
      description: 'Autentica um utilizador através do email e palavra-passe e devolve um token JWT.',
      body: {
        type: 'object',
        required: ['email', 'palavraPasse'],
        properties: {
          email: campoEmail,
          palavraPasse: { type: 'string', minLength: 1, description: 'Palavra-passe da conta.', examples: ['MinhaPalavra123'] },
        },
      },
      response: { 200: sessaoSchema, 400: erroSchema, 401: erroSchema, 500: erroSchema },
    },
  }, async (req) => {
    const { email, palavraPasse } = corpoEntrar.parse(req.body);

    const u = await prisma.utilizador.findUnique({ where: { email } });
    if (!u || !u.ativo || !(await bcrypt.compare(palavraPasse, u.palavraPasseHash))) {
      throw new ErroNegocio('CREDENCIAIS_INVALIDAS');
    }
    return emitirSessao(u);
  });

  // POST /auth/registar  (público: cria SEMPRE uma conta de família)
  app.post('/auth/registar', {
    schema: {
      tags: ['Autenticação'],
      summary: 'Criar conta de família',
      description:
        'Cria uma conta de família e inicia sessão. O tipo e o papel não se escolhem aqui: ' +
        'esta rota só cria contas de família. As contas de staff são criadas pela administração.',
      body: {
        type: 'object',
        required: ['nome', 'email', 'palavraPasse'],
        properties: {
          nome: { type: 'string', minLength: 2, maxLength: 120, description: 'Nome da pessoa.', examples: ['Maria Manuel'] },
          email: campoEmail,
          palavraPasse: { type: 'string', minLength: 8, description: 'Pelo menos 8 caracteres.', examples: ['MinhaPalavra123'] },
        },
      },
      response: { 201: sessaoSchema, 400: erroSchema, 409: erroSchema, 500: erroSchema },
    },
  }, async (req, reply) => {
    const d = corpoRegistar.parse(req.body);
    const u = await criarUtilizador({ nome: d.nome, email: d.email, palavraPasse: d.palavraPasse, tipo: 'FAMILIA' });
    return reply.status(201).send(emitirSessao(u));
  });

  // POST /auth/utilizadores  (só ADMIN: cria contas de staff ou de família)
  app.post('/auth/utilizadores', {
    preHandler: exigirStaff('ADMIN'),
    schema: {
      tags: ['Autenticação'],
      summary: 'Criar utilizador (administração)',
      description:
        'Só para a administração. Cria uma conta de staff (com papel) ou de família (sem papel). ' +
        'Não inicia sessão: devolve apenas os dados da conta criada.',
      security: [{ bearerAuth: [] }],
      body: {
        type: 'object',
        required: ['nome', 'email', 'palavraPasse', 'tipo'],
        properties: {
          nome: { type: 'string', minLength: 2, maxLength: 120 },
          email: campoEmail,
          palavraPasse: { type: 'string', minLength: 8 },
          tipo: { type: 'string', enum: ['FAMILIA', 'STAFF'] },
          papel: {
            type: 'string',
            enum: ['MORGUE', 'FUNERARIA', 'CEMITERIO', 'ADMIN'],
            description: 'Obrigatório para STAFF. Não se envia para FAMILIA.',
          },
        },
      },
      response: { 201: utilizadorSchema, 400: erroSchema, 401: erroSchema, 403: erroSchema, 409: erroSchema, 500: erroSchema },
    },
  }, async (req, reply) => {
    const d = corpoNovoUtilizador.parse(req.body);
    const u = await criarUtilizador({
      nome: d.nome, email: d.email, palavraPasse: d.palavraPasse, tipo: d.tipo, papel: d.papel,
    });
    return reply.status(201).send(apresentar(u));
  });

  // GET /auth/eu
  app.get('/auth/eu', {
    preHandler: autenticar,
    schema: {
      tags: ['Autenticação'],
      summary: 'Consultar utilizador autenticado',
      description: 'Devolve os dados do utilizador associado ao token JWT enviado.',
      security: [{ bearerAuth: [] }],
      response: { 200: utilizadorSchema, 401: erroSchema, 500: erroSchema },
    },
  }, async (req) => {
    const u = await prisma.utilizador.findUnique({ where: { id: req.user.sub } });
    if (!u || !u.ativo) throw new ErroNegocio('SEM_SESSAO');
    return apresentar(u);
  });
}