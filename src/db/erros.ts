const UNIQUE_VIOLATION = '23505'

function temCodigo(valor: unknown, codigo: string): boolean {
  return typeof valor === 'object' && valor !== null && 'code' in valor && valor.code === codigo
}

/** O drizzle embrulha o erro do postgres-js em DrizzleQueryError: o código fica em `cause`. */
export function ehViolacaoDeUnicidade(erro: unknown): boolean {
  if (temCodigo(erro, UNIQUE_VIOLATION)) return true
  return typeof erro === 'object' && erro !== null && 'cause' in erro && temCodigo(erro.cause, UNIQUE_VIOLATION)
}
