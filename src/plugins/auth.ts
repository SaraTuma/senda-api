import { FastifyRequest } from 'fastify';
import '@fastify/jwt';
import { ErroNegocio } from '../erros';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; tipo: 'FAMILIA' | 'STAFF'; papel?: string };
    user: { sub: string; tipo: 'FAMILIA' | 'STAFF'; papel?: string };
  }
}

export async function autenticar(req: FastifyRequest): Promise<void> {
  try {
    await req.jwtVerify();
  } catch {
    throw new ErroNegocio('SEM_SESSAO', 'A sessão terminou. Entre de novo.', 401);
  }
}

export async function exigirFamilia(req: FastifyRequest): Promise<void> {
  await autenticar(req);
  if (req.user.tipo !== 'FAMILIA') {
    throw new ErroNegocio('SEM_PERMISSAO', 'Esta área é só para contas de família.', 403);
  }
}

// ADMIN passa sempre. Sem argumentos, qualquer staff passa.
export function exigirStaff(...papeis: string[]) {
  return async (req: FastifyRequest): Promise<void> => {
    await autenticar(req);
    const { tipo, papel } = req.user;
    const permitido =
      tipo === 'STAFF' && (papeis.length === 0 || papel === 'ADMIN' || (papel !== undefined && papeis.includes(papel)));
    if (!permitido) {
      throw new ErroNegocio('SEM_PERMISSAO', 'Esta conta não tem acesso ao backoffice ou a esta operação.', 403);
    }
  };
}
