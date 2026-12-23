import type { AuditPage, Operation, Preview, Snapshot, WorkspaceSource } from '../contracts/bolao';

const fieldLabels: Record<string, string> = {
  pix: 'Chave PIX',
  name: 'Nome',
  email: 'E-mail',
  phone: 'Telefone',
  amount: 'Valor',
  prize: 'Prêmio',
  forecast: 'Valor previsto do jogo',
  date: 'Data efetiva',
  draw: 'Data do sorteio',
  description: 'Descrição ou motivo',
};

export function createApiSource(onUnauthorized: () => void) {
  async function request<T>(path: string, body?: object, key?: string): Promise<T> {
    if (body && !navigator.onLine) throw new Error('Sem conexão. Tente novamente ao reconectar.');
    const response = await fetch(
      '/api/bolao' + path,
      body && {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(key && { 'Idempotency-Key': key }) },
        body: JSON.stringify(body),
      },
    ).catch(() => {
      throw new Error('Servidor indisponível. Tente novamente.');
    });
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
  const preview = (operation: Operation) => request<Preview>('/preview', operation);
  function submit<T>(review: Preview) {
    if (!review.token || !review.idempotencyKey) throw new Error('Gere uma nova prévia.');
    return request<T>(
      '/confirm',
      { operation: review.operation, token: review.token },
      review.idempotencyKey,
    );
  }
  const source = {
    read,
    audit: (page: number) => request<AuditPage>(`/audit?page=${page}`),
    preview,
    async confirm(review: Preview) {
      await submit(review);
      return read().catch(() => {
        throw new Error('Operação registrada. Confirme novamente para atualizar a tela.');
      });
    },
    async generateMessage() {
      const result = await submit<{ message: string; revision: number }>(
        await preview({ type: 'message' }),
      );
      return { text: result.message, revision: result.revision, state: await read() };
    },
  } satisfies WorkspaceSource & {
    read(): Promise<Snapshot>;
    audit(page: number): Promise<AuditPage>;
  };
  return source;
}
