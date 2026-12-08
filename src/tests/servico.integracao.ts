// Teste de integração do serviço do processo, contra uma base de dados real.
// Corre com: npx tsx src/testes/servico.integracao.ts
// Cria processos novos (não mexe no processo 184). Precisa de `npx prisma db seed` feito antes.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { prisma } from '../db';
import { ErroNegocio, CodigoErro } from '../erros';
import { alterarBloqueioFase, criarProcesso, transitarEstado } from '../modules/processo/processo.service';

const MARIA = '10000000-0000-4000-8000-000000000001';
const PAULO = '10000000-0000-4000-8000-000000000002';
const MORGUE = '20000000-0000-4000-8000-000000000001';
const FUN = '20000000-0000-4000-8000-000000000002';
const ADMIN = '20000000-0000-4000-8000-000000000004';

async function esperaErro(fn: () => Promise<unknown>, codigo: CodigoErro, nome: string) {
  try {
    await fn();
  } catch (e) {
    assert.ok(e instanceof ErroNegocio, `${nome}: erro inesperado ${String(e)}`);
    assert.equal(e.codigo, codigo, `${nome}: veio ${e.codigo}`);
    console.log(`  ok  ${nome}`);
    return;
  }
  assert.fail(`${nome}: devia falhar com ${codigo}`);
}
const ok = (nome: string) => console.log(`  ok  ${nome}`);

async function estadoDe(id: string) {
  return (await prisma.processo.findUniqueOrThrow({ where: { id } })).estado;
}

