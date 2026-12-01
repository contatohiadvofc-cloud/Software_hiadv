export type Evento = { tipo: string; quando: string; texto: string }
export declare function lerTela(t: string): { protocolo: string; servico: string | null; situacao: string | null; eventos: Evento[] }[]
export declare function lerCodigo(c: string): { u: string; k: string; t: string } | null
