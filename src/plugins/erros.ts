import { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { ErroNegocio } from '../erros';

// Único tratador de erros da API: usa-se com app.setErrorHandler(tratarErro).
export function tratarErro(erro: FastifyError | Error, req: FastifyRequest, reply: FastifyReply) {
  if (erro instanceof ErroNegocio) {
    return reply.status(erro.estado).send({ codigo: erro.codigo, mensagem: erro.mensagem });
  }

  // Zod (nas rotas) ou validação do schema JSON do Fastify (erro.validation),
  // ou corpo que não é JSON válido (statusCode 400).
  const fastifyErro = erro as FastifyError;
  if (erro instanceof ZodError || fastifyErro.validation || fastifyErro.statusCode === 400) {
    const e = new ErroNegocio('DADOS_INVALIDOS');
    return reply.status(e.estado).send({ codigo: e.codigo, mensagem: e.mensagem });
  }

  req.log.error(erro);
  return reply.status(500).send({
    codigo: 'ERRO_INTERNO',
    mensagem: 'Não foi possível concluir o pedido. Tente de novo dentro de momentos.',
  });
}