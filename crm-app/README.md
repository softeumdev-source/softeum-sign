# Softeum Sign

Plataforma de assinatura eletrônica de PDFs, inspirada no DocuSign. Substitui o
antigo CRM Softeum (o código do CRM saiu do app; as tabelas antigas continuam
intactas no banco).

## O que faz

- **Envelope**: suba um PDF (até 25 MB), dê assunto e mensagem.
- **Destinatários**: quem *assina*, quem *aprova* e quem *recebe cópia*; ordem
  sequencial (números iguais assinam juntos) ou todos ao mesmo tempo; código de
  acesso opcional por pessoa.
- **Campos**: arraste no PDF assinatura, rubrica, data, nome, e-mail, texto e
  caixa de seleção, com uma cor por destinatário. Opcional: quem não tem campo
  assina na **folha de assinaturas** anexada ao final.
- **Assinatura** (`/assinar/[token]`, sem login): consentimento, botão
  "Próximo" que guia campo a campo, assinatura digitada (4 estilos), desenhada
  ou por imagem, recusa com motivo.
- **Acompanhamento**: pastas (Precisa da minha ação, Aguardando outros,
  Expirando, Concluídos, Rascunhos, Recusados), progresso, histórico, lembrete
  manual e automático, corrigir e-mail, **adicionar pessoa** num envelope já
  enviado, cancelar, usar novamente. Atualiza em tempo real.
- **Conclusão**: PDF final com os campos carimbados, ID do envelope em cada
  página, folha de assinaturas e **certificado de conclusão** com trilha de
  auditoria (IP, dispositivo, horários). Vai anexo por e-mail para todos.
- **Verificação** (`/verificar`, público): o navegador calcula o SHA-256 do PDF
  e confere com o registro.

## Estrutura

- `supabase/migrations/20261224190000_assinatura_so_o_servidor_escreve.sql` — a
  equipe só lê as tabelas `assin_*`; toda escrita passa pelo servidor. Também
  traz o limite de tentativas do código de acesso e as travas do PDF final.
- `supabase/migrations/20261130221548_plataforma_de_assinatura.sql` — tabelas
  `assin_documentos`, `assin_destinatarios`, `assin_campos`, `assin_eventos`,
  RLS por tenant e bucket privado `assinaturas`. Só cria; não altera nada do CRM.
- `src/lib/assinatura/` — fluxo (vez de cada um, conclusão), PDF final,
  e-mails, acesso público por token.
- `src/app/api/documentos/*`, `src/app/api/assinar/*`, `src/app/api/verificar`,
  `src/app/api/cron/lembretes` (Vercel Cron diário, usa `CRON_SECRET`).

E-mails saem pela caixa Gmail conectada da empresa (Configurações → Envio de
e-mails) e, sem ela, pelo Resend.

## Validar

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```
