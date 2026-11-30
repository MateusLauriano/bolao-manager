import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';

const accessSchema = z.object({
  enabled: z.boolean(),
  sessions: z.number().int(),
  lastAccessAt: z.iso.datetime().nullable(),
});
const date = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

export function ParticipantAccess({ poolId, id }: { poolId: string; id: string }) {
  const [confirmationKey, setConfirmationKey] = useState<string>();
  const [notice, setNotice] = useState(false);
  const url = '/api/bolao/participants/' + encodeURIComponent(id) + '/access';
  const access = useQuery({
    queryKey: ['participant-access', poolId, id],
    queryFn: async ({ signal }) => {
      const response = await fetch(url, { cache: 'no-store', signal });
      if (!response.ok) throw new Error('Não foi possível consultar o acesso.');
      return accessSchema.parse(await response.json());
    },
    retry: false,
    gcTime: 0,
  });
  const revoke = useMutation({
    mutationFn: async (key: string) => {
      const response = await fetch(url + '/revoke', {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
      });
      if (!response.ok) throw new Error('Não foi possível revogar o acesso.');
    },
    onSuccess: async () => {
      setConfirmationKey(undefined);
      setNotice(true);
      await access.refetch();
    },
  });

  if (access.isPending) return <p role="status">Consultando sessões…</p>;
  if (access.isError)
    return (
      <div className="stack">
        <p className="error" role="alert">
          {access.error.message}
        </p>
        <button className="quiet" onClick={() => void access.refetch()}>
          Tentar novamente
        </button>
      </div>
    );
  return (
    <>
      {!access.data.enabled && (
        <p className="muted">A autenticação dos participantes está indisponível neste ambiente.</p>
      )}
      <dl>
        <div>
          <dt>Último acesso bem-sucedido</dt>
          <dd>
            {access.data.lastAccessAt ? date.format(new Date(access.data.lastAccessAt)) : 'Nenhum'}
          </dd>
        </div>
        <div>
          <dt>Sessões válidas</dt>
          <dd>{access.data.sessions}</dd>
        </div>
      </dl>
      {(access.data.enabled || access.data.sessions > 0) &&
        (confirmationKey ? (
          <div className="stack">
            <p>
              Revogar todas as sessões e códigos pendentes? O participante poderá autenticar-se
              novamente.
            </p>
            <div className="actions">
              <button disabled={revoke.isPending} onClick={() => revoke.mutate(confirmationKey)}>
                Confirmar revogação
              </button>
              <button
                className="quiet"
                disabled={revoke.isPending}
                onClick={() => {
                  setConfirmationKey(undefined);
                  revoke.reset();
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            <button
              className="quiet"
              onClick={() => {
                setConfirmationKey(crypto.randomUUID());
                setNotice(false);
              }}
            >
              Revogar sessões e códigos
            </button>
          </div>
        ))}
      {revoke.isError && (
        <p className="error" role="alert">
          {revoke.error.message}
        </p>
      )}
      {notice && <p role="status">Sessões e códigos revogados.</p>}
    </>
  );
}
