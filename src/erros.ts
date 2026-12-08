// Catálogo único de erros de negócio. Cada mensagem diz o que falhou e como
// resolver.
const CATALOGO = {
  CREDENCIAIS_INVALIDAS: { estado: 401, mensagem: 'Email ou palavra-passe incorretos. Verifique os dados e tente de novo.' },
  SEM_SESSAO: { estado: 401, mensagem: 'A sessão terminou. Entre de novo.' },
  SEM_PERMISSAO: { estado: 403, mensagem: 'Esta conta não pode fazer esta operação.' },
  PROCESSO_NAO_ENCONTRADO: { estado: 404, mensagem: 'Este processo não existe ou não está associado à sua conta.' },
  TRANSICAO_NAO_PERMITIDA: { estado: 409, mensagem: 'O processo não pode passar para este estado a partir do estado atual.' },
  FASE_BLOQUEADA: { estado: 409, mensagem: 'A fase está bloqueada pelo Responsável. Peça o desbloqueio para continuar.' },
  BLOQUEIO_JA_ATIVO: { estado: 409, mensagem: 'Esta fase já está bloqueada.' },
  BLOQUEIO_INEXISTENTE: { estado: 409, mensagem: 'Esta fase não tem bloqueio ativo.' },
  CONFLITO: { estado: 409, mensagem: 'O processo foi atualizado entretanto. Atualize a página e tente de novo.' },
  EMAIL_JA_EXISTE: { estado: 409, mensagem: 'Já existe uma conta com este email. Entre com essa conta ou use outro email.' },
  RESPONSAVEL_INVALIDO: { estado: 400, mensagem: 'O Responsável tem de ser uma conta de família ativa.' },
  DADOS_INVALIDOS: { estado: 400, mensagem: 'Os dados enviados não são válidos. Verifique os campos e tente de novo.' },
} as const;

export type CodigoErro = keyof typeof CATALOGO;

export class ErroNegocio extends Error {
  readonly estado: number;
  constructor(public readonly codigo: CodigoErro) {
    super(CATALOGO[codigo].mensagem);
    this.estado = CATALOGO[codigo].estado;
  }
  get mensagem(): string {
    return this.message;
  }
}