// Serviço do processo: único sítio onde o estado muda.
// Toda a lógica do fluxo (permissões, transições, bloqueios, eventos e
// notificações) está aqui, dentro de uma transação Prisma.
import { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { ErroNegocio } from '../../erros';
import {
  EstadoProcesso, FaseBloqueavel, INFO_ESTADO, Papel, bloqueioImpede, codigoProcesso, transicaoPermitida,
} from '../../tests/regras.test';

type Tx = Prisma.TransactionClient;

async function exigirResponsavel(tx: Tx, processoId: string, utilizadorId: string): Promise<void> {
  const dono = await tx.participante.findFirst({ where: { processoId, utilizadorId, perfil: 'DONO' } });
  if (!dono) throw new ErroNegocio('SEM_PERMISSAO');
}

export async function criarProcesso(a: {
  nomeFalecido: string;
  dataObito?: Date | null;
  donoId: string;
  atorId: string;
}): Promise<{ id: string; codigo: string }> {
  return prisma.$transaction(async (tx) => {
    const dono = await tx.utilizador.findFirst({ where: { id: a.donoId, tipo: 'FAMILIA', ativo: true } });
    if (!dono) throw new ErroNegocio('RESPONSAVEL_INVALIDO');

    const p = await tx.processo.create({
      data: {
        nomeFalecido: a.nomeFalecido,
        dataObito: a.dataObito ?? null,
        participantes: { create: { utilizadorId: a.donoId, perfil: 'DONO' } },
      },
    });
    const codigo = codigoProcesso(p.numero, p.criadoEm);

    await tx.evento.create({
      data: { processoId: p.id, tipo: 'CRIACAO', estadoDestino: 'PROCESSO_CRIADO', atorId: a.atorId, descricao: 'Processo criado' },
    });
    await tx.notificacao.create({
      data: {
        processoId: p.id,
        utilizadorId: a.donoId,
        titulo: 'Processo criado',
        mensagem: `O processo ${codigo} foi criado. Pode acompanhar cada passo nesta aplicação.`,
      },
    });
    return { id: p.id, codigo };
  });
}

export async function transitarEstado(a: {
  processoId: string;
  destino: EstadoProcesso;
  papel: Papel;
  atorId: string;
  motivo?: string;
}): Promise<EstadoProcesso> {
  return prisma.$transaction(async (tx) => {
    const proc = await tx.processo.findUnique({ where: { id: a.processoId } });
    if (!proc) throw new ErroNegocio('PROCESSO_NAO_ENCONTRADO');
    const origem = proc.estado;

    // 1. Permissão
    if (a.papel === 'DONO') await exigirResponsavel(tx, a.processoId, a.atorId);

    // 2. Transição permitida
    if (!transicaoPermitida(origem, a.destino, a.papel)) throw new ErroNegocio('TRANSICAO_NAO_PERMITIDA');

    // 3. Bloqueios por fase
    const bloqueios = await tx.bloqueioFase.findMany({
      where: { processoId: a.processoId, removidoEm: null },
      select: { fase: true },
    });
    if (bloqueioImpede(origem, a.destino, bloqueios.map((b) => b.fase))) throw new ErroNegocio('FASE_BLOQUEADA');

    // 4. Atualizar. O filtro por estado de origem evita que dois pedidos em
    //    simultâneo avancem o mesmo processo: o segundo não encontra a linha.
    const r = await tx.processo.updateMany({
      where: { id: a.processoId, estado: origem },
      data: {
        estado: a.destino,
        ...(a.destino === 'CANCELADO' ? { canceladoMotivo: a.motivo ?? null } : {}),
      },
    });
    if (r.count === 0) throw new ErroNegocio('CONFLITO');

    // 5. Evento (auditoria)
    const rotulo = INFO_ESTADO[a.destino].rotulo;
    await tx.evento.create({
      data: {
        processoId: a.processoId,
        tipo: 'TRANSICAO',
        estadoOrigem: origem,
        estadoDestino: a.destino,
        atorId: a.atorId,
        papelAtor: a.papel,
        descricao: rotulo,
        detalhe: a.motivo ? { motivo: a.motivo } : undefined,
      },
    });

    // 6. Notificações a todos os participantes
    const participantes = await tx.participante.findMany({ where: { processoId: a.processoId }, select: { utilizadorId: true } });
    const codigo = codigoProcesso(proc.numero, proc.criadoEm);
    await tx.notificacao.createMany({
      data: participantes.map((pa) => ({
        processoId: a.processoId,
        utilizadorId: pa.utilizadorId,
        titulo: a.destino === 'CANCELADO' ? 'Processo cancelado' : 'Processo atualizado',
        mensagem: `O processo ${codigo} passou para: ${rotulo}.`,
      })),
    });

    return a.destino;
  });
}

// Só o Responsável bloqueia e desbloqueia uma fase.
export async function alterarBloqueioFase(a: {
  processoId: string;
  fase: FaseBloqueavel;
  bloquear: boolean;
  motivo?: string;
  atorId: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const proc = await tx.processo.findUnique({ where: { id: a.processoId }, select: { id: true } });
    if (!proc) throw new ErroNegocio('PROCESSO_NAO_ENCONTRADO');
    await exigirResponsavel(tx, a.processoId, a.atorId);

    if (a.bloquear) {
      const ativo = await tx.bloqueioFase.findFirst({ where: { processoId: a.processoId, fase: a.fase, removidoEm: null } });
      if (ativo) throw new ErroNegocio('BLOQUEIO_JA_ATIVO');
      try {
        await tx.bloqueioFase.create({
          data: { processoId: a.processoId, fase: a.fase, motivo: a.motivo ?? null, criadoPor: a.atorId },
        });
      } catch (e) {
        // O índice único parcial apanha o caso de dois pedidos em simultâneo.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ErroNegocio('BLOQUEIO_JA_ATIVO');
        throw e;
      }
      await tx.evento.create({
        data: {
          processoId: a.processoId, tipo: 'BLOQUEIO', atorId: a.atorId, papelAtor: 'DONO',
          descricao: `Fase bloqueada: ${a.fase}`, detalhe: { fase: a.fase, motivo: a.motivo ?? null },
        },
      });
    } else {
      const r = await tx.bloqueioFase.updateMany({
        where: { processoId: a.processoId, fase: a.fase, removidoEm: null },
        data: { removidoEm: new Date(), removidoPor: a.atorId },
      });
      if (r.count === 0) throw new ErroNegocio('BLOQUEIO_INEXISTENTE');
      await tx.evento.create({
        data: {
          processoId: a.processoId, tipo: 'DESBLOQUEIO', atorId: a.atorId, papelAtor: 'DONO',
          descricao: `Fase desbloqueada: ${a.fase}`, detalhe: { fase: a.fase },
        },
      });
    }
  });
}