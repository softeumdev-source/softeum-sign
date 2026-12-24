/**
 * O prazo é um DIA no calendário de Brasília, gravado como 23:59 desse dia.
 * Em UTC isso já é o dia seguinte: cortar o ISO com `slice(0, 10)` empurrava o
 * prazo um dia para a frente a cada vez que o rascunho era reaberto e salvo.
 */
export function prazoDoDia(dia: string): Date {
  return new Date(`${dia}T23:59:00-03:00`);
}

export function diaDoPrazo(iso: string | null | undefined): string {
  if (!iso) return "";
  // sv-SE escreve AAAA-MM-DD, o formato do <input type="date">.
  return new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}
