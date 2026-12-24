-- AUDITORIA DA PLATAFORMA DE ASSINATURA
--
-- 1) Só o SERVIDOR escreve nas tabelas da assinatura. As políticas "for all"
--    deixavam qualquer pessoa logada marcar alguém como "assinado", trocar o
--    hash ou apagar um envelope concluído (e a trilha junto, em cascata) direto
--    pela API do Supabase, sem passar pelas regras do app. A equipe continua
--    LENDO o que é do próprio tenant; toda escrita já passava pelo servidor.
-- 2) O código de acesso para de aceitar tentativas depois de 5 erros.
-- 3) A conclusão pode ser retomada quando a geração do PDF falha.
-- 4) O aceite do signatário e o último lembrete de cada pessoa ficam gravados.

-- 1) Leitura para a equipe, escrita só pelo servidor ------------------------
drop policy if exists assin_documentos_tenant on public.assin_documentos;
drop policy if exists assin_documentos_leitura on public.assin_documentos;
create policy assin_documentos_leitura on public.assin_documentos
  for select to authenticated
  using (tenant_id = public.usuario_tenant_id());

drop policy if exists assin_destinatarios_tenant on public.assin_destinatarios;
drop policy if exists assin_destinatarios_leitura on public.assin_destinatarios;
create policy assin_destinatarios_leitura on public.assin_destinatarios
  for select to authenticated
  using (exists (select 1 from public.assin_documentos d
                 where d.id = documento_id and d.tenant_id = public.usuario_tenant_id()));

drop policy if exists assin_campos_tenant on public.assin_campos;
drop policy if exists assin_campos_leitura on public.assin_campos;
create policy assin_campos_leitura on public.assin_campos
  for select to authenticated
  using (exists (select 1 from public.assin_documentos d
                 where d.id = documento_id and d.tenant_id = public.usuario_tenant_id()));

revoke insert, update, delete, truncate, references, trigger
  on public.assin_documentos, public.assin_destinatarios, public.assin_campos, public.assin_eventos
  from anon, authenticated;

-- 2, 3 e 4) Colunas novas ---------------------------------------------------
alter table public.assin_destinatarios
  add column if not exists codigo_tentativas integer not null default 0,
  add column if not exists ultimo_lembrete_em timestamptz,
  add column if not exists consentimento_em timestamptz;

alter table public.assin_documentos
  add column if not exists pdf_tentativa_em timestamptz,
  add column if not exists conclusao_avisada_em timestamptz;

comment on column public.assin_destinatarios.codigo_tentativas is 'Erros seguidos do código de acesso; com 5 o link trava até o remetente reenviar.';
comment on column public.assin_destinatarios.consentimento_em is 'Quando a pessoa aceitou assinar eletronicamente.';
comment on column public.assin_documentos.pdf_tentativa_em is 'Última tentativa de gerar o PDF final (trava contra duas gerações ao mesmo tempo).';
comment on column public.assin_documentos.conclusao_avisada_em is 'Quando a via assinada foi mandada por e-mail. Nulo num envelope concluído = falta avisar.';

-- Quem já concluiu com PDF já foi avisado: a rotina diária não pode reenviar.
update public.assin_documentos
   set conclusao_avisada_em = concluido_em
 where status = 'concluido' and assinado_path is not null and conclusao_avisada_em is null;

-- A conferência trava a linha: mil tentativas ao mesmo tempo contam mil.
create or replace function public.assin_conferir_codigo(p_destinatario uuid, p_hash text)
returns text
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_hash text;
  v_tentativas integer;
begin
  select codigo_acesso_hash, codigo_tentativas into v_hash, v_tentativas
    from public.assin_destinatarios where id = p_destinatario for update;
  if not found then return 'errado'; end if;
  if v_hash is null then return 'ok'; end if;
  if v_tentativas >= 5 then return 'bloqueado'; end if;
  if v_hash = p_hash then
    if v_tentativas > 0 then
      update public.assin_destinatarios set codigo_tentativas = 0 where id = p_destinatario;
    end if;
    return 'ok';
  end if;
  update public.assin_destinatarios set codigo_tentativas = codigo_tentativas + 1 where id = p_destinatario;
  return case when v_tentativas + 1 >= 5 then 'bloqueado' else 'errado' end;
end;
$$;
revoke execute on function public.assin_conferir_codigo(uuid, text) from public, anon, authenticated;
grant execute on function public.assin_conferir_codigo(uuid, text) to service_role;
