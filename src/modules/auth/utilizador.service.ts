import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { ErroNegocio } from '../../erros';

export type PapelStaff = 'MORGUE' | 'FUNERARIA' | 'CEMITERIO' | 'ADMIN';

export type NovoUtilizador = {
  nome: string;
  email: string; // já normalizado (minúsculas, sem espaços)
  palavraPasse: string;
  tipo: 'FAMILIA' | 'STAFF';
  papel?: PapelStaff;
};

export async function criarUtilizador(d: NovoUtilizador) {
  // Staff tem sempre papel. Família nunca tem. A base de dados também o garante (CHECK).
  if ((d.tipo === 'STAFF') !== (d.papel !== undefined)) throw new ErroNegocio('DADOS_INVALIDOS');

  const palavraPasseHash = await bcrypt.hash(d.palavraPasse, 10);
  try {
    return await prisma.utilizador.create({
      data: {
        nome: d.nome,
        email: d.email,
        palavraPasseHash,
        tipo: d.tipo,
        papelStaff: d.tipo === 'STAFF' ? d.papel : null,
      },
    });
  } catch (e) {
    // Violação do índice único do email (também apanha dois registos em simultâneo).
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ErroNegocio('EMAIL_JA_EXISTE');
    throw e;
  }
}