// Dados FALSOS para desenvolvimento e demonstração. Nunca usar com dados reais.
// Palavra-passe de todas as contas: senda2026. Corre com: npx prisma db seed
// Apaga os dados existentes e volta a criá-los (só desenvolvimento).
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const diasAtras = (d: number, horas = 0) => new Date(Date.now() - d * 86_400_000 + horas * 3_600_000);

const ID = {
  maria: '10000000-0000-4000-8000-000000000001',
  paulo: '10000000-0000-4000-8000-000000000002',
  ana: '10000000-0000-4000-8000-000000000003',
  morgue: '20000000-0000-4000-8000-000000000001',
  funeraria: '20000000-0000-4000-8000-000000000002',
  cemiterio: '20000000-0000-4000-8000-000000000003',
  admin: '20000000-0000-4000-8000-000000000004',
  processo184: '30000000-0000-4000-8000-000000000184',
};

async function main() {
  // Limpar (ordem inversa das dependências)
  await prisma.notificacao.deleteMany();
  await prisma.evento.deleteMany();
  await prisma.documento.deleteMany();
  await prisma.agendamento.deleteMany();
  await prisma.bloqueioFase.deleteMany();
  await prisma.participante.deleteMany();
  await prisma.processo.deleteMany();
  await prisma.utilizador.deleteMany();
  await prisma.registoCorpo.deleteMany();
  await prisma.servico.deleteMany();
  await prisma.sepultura.deleteMany();

  const hash = await bcrypt.hash('senda2026', 10);

  await prisma.utilizador.createMany({
    data: [
      { id: ID.maria, nome: 'Maria Manuel', email: 'maria.manuel@exemplo.demo', palavraPasseHash: hash, tipo: 'FAMILIA' },
      { id: ID.paulo, nome: 'Paulo Manuel', email: 'paulo.manuel@exemplo.demo', palavraPasseHash: hash, tipo: 'FAMILIA' },
      { id: ID.ana, nome: 'Ana Cabral', email: 'ana.cabral@exemplo.demo', palavraPasseHash: hash, tipo: 'FAMILIA' },
      { id: ID.morgue, nome: 'Equipa da morgue', email: 'morgue@senda.demo', palavraPasseHash: hash, tipo: 'STAFF', papelStaff: 'MORGUE' },
      { id: ID.funeraria, nome: 'Equipa da funerária', email: 'funeraria@senda.demo', palavraPasseHash: hash, tipo: 'STAFF', papelStaff: 'FUNERARIA' },
      { id: ID.cemiterio, nome: 'Equipa do cemitério', email: 'cemiterio@senda.demo', palavraPasseHash: hash, tipo: 'STAFF', papelStaff: 'CEMITERIO' },
      { id: ID.admin, nome: 'Administração', email: 'admin@senda.demo', palavraPasseHash: hash, tipo: 'STAFF', papelStaff: 'ADMIN' },
    ],
  });

  // Processo estrela: FUN-2026-000184, estado DOCUMENTACAO_VALIDADA
  await prisma.processo.create({
    data: {
      id: ID.processo184,
      numero: 184,
      nomeFalecido: 'João Manuel dos Santos',
      dataObito: diasAtras(6),
      estado: 'DOCUMENTACAO_VALIDADA',
      criadoEm: diasAtras(6),
      atualizadoEm: diasAtras(1),
      participantes: {
        create: [
          { utilizadorId: ID.maria, perfil: 'DONO' },
          { utilizadorId: ID.paulo, perfil: 'GESTOR' },
          { utilizadorId: ID.ana, perfil: 'FAMILIAR' },
        ],
      },
    },
  });
  // A numeração automática continua depois do 184.
  await prisma.$queryRaw`SELECT setval(pg_get_serial_sequence('core.processo', 'numero'), 184)`;

  const base = { processoId: ID.processo184 };
  await prisma.evento.createMany({
    data: [
      { ...base, tipo: 'CRIACAO', estadoDestino: 'PROCESSO_CRIADO', atorId: ID.maria, papelAtor: 'DONO', descricao: 'Processo criado', criadoEm: diasAtras(6) },
      { ...base, tipo: 'TRANSICAO', estadoOrigem: 'PROCESSO_CRIADO', estadoDestino: 'OBITO_REGISTADO', atorId: ID.morgue, papelAtor: 'MORGUE', descricao: 'Óbito registado', criadoEm: diasAtras(6, 1) },
      { ...base, tipo: 'TRANSICAO', estadoOrigem: 'OBITO_REGISTADO', estadoDestino: 'CORPO_RECEBIDO', atorId: ID.morgue, papelAtor: 'MORGUE', descricao: 'Corpo recebido', criadoEm: diasAtras(5) },
      { ...base, tipo: 'TRANSICAO', estadoOrigem: 'CORPO_RECEBIDO', estadoDestino: 'DOCUMENTACAO_EM_VALIDACAO', atorId: ID.morgue, papelAtor: 'MORGUE', descricao: 'Documentação em validação', criadoEm: diasAtras(4) },
      { ...base, tipo: 'TRANSICAO', estadoOrigem: 'DOCUMENTACAO_EM_VALIDACAO', estadoDestino: 'DOCUMENTACAO_VALIDADA', atorId: ID.morgue, papelAtor: 'MORGUE', descricao: 'Documentação validada', criadoEm: diasAtras(1) },
    ],
  });

  await prisma.documento.createMany({
    data: (['CERTIDAO_OBITO', 'BI_FALECIDO', 'BI_RESPONSAVEL', 'DECLARACAO_MEDICA'] as const).map((tipo) => ({
      ...base, tipo, estado: 'VALIDADO' as const, atualizadoEm: diasAtras(1),
    })),
  });

  const avisos = [
    { titulo: 'Processo criado', mensagem: 'O processo FUN-2026-000184 foi criado. Pode acompanhar cada passo nesta aplicação.', lida: true, quando: diasAtras(6) },
    { titulo: 'Processo atualizado', mensagem: 'O processo FUN-2026-000184 passou para: Corpo recebido.', lida: true, quando: diasAtras(5) },
    { titulo: 'Processo atualizado', mensagem: 'O processo FUN-2026-000184 passou para: Documentação validada.', lida: false, quando: diasAtras(1) },
  ];
  await prisma.notificacao.createMany({
    data: [ID.maria, ID.paulo, ID.ana].flatMap((utilizadorId) =>
      avisos.map((n) => ({
        ...base, utilizadorId, titulo: n.titulo, mensagem: n.mensagem, criadoEm: n.quando, lidaEm: n.lida ? diasAtras(3) : null,
      }))),
  });

  await prisma.registoCorpo.create({ data: { ...base, camara: 'Câmara 3', entradaEm: diasAtras(5) } });

  await prisma.sepultura.createMany({
    data: [
      { codigo: 'A-01-001', setor: 'Setor A', estado: 'OCUPADA', nomeSepultado: 'Augusto Ndala Ferreira', dataSepultamento: diasAtras(240) },
      { codigo: 'A-01-002', setor: 'Setor A', estado: 'OCUPADA', nomeSepultado: 'Isabel Sanjila Tavares', dataSepultamento: diasAtras(95) },
      { codigo: 'A-01-003', setor: 'Setor A' },
      { codigo: 'A-01-004', setor: 'Setor A' },
      { codigo: 'B-02-001', setor: 'Setor B' },
      { codigo: 'B-02-002', setor: 'Setor B' },
    ],
  });

  console.log('Dados de demonstração criados.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());