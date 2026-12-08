-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "cemiterio";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "core";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "funeraria";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "morgue";

-- CreateEnum
CREATE TYPE "core"."TipoUtilizador" AS ENUM ('FAMILIA', 'STAFF');

-- CreateEnum
CREATE TYPE "core"."PapelStaff" AS ENUM ('MORGUE', 'FUNERARIA', 'CEMITERIO', 'ADMIN');

-- CreateEnum
CREATE TYPE "core"."EstadoProcesso" AS ENUM ('PROCESSO_CRIADO', 'OBITO_REGISTADO', 'CORPO_RECEBIDO', 'DOCUMENTACAO_EM_VALIDACAO', 'DOCUMENTACAO_VALIDADA', 'PREPARACAO_AGENDADA', 'PREPARACAO_CONCLUIDA', 'LIBERTACAO_AUTORIZADA', 'EM_TRANSPORTE', 'NA_FUNERARIA', 'SEPULTAMENTO_AGENDADO', 'SEPULTADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "core"."Fase" AS ENUM ('ABERTURA', 'MORGUE', 'FUNERARIA', 'CEMITERIO');

-- CreateEnum
CREATE TYPE "core"."PerfilParticipante" AS ENUM ('DONO', 'GESTOR', 'FAMILIAR');

-- CreateEnum
CREATE TYPE "core"."TipoEvento" AS ENUM ('CRIACAO', 'TRANSICAO', 'BLOQUEIO', 'DESBLOQUEIO', 'DOCUMENTO', 'AGENDAMENTO', 'NOTA');

-- CreateEnum
CREATE TYPE "core"."TipoDocumento" AS ENUM ('CERTIDAO_OBITO', 'BI_FALECIDO', 'BI_RESPONSAVEL', 'DECLARACAO_MEDICA');

-- CreateEnum
CREATE TYPE "core"."EstadoDocumento" AS ENUM ('PENDENTE', 'EM_VALIDACAO', 'VALIDADO', 'REJEITADO');

-- CreateEnum
CREATE TYPE "core"."TipoAgendamento" AS ENUM ('PREPARACAO', 'VISITA', 'SEPULTAMENTO');

-- CreateEnum
CREATE TYPE "core"."ModoPreparacao" AS ENUM ('FAMILIA', 'FAMILIA_COM_APOIO', 'INSTITUICAO');

-- CreateEnum
CREATE TYPE "core"."EstadoAgendamento" AS ENUM ('AGENDADO', 'CONCLUIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "cemiterio"."EstadoSepultura" AS ENUM ('LIVRE', 'RESERVADA', 'OCUPADA');

-- CreateTable
CREATE TABLE "core"."utilizador" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "palavra_passe_hash" TEXT NOT NULL,
    "tipo" "core"."TipoUtilizador" NOT NULL,
    "papel_staff" "core"."PapelStaff",
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utilizador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."processo" (
    "id" UUID NOT NULL,
    "numero" SERIAL NOT NULL,
    "nome_falecido" TEXT NOT NULL,
    "data_obito" DATE,
    "estado" "core"."EstadoProcesso" NOT NULL DEFAULT 'PROCESSO_CRIADO',
    "cancelado_motivo" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "processo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."participante" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "utilizador_id" UUID NOT NULL,
    "perfil" "core"."PerfilParticipante" NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "participante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."bloqueio_fase" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "fase" "core"."Fase" NOT NULL,
    "motivo" TEXT,
    "criado_por" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removido_em" TIMESTAMPTZ(6),
    "removido_por" UUID,

    CONSTRAINT "bloqueio_fase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."evento" (
    "id" BIGSERIAL NOT NULL,
    "processo_id" UUID NOT NULL,
    "tipo" "core"."TipoEvento" NOT NULL,
    "estado_origem" "core"."EstadoProcesso",
    "estado_destino" "core"."EstadoProcesso",
    "ator_id" UUID,
    "papel_ator" TEXT,
    "descricao" TEXT NOT NULL,
    "detalhe" JSONB,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."documento" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "tipo" "core"."TipoDocumento" NOT NULL,
    "estado" "core"."EstadoDocumento" NOT NULL DEFAULT 'PENDENTE',
    "observacao" TEXT,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."agendamento" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "tipo" "core"."TipoAgendamento" NOT NULL,
    "inicio" TIMESTAMPTZ(6) NOT NULL,
    "fim" TIMESTAMPTZ(6) NOT NULL,
    "local" TEXT NOT NULL,
    "modo_preparacao" "core"."ModoPreparacao",
    "estado" "core"."EstadoAgendamento" NOT NULL DEFAULT 'AGENDADO',
    "criado_por" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agendamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."notificacao" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "utilizador_id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "lida_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "morgue"."registo_corpo" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "camara" TEXT,
    "entrada_em" TIMESTAMPTZ(6),
    "saida_em" TIMESTAMPTZ(6),
    "observacoes" TEXT,

    CONSTRAINT "registo_corpo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "funeraria"."servico" (
    "id" UUID NOT NULL,
    "processo_id" UUID NOT NULL,
    "transporte_previsto" TIMESTAMPTZ(6),
    "viatura" TEXT,
    "observacoes" TEXT,

    CONSTRAINT "servico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cemiterio"."sepultura" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "setor" TEXT NOT NULL,
    "estado" "cemiterio"."EstadoSepultura" NOT NULL DEFAULT 'LIVRE',
    "processo_id" UUID,
    "nome_sepultado" TEXT,
    "data_sepultamento" DATE,

    CONSTRAINT "sepultura_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "utilizador_email_key" ON "core"."utilizador"("email");

-- CreateIndex
CREATE UNIQUE INDEX "processo_numero_key" ON "core"."processo"("numero");

-- CreateIndex
CREATE INDEX "participante_utilizador_id_idx" ON "core"."participante"("utilizador_id");

-- CreateIndex
CREATE UNIQUE INDEX "participante_processo_id_utilizador_id_key" ON "core"."participante"("processo_id", "utilizador_id");

-- CreateIndex
CREATE INDEX "bloqueio_fase_processo_id_fase_idx" ON "core"."bloqueio_fase"("processo_id", "fase");

-- CreateIndex
CREATE INDEX "evento_processo_id_id_idx" ON "core"."evento"("processo_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "documento_processo_id_tipo_key" ON "core"."documento"("processo_id", "tipo");

-- CreateIndex
CREATE INDEX "agendamento_processo_id_inicio_idx" ON "core"."agendamento"("processo_id", "inicio");

-- CreateIndex
CREATE INDEX "notificacao_utilizador_id_criado_em_idx" ON "core"."notificacao"("utilizador_id", "criado_em" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "registo_corpo_processo_id_key" ON "morgue"."registo_corpo"("processo_id");

-- CreateIndex
CREATE UNIQUE INDEX "servico_processo_id_key" ON "funeraria"."servico"("processo_id");

-- CreateIndex
CREATE UNIQUE INDEX "sepultura_codigo_key" ON "cemiterio"."sepultura"("codigo");

-- CreateIndex
CREATE INDEX "sepultura_nome_sepultado_idx" ON "cemiterio"."sepultura"("nome_sepultado");

-- AddForeignKey
ALTER TABLE "core"."participante" ADD CONSTRAINT "participante_processo_id_fkey" FOREIGN KEY ("processo_id") REFERENCES "core"."processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."participante" ADD CONSTRAINT "participante_utilizador_id_fkey" FOREIGN KEY ("utilizador_id") REFERENCES "core"."utilizador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."bloqueio_fase" ADD CONSTRAINT "bloqueio_fase_processo_id_fkey" FOREIGN KEY ("processo_id") REFERENCES "core"."processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."evento" ADD CONSTRAINT "evento_processo_id_fkey" FOREIGN KEY ("processo_id") REFERENCES "core"."processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."documento" ADD CONSTRAINT "documento_processo_id_fkey" FOREIGN KEY ("processo_id") REFERENCES "core"."processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."agendamento" ADD CONSTRAINT "agendamento_processo_id_fkey" FOREIGN KEY ("processo_id") REFERENCES "core"."processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."notificacao" ADD CONSTRAINT "notificacao_processo_id_fkey" FOREIGN KEY ("processo_id") REFERENCES "core"."processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."notificacao" ADD CONSTRAINT "notificacao_utilizador_id_fkey" FOREIGN KEY ("utilizador_id") REFERENCES "core"."utilizador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Senda | prisma/restricoes.sql
-- Restrições declarativas que o schema.prisma não consegue exprimir
-- (índices parciais e CHECK). Não há triggers nem funções: as regras de
-- negócio vivem nos serviços do backend.
--
-- Como usar: depois de `npx prisma migrate dev --name inicial --create-only`,
-- cola o conteúdo deste ficheiro no FIM do ficheiro migration.sql gerado
-- (prisma/migrations/<data>_inicial/migration.sql) e corre `npx prisma migrate dev`.

-- Um Responsável (DONO) por processo.
CREATE UNIQUE INDEX "ux_participante_um_dono"
    ON core.participante (processo_id) WHERE perfil = 'DONO';

-- Um bloqueio ativo por processo e fase.
CREATE UNIQUE INDEX "ux_bloqueio_ativo"
    ON core.bloqueio_fase (processo_id, fase) WHERE removido_em IS NULL;

ALTER TABLE core.utilizador
    ADD CONSTRAINT ck_email_minusculas CHECK (email = lower(email)),
    ADD CONSTRAINT ck_staff_tem_papel  CHECK ((tipo = 'STAFF') = (papel_staff IS NOT NULL));

-- Princípio de design: o modo de preparação é sempre uma escolha explícita
-- (obrigatório na preparação, inexistente nos outros tipos) e nunca tem valor por omissão.
ALTER TABLE core.agendamento
    ADD CONSTRAINT ck_fim_depois_inicio     CHECK (fim > inicio),
    ADD CONSTRAINT ck_modo_so_na_preparacao CHECK ((tipo = 'PREPARACAO') = (modo_preparacao IS NOT NULL));

ALTER TABLE cemiterio.sepultura
    ADD CONSTRAINT ck_ocupada_tem_nome CHECK (estado <> 'OCUPADA' OR nome_sepultado IS NOT NULL);