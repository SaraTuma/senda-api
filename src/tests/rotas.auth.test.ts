// Testa as rotas de autenticação e cadastro SEM base de dados: o acesso ao Prisma
// é substituído por uma lista em memória. Verifica a validação, os perfis e os erros.
// Corre com: npx tsx --test src/testes/rotas.auth.test.ts
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import { Prisma } from '@prisma/client';

type U = {
  id: string; nome: string; email: string; palavraPasseHash: string;
  tipo: 'FAMILIA' | 'STAFF'; papelStaff: string | null; ativo: boolean; criadoEm: Date;
};
const utilizadores: U[] = [];

// Base de dados simulada: imita o índice único do email e o CHECK tipo/papel.
const prismaFalso = {
  utilizador: {
    findUnique: async ({ where }: { where: { email?: string; id?: string } }) =>
      utilizadores.find((u) => (where.email !== undefined && u.email === where.email) || (where.id !== undefined && u.id === where.id)) ?? null,
    create: async ({ data }: { data: Omit<U, 'id' | 'ativo' | 'criadoEm'> }) => {
      if (utilizadores.some((u) => u.email === data.email)) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'teste' });
      }
      if ((data.tipo === 'STAFF') !== (data.papelStaff != null)) throw new Error('CHECK ck_staff_tem_papel');
      const u: U = { id: randomUUID(), ativo: true, criadoEm: new Date(), ...data };
      utilizadores.push(u);
      return u;
    },
  },
};

let app: FastifyInstance;

before(async () => {
  const caminhoDb = require.resolve('../db');
  require.cache[caminhoDb] = {
    id: caminhoDb, filename: caminhoDb, loaded: true, exports: { prisma: prismaFalso }, children: [], paths: [],
  } as unknown as NodeJS.Module;
  const { authRoutes } = require('../modules/auth/auth.routes');
  const { tratarErro } = require('../plugins/erros');

  const hash = await bcrypt.hash('senda2026', 4);
  const base = { palavraPasseHash: hash, ativo: true, criadoEm: new Date() };
  utilizadores.push(
    { ...base, id: randomUUID(), nome: 'Administração', email: 'admin@senda.demo', tipo: 'STAFF', papelStaff: 'ADMIN' },
    { ...base, id: randomUUID(), nome: 'Equipa da morgue', email: 'morgue@senda.demo', tipo: 'STAFF', papelStaff: 'MORGUE' },
    { ...base, id: randomUUID(), nome: 'Maria Manuel', email: 'maria.manuel@exemplo.demo', tipo: 'FAMILIA', papelStaff: null },
    { ...base, id: randomUUID(), nome: 'Conta inativa', email: 'inativa@exemplo.demo', tipo: 'FAMILIA', papelStaff: null, ativo: false },
  );

  app = Fastify();
  await app.register(jwt, { secret: 'segredo-de-teste' });
  app.setErrorHandler(tratarErro);
  await app.register(authRoutes);
  await app.ready();
});

const post = (url: string, payload: unknown, token?: string) =>
  app.inject({ method: 'POST', url, payload: payload as object, headers: token ? { authorization: `Bearer ${token}` } : {} });

async function entrar(email: string): Promise<string> {
  const r = await post('/auth/entrar', { email, palavraPasse: 'senda2026' });
  assert.equal(r.statusCode, 200, `entrar ${email}`);
  return r.json().token;
}

const novo = { nome: 'Paulo Manuel', email: 'paulo.manuel@exemplo.demo', palavraPasse: 'senda2026' };

test('registar: cria conta de família, devolve sessão e nunca o hash', async () => {
  const r = await post('/auth/registar', novo);
  assert.equal(r.statusCode, 201);
  const b = r.json();
  assert.equal(b.utilizador.tipo, 'FAMILIA');
  assert.equal(b.utilizador.papel, null);
  assert.ok(b.token.length > 20);
  assert.ok(!JSON.stringify(b).includes('palavraPasseHash') && !JSON.stringify(b).includes('$2'));
  const eu = await app.inject({ method: 'GET', url: '/auth/eu', headers: { authorization: `Bearer ${b.token}` } });
  assert.equal(eu.statusCode, 200);
  assert.equal(eu.json().email, novo.email);
});

test('registar público IGNORA tipo e papel enviados (sem escalada de privilégios)', async () => {
  const r = await post('/auth/registar', { nome: 'Intruso', email: 'intruso@exemplo.demo', palavraPasse: 'senda2026', tipo: 'STAFF', papel: 'ADMIN', papelStaff: 'ADMIN' });
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().utilizador.tipo, 'FAMILIA');
  assert.equal(r.json().utilizador.papel, null);
  assert.equal(utilizadores.find((u) => u.email === 'intruso@exemplo.demo')?.papelStaff, null);
});

test('registar normaliza o email (espaços e maiúsculas) e recusa duplicados', async () => {
  const r = await post('/auth/registar', { nome: 'Ana Cabral', email: '  Ana.Cabral@Exemplo.DEMO ', palavraPasse: 'senda2026' });
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().utilizador.email, 'ana.cabral@exemplo.demo');
  const dup = await post('/auth/registar', { nome: 'Ana Outra', email: 'ANA.CABRAL@exemplo.demo', palavraPasse: 'senda2026' });
  assert.equal(dup.statusCode, 409);
  assert.equal(dup.json().codigo, 'EMAIL_JA_EXISTE');
});

