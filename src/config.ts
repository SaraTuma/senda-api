import 'dotenv/config';

function obrigatoria(nome: string): string {
  const valor = process.env[nome];

  if (!valor) {
    throw new Error(`Falta a variável ${nome} no ficheiro .env`);
  }

  return valor;
}

export const config = {
  porta: Number(process.env.PORT ?? 3000),
  jwtSecret: obrigatoria('JWT_SECRET'),
};