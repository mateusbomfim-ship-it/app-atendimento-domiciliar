\restrict dbmate

-- Dumped from database version 17.10
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: prazo_objetivo; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prazo_objetivo AS ENUM (
    'curto',
    'medio',
    'longo'
);


--
-- Name: situacao_paciente; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.situacao_paciente AS ENUM (
    'ativo',
    'alta',
    'inativo',
    'anonimizado'
);


--
-- Name: status_objetivo; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.status_objetivo AS ENUM (
    'ativo',
    'atingido',
    'suspenso'
);


--
-- Name: tipo_medida; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.tipo_medida AS ENUM (
    'escala_1_5',
    'percentual',
    'binario'
);


--
-- Name: definir_atualizado_em(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.definir_atualizado_em() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: assinatura_sessao; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assinatura_sessao (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sessao_id uuid NOT NULL,
    responsavel_id uuid NOT NULL,
    caminho_arquivo text NOT NULL,
    assinado_em timestamp with time zone NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT assinatura_sessao_caminho_opaco CHECK ((caminho_arquivo ~ '^[0-9a-f]{64}$'::text))
);


--
-- Name: avaliacao; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.avaliacao (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    paciente_id uuid NOT NULL,
    realizada_em date NOT NULL,
    demanda text NOT NULL,
    historico text NOT NULL,
    observacao_clinica text NOT NULL,
    hipotese text NOT NULL,
    concluida_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT avaliacao_conteudo_ao_concluir CHECK (((concluida_em IS NULL) OR ((length(TRIM(BOTH FROM demanda)) > 0) AND (length(TRIM(BOTH FROM historico)) > 0) AND (length(TRIM(BOTH FROM observacao_clinica)) > 0) AND (length(TRIM(BOTH FROM hipotese)) > 0))))
);


--
-- Name: foto_sessao; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.foto_sessao (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sessao_id uuid NOT NULL,
    caminho_arquivo text NOT NULL,
    nome_original text NOT NULL,
    tamanho_bytes integer NOT NULL,
    mime text NOT NULL,
    legenda text,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT foto_sessao_caminho_opaco CHECK ((caminho_arquivo ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT foto_sessao_mime_permitido CHECK ((mime = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text]))),
    CONSTRAINT foto_sessao_tamanho_valido CHECK (((tamanho_bytes > 0) AND (tamanho_bytes <= 5242880)))
);


--
-- Name: objetivo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.objetivo (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    paciente_id uuid NOT NULL,
    avaliacao_id uuid,
    descricao text NOT NULL,
    tipo_medida public.tipo_medida,
    meta_valor numeric(10,2),
    ordem integer DEFAULT 0 NOT NULL,
    status public.status_objetivo DEFAULT 'ativo'::public.status_objetivo NOT NULL,
    atingido_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    prazo public.prazo_objetivo,
    CONSTRAINT objetivo_atingido_coerente CHECK ((((status = 'atingido'::public.status_objetivo) AND (atingido_em IS NOT NULL)) OR ((status <> 'atingido'::public.status_objetivo) AND (atingido_em IS NULL)))),
    CONSTRAINT objetivo_meta_coerente_com_tipo_medida CHECK (((meta_valor IS NULL) OR ((tipo_medida = 'escala_1_5'::public.tipo_medida) AND ((meta_valor >= (1)::numeric) AND (meta_valor <= (5)::numeric))) OR ((tipo_medida = 'percentual'::public.tipo_medida) AND ((meta_valor >= (0)::numeric) AND (meta_valor <= (100)::numeric))) OR ((tipo_medida = 'binario'::public.tipo_medida) AND (meta_valor = ANY (ARRAY[(0)::numeric, (1)::numeric])))))
);


--
-- Name: paciente; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.paciente (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profissional_id uuid NOT NULL,
    nome text,
    data_nascimento date NOT NULL,
    endereco text,
    consentimento_em timestamp with time zone,
    consentimento_imagem_em timestamp with time zone,
    situacao public.situacao_paciente DEFAULT 'ativo'::public.situacao_paciente NOT NULL,
    anonimizado_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    valor_sessao numeric(10,2),
    CONSTRAINT paciente_anonimizado_coerente CHECK ((((anonimizado_em IS NULL) AND (situacao <> 'anonimizado'::public.situacao_paciente)) OR ((anonimizado_em IS NOT NULL) AND (situacao = 'anonimizado'::public.situacao_paciente) AND (nome IS NULL) AND (endereco IS NULL)))),
    CONSTRAINT paciente_valor_sessao_nao_negativo CHECK ((valor_sessao >= (0)::numeric))
);


--
-- Name: profissional; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profissional (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome text NOT NULL,
    registro_conselho text NOT NULL,
    especialidade text NOT NULL,
    email text NOT NULL,
    senha_hash text,
    ativo boolean DEFAULT true NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    trocar_senha boolean DEFAULT false NOT NULL,
    especialidade_outra text,
    google_sub text,
    CONSTRAINT profissional_especialidade_outra_coerente CHECK (((especialidade = 'outro'::text) = ((especialidade_outra IS NOT NULL) AND (btrim(especialidade_outra) <> ''::text)))),
    CONSTRAINT profissional_especialidade_valida CHECK ((especialidade = ANY (ARRAY['terapeuta_ocupacional'::text, 'fisioterapeuta'::text, 'fonoaudiologo'::text, 'psicologo'::text, 'medico'::text, 'outro'::text]))),
    CONSTRAINT profissional_tem_forma_de_entrar CHECK (((senha_hash IS NOT NULL) OR (google_sub IS NOT NULL)))
);


--
-- Name: redefinicao_senha; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.redefinicao_senha (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profissional_id uuid NOT NULL,
    token_hash text NOT NULL,
    expira_em timestamp with time zone NOT NULL,
    usado_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: registro; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registro (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sessao_id uuid NOT NULL,
    objetivo_id uuid NOT NULL,
    valor numeric(10,2) NOT NULL,
    nota text,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: responsavel; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.responsavel (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    paciente_id uuid NOT NULL,
    nome text,
    telefone text,
    parentesco text NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: sessao; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessao (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    paciente_id uuid NOT NULL,
    checkin_em timestamp with time zone NOT NULL,
    checkout_em timestamp with time zone,
    observacao text,
    orientacao_casa text,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    valor numeric(10,2),
    CONSTRAINT sessao_checkout_apos_checkin CHECK (((checkout_em IS NULL) OR (checkout_em >= checkin_em))),
    CONSTRAINT sessao_valor_nao_negativo CHECK ((valor >= (0)::numeric))
);


--
-- Name: sessao_login; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessao_login (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profissional_id uuid NOT NULL,
    token_hash text NOT NULL,
    expira_em timestamp with time zone NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: assinatura_sessao assinatura_sessao_caminho_arquivo_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assinatura_sessao
    ADD CONSTRAINT assinatura_sessao_caminho_arquivo_key UNIQUE (caminho_arquivo);


--
-- Name: assinatura_sessao assinatura_sessao_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assinatura_sessao
    ADD CONSTRAINT assinatura_sessao_pkey PRIMARY KEY (id);


--
-- Name: avaliacao avaliacao_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacao
    ADD CONSTRAINT avaliacao_pkey PRIMARY KEY (id);


--
-- Name: foto_sessao foto_sessao_caminho_arquivo_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foto_sessao
    ADD CONSTRAINT foto_sessao_caminho_arquivo_key UNIQUE (caminho_arquivo);


--
-- Name: foto_sessao foto_sessao_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foto_sessao
    ADD CONSTRAINT foto_sessao_pkey PRIMARY KEY (id);


--
-- Name: objetivo objetivo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objetivo
    ADD CONSTRAINT objetivo_pkey PRIMARY KEY (id);


--
-- Name: paciente paciente_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.paciente
    ADD CONSTRAINT paciente_pkey PRIMARY KEY (id);


--
-- Name: profissional profissional_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profissional
    ADD CONSTRAINT profissional_pkey PRIMARY KEY (id);


--
-- Name: redefinicao_senha redefinicao_senha_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.redefinicao_senha
    ADD CONSTRAINT redefinicao_senha_pkey PRIMARY KEY (id);


--
-- Name: redefinicao_senha redefinicao_senha_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.redefinicao_senha
    ADD CONSTRAINT redefinicao_senha_token_hash_key UNIQUE (token_hash);


--
-- Name: registro registro_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registro
    ADD CONSTRAINT registro_pkey PRIMARY KEY (id);


--
-- Name: registro registro_sessao_objetivo_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registro
    ADD CONSTRAINT registro_sessao_objetivo_unico UNIQUE (sessao_id, objetivo_id);


--
-- Name: responsavel responsavel_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.responsavel
    ADD CONSTRAINT responsavel_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: sessao_login sessao_login_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessao_login
    ADD CONSTRAINT sessao_login_pkey PRIMARY KEY (id);


--
-- Name: sessao_login sessao_login_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessao_login
    ADD CONSTRAINT sessao_login_token_hash_key UNIQUE (token_hash);


--
-- Name: sessao sessao_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessao
    ADD CONSTRAINT sessao_pkey PRIMARY KEY (id);


--
-- Name: assinatura_sessao_responsavel_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX assinatura_sessao_responsavel_id_idx ON public.assinatura_sessao USING btree (responsavel_id);


--
-- Name: assinatura_sessao_sessao_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX assinatura_sessao_sessao_id_idx ON public.assinatura_sessao USING btree (sessao_id);


--
-- Name: avaliacao_paciente_id_unico; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX avaliacao_paciente_id_unico ON public.avaliacao USING btree (paciente_id);


--
-- Name: foto_sessao_sessao_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX foto_sessao_sessao_id_idx ON public.foto_sessao USING btree (sessao_id);


--
-- Name: objetivo_avaliacao_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX objetivo_avaliacao_id_idx ON public.objetivo USING btree (avaliacao_id);


--
-- Name: objetivo_paciente_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX objetivo_paciente_id_idx ON public.objetivo USING btree (paciente_id);


--
-- Name: paciente_profissional_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX paciente_profissional_id_idx ON public.paciente USING btree (profissional_id);


--
-- Name: profissional_email_unico; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profissional_email_unico ON public.profissional USING btree (lower(email));


--
-- Name: profissional_google_sub_unico; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profissional_google_sub_unico ON public.profissional USING btree (google_sub);


--
-- Name: redefinicao_senha_profissional_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX redefinicao_senha_profissional_id_idx ON public.redefinicao_senha USING btree (profissional_id);


--
-- Name: registro_objetivo_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registro_objetivo_id_idx ON public.registro USING btree (objetivo_id);


--
-- Name: registro_sessao_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registro_sessao_id_idx ON public.registro USING btree (sessao_id);


--
-- Name: responsavel_paciente_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX responsavel_paciente_id_idx ON public.responsavel USING btree (paciente_id);


--
-- Name: sessao_checkin_em_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessao_checkin_em_idx ON public.sessao USING btree (checkin_em DESC);


--
-- Name: sessao_login_profissional_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessao_login_profissional_id_idx ON public.sessao_login USING btree (profissional_id);


--
-- Name: sessao_paciente_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessao_paciente_id_idx ON public.sessao USING btree (paciente_id);


--
-- Name: assinatura_sessao assinatura_sessao_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER assinatura_sessao_atualizado_em BEFORE UPDATE ON public.assinatura_sessao FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: avaliacao avaliacao_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER avaliacao_atualizado_em BEFORE UPDATE ON public.avaliacao FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: foto_sessao foto_sessao_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER foto_sessao_atualizado_em BEFORE UPDATE ON public.foto_sessao FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: objetivo objetivo_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER objetivo_atualizado_em BEFORE UPDATE ON public.objetivo FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: paciente paciente_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER paciente_atualizado_em BEFORE UPDATE ON public.paciente FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: profissional profissional_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profissional_atualizado_em BEFORE UPDATE ON public.profissional FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: registro registro_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER registro_atualizado_em BEFORE UPDATE ON public.registro FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: responsavel responsavel_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER responsavel_atualizado_em BEFORE UPDATE ON public.responsavel FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: sessao sessao_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER sessao_atualizado_em BEFORE UPDATE ON public.sessao FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: sessao_login sessao_login_atualizado_em; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER sessao_login_atualizado_em BEFORE UPDATE ON public.sessao_login FOR EACH ROW EXECUTE FUNCTION public.definir_atualizado_em();


--
-- Name: assinatura_sessao assinatura_sessao_responsavel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assinatura_sessao
    ADD CONSTRAINT assinatura_sessao_responsavel_id_fkey FOREIGN KEY (responsavel_id) REFERENCES public.responsavel(id) ON DELETE RESTRICT;


--
-- Name: assinatura_sessao assinatura_sessao_sessao_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assinatura_sessao
    ADD CONSTRAINT assinatura_sessao_sessao_id_fkey FOREIGN KEY (sessao_id) REFERENCES public.sessao(id) ON DELETE CASCADE;


--
-- Name: avaliacao avaliacao_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacao
    ADD CONSTRAINT avaliacao_paciente_id_fkey FOREIGN KEY (paciente_id) REFERENCES public.paciente(id) ON DELETE CASCADE;


--
-- Name: foto_sessao foto_sessao_sessao_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foto_sessao
    ADD CONSTRAINT foto_sessao_sessao_id_fkey FOREIGN KEY (sessao_id) REFERENCES public.sessao(id) ON DELETE CASCADE;


--
-- Name: objetivo objetivo_avaliacao_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objetivo
    ADD CONSTRAINT objetivo_avaliacao_id_fkey FOREIGN KEY (avaliacao_id) REFERENCES public.avaliacao(id) ON DELETE SET NULL;


--
-- Name: objetivo objetivo_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objetivo
    ADD CONSTRAINT objetivo_paciente_id_fkey FOREIGN KEY (paciente_id) REFERENCES public.paciente(id) ON DELETE CASCADE;


--
-- Name: paciente paciente_profissional_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.paciente
    ADD CONSTRAINT paciente_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES public.profissional(id) ON DELETE RESTRICT;


--
-- Name: redefinicao_senha redefinicao_senha_profissional_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.redefinicao_senha
    ADD CONSTRAINT redefinicao_senha_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES public.profissional(id) ON DELETE CASCADE;


--
-- Name: registro registro_objetivo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registro
    ADD CONSTRAINT registro_objetivo_id_fkey FOREIGN KEY (objetivo_id) REFERENCES public.objetivo(id) ON DELETE RESTRICT;


--
-- Name: registro registro_sessao_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registro
    ADD CONSTRAINT registro_sessao_id_fkey FOREIGN KEY (sessao_id) REFERENCES public.sessao(id) ON DELETE CASCADE;


--
-- Name: responsavel responsavel_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.responsavel
    ADD CONSTRAINT responsavel_paciente_id_fkey FOREIGN KEY (paciente_id) REFERENCES public.paciente(id) ON DELETE CASCADE;


--
-- Name: sessao_login sessao_login_profissional_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessao_login
    ADD CONSTRAINT sessao_login_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES public.profissional(id) ON DELETE CASCADE;


--
-- Name: sessao sessao_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessao
    ADD CONSTRAINT sessao_paciente_id_fkey FOREIGN KEY (paciente_id) REFERENCES public.paciente(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict dbmate


--
-- Dbmate schema migrations
--

INSERT INTO public.schema_migrations (version) VALUES
    ('20260730143357'),
    ('20260804005942'),
    ('20260804011133'),
    ('20260804015404'),
    ('20261201172141'),
    ('20261201173630'),
    ('20261202060000'),
    ('20261202120000'),
    ('20261204120000'),
    ('20261204130000'),
    ('20261204140000');