async function main() {
  // 1. Criar
  const { id, codigo } = await criarProcesso({ nomeFalecido: 'Falecido de teste', donoId: MARIA, atorId: MORGUE });
  assert.match(codigo, /^FUN-\d{4}-\d{6}$/);
  await prisma.participante.create({ data: { processoId: id, utilizadorId: PAULO, perfil: 'GESTOR' } });
  assert.equal(await prisma.evento.count({ where: { processoId: id, tipo: 'CRIACAO' } }), 1);
  assert.equal(await prisma.notificacao.count({ where: { processoId: id } }), 1);
  ok('criar processo: código, Responsável, evento e notificação');

  // 2. Caminho feliz, com evento e notificações para os 2 participantes
  await transitarEstado({ processoId: id, destino: 'OBITO_REGISTADO', papel: 'MORGUE', atorId: MORGUE });
  assert.equal(await estadoDe(id), 'OBITO_REGISTADO');
  assert.equal(await prisma.evento.count({ where: { processoId: id, tipo: 'TRANSICAO' } }), 1);
  assert.equal(await prisma.notificacao.count({ where: { processoId: id, titulo: 'Processo atualizado' } }), 2);
  ok('transição da morgue: estado, evento e 2 notificações');

  // 3. Papel errado e salto
  await esperaErro(() => transitarEstado({ processoId: id, destino: 'CORPO_RECEBIDO', papel: 'FUNERARIA', atorId: FUN }), 'TRANSICAO_NAO_PERMITIDA', 'funerária não avança a morgue');
  await esperaErro(() => transitarEstado({ processoId: id, destino: 'SEPULTADO', papel: 'MORGUE', atorId: MORGUE }), 'TRANSICAO_NAO_PERMITIDA', 'não se saltam estados');

  // 4. Só o Responsável bloqueia e cancela
  await esperaErro(() => alterarBloqueioFase({ processoId: id, fase: 'MORGUE', bloquear: true, atorId: PAULO }), 'SEM_PERMISSAO', 'Gestor não bloqueia');
  await esperaErro(() => transitarEstado({ processoId: id, destino: 'CANCELADO', papel: 'DONO', atorId: PAULO }), 'SEM_PERMISSAO', 'Gestor não cancela');

  // 5. Bloqueio por fase
  await alterarBloqueioFase({ processoId: id, fase: 'MORGUE', bloquear: true, motivo: 'A família pede mais tempo.', atorId: MARIA });
  await esperaErro(() => transitarEstado({ processoId: id, destino: 'CORPO_RECEBIDO', papel: 'MORGUE', atorId: MORGUE }), 'FASE_BLOQUEADA', 'fase bloqueada impede entrar');
  await esperaErro(() => alterarBloqueioFase({ processoId: id, fase: 'MORGUE', bloquear: true, atorId: MARIA }), 'BLOQUEIO_JA_ATIVO', 'bloqueio duplicado');
  await alterarBloqueioFase({ processoId: id, fase: 'MORGUE', bloquear: false, atorId: MARIA });
  await esperaErro(() => alterarBloqueioFase({ processoId: id, fase: 'MORGUE', bloquear: false, atorId: MARIA }), 'BLOQUEIO_INEXISTENTE', 'desbloquear sem bloqueio');
  await transitarEstado({ processoId: id, destino: 'CORPO_RECEBIDO', papel: 'MORGUE', atorId: MORGUE });
  ok('depois de desbloquear, avança');

  // 6. Concorrência: dois pedidos iguais em simultâneo, só um pode vencer
  const resultados = await Promise.allSettled([
    transitarEstado({ processoId: id, destino: 'DOCUMENTACAO_EM_VALIDACAO', papel: 'MORGUE', atorId: MORGUE }),
    transitarEstado({ processoId: id, destino: 'DOCUMENTACAO_EM_VALIDACAO', papel: 'MORGUE', atorId: MORGUE }),
  ]);
  assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 1, 'exatamente um pedido deve vencer');
  assert.equal(await prisma.evento.count({ where: { processoId: id, estadoDestino: 'DOCUMENTACAO_EM_VALIDACAO' } }), 1);
  ok('concorrência: um vence, o outro falha, um só evento');

  // 7. Cancelamento pelo Responsável passa mesmo com a fase bloqueada
  await alterarBloqueioFase({ processoId: id, fase: 'MORGUE', bloquear: true, atorId: MARIA });
  await transitarEstado({ processoId: id, destino: 'CANCELADO', papel: 'DONO', atorId: MARIA, motivo: 'Decisão da família.' });
  const cancelado = await prisma.processo.findUniqueOrThrow({ where: { id } });
  assert.equal(cancelado.estado, 'CANCELADO');
  assert.equal(cancelado.canceladoMotivo, 'Decisão da família.');
  ok('cancelamento pelo Responsável, mesmo com fase bloqueada');

  // 8. Cancelado não avança, nem para o ADMIN
  await esperaErro(() => transitarEstado({ processoId: id, destino: 'LIBERTACAO_AUTORIZADA', papel: 'ADMIN', atorId: ADMIN }), 'TRANSICAO_NAO_PERMITIDA', 'cancelado não avança');

  // 9. ADMIN executa transição válida de outra instituição
  const novo = await criarProcesso({ nomeFalecido: 'Falecido de teste 2', donoId: MARIA, atorId: ADMIN });
  await transitarEstado({ processoId: novo.id, destino: 'OBITO_REGISTADO', papel: 'ADMIN', atorId: ADMIN });
  ok('ADMIN executa transição válida');

  // 10. Restrições da base de dados (vêm de prisma/restricoes.sql)
  await assert.rejects(
    () => prisma.participante.create({ data: { processoId: novo.id, utilizadorId: PAULO, perfil: 'DONO' } }),
    'segundo Responsável devia falhar',
  );
  ok('só um Responsável por processo (índice parcial)');
  await assert.rejects(
    () => prisma.agendamento.create({
      data: { processoId: novo.id, tipo: 'PREPARACAO', inicio: new Date(), fim: new Date(Date.now() + 7_200_000), local: 'Morgue', criadoPor: MORGUE },
    }),
    'preparação sem modo devia falhar',
  );
  ok('preparação sem modo explícito é recusada (CHECK)');

  console.log('\nTodos os testes de integração passaram.');
}

main()
  .catch((e) => {
    console.error('\nFALHOU:', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());