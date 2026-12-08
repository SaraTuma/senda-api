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