import type { AuditPage, Operation, Preview, Snapshot, WorkspaceSource } from '../contracts/bolao';

const fieldLabels: Record<string, string> = {
  name: 'Nome',
  email: 'E-mail',
  phone: 'Telefone',
  amount: 'Valor',
  prize: 'Prêmio',
  date: 'Data efetiva',
  draw: 'Data do sorteio',
  description: 'Descrição ou motivo',
};

export function createApiSource(onUnauthorized: () => void) {
  const keys = new WeakMap<Preview, string>();
  async function request<T>(path: string, body?: object, key?: string): Promise<T> {
    const response = await fetch(
      '/api/bolao' + path,
      body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(key && { 'Idempotency-Key': key }) },
        body: JSON.stringify(body),
      },
    );
    if (response.ok) return response.json();
    if (response.status === 401) {
      onUnauthorized();
      throw new Error('A sessão expirou. Entre novamente.');
    }
    if (response.status >= 500) throw new Error('Servidor indisponível. Tente novamente.');
    const error = await response.json();
    const fields = Object.keys(error.fields ?? {});
    const message = fields
      .map((field) => `${fieldLabels[field] ?? 'Operação'}: verifique o valor informado.`)
      .join(' ');
    throw new Error(error.message ?? (message || 'Não foi possível realizar a operação.'));
  }

  const read = () => request<Snapshot>('');
  const source = {
    read,
    audit: (page: number) => request<AuditPage>(`/audit?page=${page}`),
    preview: (operation: Operation) => request<Preview>('/preview', operation),
    async confirm(preview: Preview) {
      let key = keys.get(preview);
      if (!key) {
        key = crypto.randomUUID();
        keys.set(preview, key);
      }
      await request('/confirm', { operation: preview.operation, token: preview.token }, key);
      return read();
    },
  } satisfies WorkspaceSource & {
    read(): Promise<Snapshot>;
    audit(page: number): Promise<AuditPage>;
  };
  return source;
}