test('registar recusa dados inválidos com DADOS_INVALIDOS (400), nunca 500', async () => {
  const casos: unknown[] = [
    { ...novo, email: 'novo1@x.demo', palavraPasse: 'curta' },
    { ...novo, email: 'novo2@x.demo', palavraPasse: 'a'.repeat(73) },
    { ...novo, email: 'nao-e-email' },
    { nome: 'X', email: 'novo3@x.demo', palavraPasse: 'senda2026' },
    { email: 'novo4@x.demo', palavraPasse: 'senda2026' },
    {},
  ];
  for (const c of casos) {
    const r = await post('/auth/registar', c);
    assert.equal(r.statusCode, 400, JSON.stringify(c));
    assert.equal(r.json().codigo, 'DADOS_INVALIDOS');
  }
  const json = await app.inject({ method: 'POST', url: '/auth/registar', payload: '{isto não é json', headers: { 'content-type': 'application/json' } });
  assert.equal(json.statusCode, 400);
  assert.equal(json.json().codigo, 'DADOS_INVALIDOS');
});

test('entrar: conta criada entra; palavra-passe errada e email inexistente dão a mesma resposta', async () => {
  assert.ok(await entrar(novo.email));
  const errada = await post('/auth/entrar', { email: novo.email, palavraPasse: 'outra-coisa' });
  const inexistente = await post('/auth/entrar', { email: 'ninguem@x.demo', palavraPasse: 'senda2026' });
  const inativa = await post('/auth/entrar', { email: 'inativa@exemplo.demo', palavraPasse: 'senda2026' });
  for (const r of [errada, inexistente, inativa]) {
    assert.equal(r.statusCode, 401);
    assert.equal(r.json().codigo, 'CREDENCIAIS_INVALIDAS');
  }
  assert.equal(errada.json().mensagem, inexistente.json().mensagem);
});

test('/auth/eu: sem token dá 401, com conta inativa dá 401', async () => {
  const sem = await app.inject({ method: 'GET', url: '/auth/eu' });
  assert.equal(sem.statusCode, 401);
  assert.equal(sem.json().codigo, 'SEM_SESSAO');
  const inativa = utilizadores.find((u) => u.email === 'inativa@exemplo.demo')!;
  const token = app.jwt.sign({ sub: inativa.id, tipo: 'FAMILIA' });
  const r = await app.inject({ method: 'GET', url: '/auth/eu', headers: { authorization: `Bearer ${token}` } });
  assert.equal(r.statusCode, 401);
});

test('/auth/utilizadores: só o ADMIN cria contas', async () => {
  const corpo = { nome: 'Equipa da funerária', email: 'funeraria@senda.demo', palavraPasse: 'senda2026', tipo: 'STAFF', papel: 'FUNERARIA' };
  const semToken = await post('/auth/utilizadores', corpo);
  assert.equal(semToken.statusCode, 401);
  assert.equal(semToken.json().codigo, 'SEM_SESSAO');

  const familia = await post('/auth/utilizadores', corpo, await entrar('maria.manuel@exemplo.demo'));
  assert.equal(familia.statusCode, 403);
  assert.equal(familia.json().codigo, 'SEM_PERMISSAO');

  const morgue = await post('/auth/utilizadores', corpo, await entrar('morgue@senda.demo'));
  assert.equal(morgue.statusCode, 403);

  const admin = await post('/auth/utilizadores', corpo, await entrar('admin@senda.demo'));
  assert.equal(admin.statusCode, 201);
  assert.equal(admin.json().tipo, 'STAFF');
  assert.equal(admin.json().papel, 'FUNERARIA');
  assert.ok(!('token' in admin.json()));
  assert.ok(await entrar('funeraria@senda.demo'));
});

test('/auth/utilizadores: STAFF exige papel, FAMILIA não pode ter papel, email duplicado dá 409', async () => {
  const token = await entrar('admin@senda.demo');
  const base = { nome: 'Teste Conta', palavraPasse: 'senda2026' };
  const semPapel = await post('/auth/utilizadores', { ...base, email: 't1@x.demo', tipo: 'STAFF' }, token);
  assert.equal(semPapel.statusCode, 400);
  const familiaComPapel = await post('/auth/utilizadores', { ...base, email: 't2@x.demo', tipo: 'FAMILIA', papel: 'ADMIN' }, token);
  assert.equal(familiaComPapel.statusCode, 400);
  const familiaOk = await post('/auth/utilizadores', { ...base, email: 't3@x.demo', tipo: 'FAMILIA' }, token);
  assert.equal(familiaOk.statusCode, 201);
  assert.equal(familiaOk.json().papel, null);
  const dup = await post('/auth/utilizadores', { ...base, email: 'T3@x.demo', tipo: 'FAMILIA' }, token);
  assert.equal(dup.statusCode, 409);
  assert.equal(dup.json().codigo, 'EMAIL_JA_EXISTE');
});