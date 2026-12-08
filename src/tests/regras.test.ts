// Regras puras da máquina de estados. Sem acesso à base de dados nem ao Prisma,
// por isso testam-se sem infraestrutura (ver src/testes/regras.test.ts).

export const ESTADOS = [
  'PROCESSO_CRIADO',
  'OBITO_REGISTADO',
  'CORPO_RECEBIDO',
  'DOCUMENTACAO_EM_VALIDACAO',
  'DOCUMENTACAO_VALIDADA',
  'PREPARACAO_AGENDADA',
  'PREPARACAO_CONCLUIDA',
  'LIBERTACAO_AUTORIZADA',
  'EM_TRANSPORTE',
  'NA_FUNERARIA',
  'SEPULTAMENTO_AGENDADO',
  'SEPULTADO',
  'CANCELADO',
] as const;
export type EstadoProcesso = (typeof ESTADOS)[number];

// CONCLUIDO existe só para efeitos de apresentação. Não se pode bloquear.
export type Fase = 'ABERTURA' | 'MORGUE' | 'FUNERARIA' | 'CEMITERIO' | 'CONCLUIDO';
export type FaseBloqueavel = Exclude<Fase, 'CONCLUIDO'>;
export type Papel = 'MORGUE' | 'FUNERARIA' | 'CEMITERIO' | 'ADMIN' | 'DONO';

export const INFO_ESTADO: Record<EstadoProcesso, { ordem: number; fase: Fase; rotulo: string }> = {
  PROCESSO_CRIADO:           { ordem: 1,  fase: 'ABERTURA',  rotulo: 'Processo criado' },
  OBITO_REGISTADO:           { ordem: 2,  fase: 'ABERTURA',  rotulo: 'Óbito registado' },
  CORPO_RECEBIDO:            { ordem: 3,  fase: 'MORGUE',    rotulo: 'Corpo recebido' },
  DOCUMENTACAO_EM_VALIDACAO: { ordem: 4,  fase: 'MORGUE',    rotulo: 'Documentação em validação' },
  DOCUMENTACAO_VALIDADA:     { ordem: 5,  fase: 'MORGUE',    rotulo: 'Documentação validada' },
  PREPARACAO_AGENDADA:       { ordem: 6,  fase: 'MORGUE',    rotulo: 'Preparação agendada' },
  PREPARACAO_CONCLUIDA:      { ordem: 7,  fase: 'MORGUE',    rotulo: 'Preparação concluída' },
  LIBERTACAO_AUTORIZADA:     { ordem: 8,  fase: 'MORGUE',    rotulo: 'Libertação autorizada' },
  EM_TRANSPORTE:             { ordem: 9,  fase: 'FUNERARIA', rotulo: 'Em transporte' },
  NA_FUNERARIA:              { ordem: 10, fase: 'FUNERARIA', rotulo: 'Na funerária' },
  SEPULTAMENTO_AGENDADO:     { ordem: 11, fase: 'CEMITERIO', rotulo: 'Sepultamento agendado' },
  SEPULTADO:                 { ordem: 12, fase: 'CONCLUIDO', rotulo: 'Sepultado' },
  CANCELADO:                 { ordem: 99, fase: 'CONCLUIDO', rotulo: 'Processo cancelado' },
};

// Transições operacionais: [origem, destino, instituição que executa].
export const TRANSICOES: ReadonlyArray<readonly [EstadoProcesso, EstadoProcesso, Papel]> = [
  ['PROCESSO_CRIADO',           'OBITO_REGISTADO',           'MORGUE'],
  ['OBITO_REGISTADO',           'CORPO_RECEBIDO',            'MORGUE'],
  ['CORPO_RECEBIDO',            'DOCUMENTACAO_EM_VALIDACAO', 'MORGUE'],
  ['DOCUMENTACAO_EM_VALIDACAO', 'DOCUMENTACAO_VALIDADA',     'MORGUE'],
  ['DOCUMENTACAO_VALIDADA',     'PREPARACAO_AGENDADA',       'MORGUE'],
  ['PREPARACAO_AGENDADA',       'PREPARACAO_CONCLUIDA',      'MORGUE'],
  ['PREPARACAO_CONCLUIDA',      'LIBERTACAO_AUTORIZADA',     'MORGUE'],
  ['LIBERTACAO_AUTORIZADA',     'EM_TRANSPORTE',             'FUNERARIA'],
  ['EM_TRANSPORTE',             'NA_FUNERARIA',              'FUNERARIA'],
  ['NA_FUNERARIA',              'SEPULTAMENTO_AGENDADO',     'CEMITERIO'],
  ['SEPULTAMENTO_AGENDADO',     'SEPULTADO',                 'CEMITERIO'],
];

const ESTADOS_FINAIS: ReadonlyArray<EstadoProcesso> = ['SEPULTADO', 'CANCELADO'];

/**
 * Pode `papel` levar o processo de `origem` para `destino`?
 * - Cancelar: só o Responsável (DONO) ou a administração, a partir de qualquer estado não final.
 * - Restantes: a instituição indicada na tabela. ADMIN executa qualquer transição existente.
 */
export function transicaoPermitida(origem: EstadoProcesso, destino: EstadoProcesso, papel: Papel): boolean {
  if (destino === 'CANCELADO') {
    return !ESTADOS_FINAIS.includes(origem) && (papel === 'DONO' || papel === 'ADMIN');
  }
  return TRANSICOES.some(([o, d, p]) => o === origem && d === destino && (p === papel || papel === 'ADMIN'));
}

/**
 * O bloqueio de uma fase impede sair dela e entrar nela.
 * O cancelamento nunca é bloqueado (exceção de titularidade do Responsável).
 */
export function bloqueioImpede(
  origem: EstadoProcesso,
  destino: EstadoProcesso,
  fasesBloqueadas: ReadonlyArray<FaseBloqueavel>,
): boolean {
  if (destino === 'CANCELADO') return false;
  const fases = [INFO_ESTADO[origem].fase, INFO_ESTADO[destino].fase];
  return fasesBloqueadas.some((f) => fases.includes(f));
}

export function ehEstado(valor: string): valor is EstadoProcesso {
  return (ESTADOS as ReadonlyArray<string>).includes(valor);
}

/** Código visível ao utilizador, por exemplo FUN-2026-000184. */
export function codigoProcesso(numero: number, criadoEm: Date): string {
  return `FUN-${criadoEm.getFullYear()}-${String(numero).padStart(6, '0')}`;
}