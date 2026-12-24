-- CRM ANTIGO DESLIGADO (reversível: nada é apagado)
--
-- O CRM saiu do ar, mas o banco seguia rodando as rotinas dele: chamadas a
-- rotas que não existem mais (404) e cadências processadas a cada minuto.
-- `limpar-historico-cron` continua: só apaga o histórico velho do próprio cron.
--
-- Para religar: select cron.alter_job(job_id := <id>, active := true). ANTES,
-- encerre as inscrições ativas em `cadencia_inscricoes` e os e-mails já
-- aprovados, senão mensagens antigas voltam a sair para clientes.
select cron.alter_job(job_id := jobid, active := false)
  from cron.job
 where jobname in (
   'processar-lembretes-cadencia', 'retomar-leads-em-nutricao', 'processar-cadencias',
   'disparar-despacho', 'disparar-sync-gmail', 'disparar-reunioes', 'puxar-leads-para-a-cota'
 );

-- A assinatura antiga podia ser chamada por qualquer um na internet, sem login.
-- Os envelopes dela estão todos concluídos; o Sign usa as tabelas `assin_*`.
revoke execute on function public.obter_envelope_publico(text, text, text) from public, anon, authenticated;
revoke execute on function public.registrar_assinatura(text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.salvar_pdf_assinado(text, text, text) from public, anon, authenticated;

-- Consultas das telas do CRM, que não existem mais.
revoke execute on function public.buscar_negocios(text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.contagem_negocios_por_etapa(uuid) from public, anon, authenticated;
revoke execute on function public.contagem_por_cadencia(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.negocios_do_board(uuid, integer) from public, anon, authenticated;
revoke execute on function public.negocios_por_cadencia(uuid, uuid, integer) from public, anon, authenticated;

-- Ficam como estão: `aceitar_convite` (convite da equipe), `usuario_role`,
-- `usuario_tenant_id` e `pipelines_do_meu_papel` (usadas em políticas de RLS),
-- `telefone_chave` e `texto_chave` (usadas em índices).
