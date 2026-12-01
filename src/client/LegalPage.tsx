const contact = 'controle.bolao.app@gmail.com';

export function LegalPage({ privacy }: { privacy: boolean }) {
  const title = privacy ? 'Política de Privacidade' : 'Termos de Uso';

  return (
    <main className="login">
      <article className="login-card legal-card stack" aria-labelledby="page-title">
        <header className="stack">
          <h1 id="page-title">{title}</h1>
          <p>
            Última atualização em <time dateTime="2026-11-30">30 de novembro de 2026</time>.
          </p>
        </header>
        {privacy ? <PrivacyPolicy /> : <TermsOfUse />}
        <section className="stack">
          <h2>Contato</h2>
          <p>
            Fale com a administração do bolão em <a href={`mailto:${contact}`}>{contact}</a>.
          </p>
        </section>
        <footer>
          <a className="legal-link" href="/">
            Voltar para a tela de login
          </a>
        </footer>
      </article>
    </main>
  );
}

function PrivacyPolicy() {
  return (
    <>
      <section className="stack">
        <h2>Finalidade e dados tratados</h2>
        <p>
          O Bolão Manager é um aplicativo de uso privado e não comercial que ajuda a administração a
          organizar o bolão, acompanhar jogos, conferir saldos e prestar contas aos participantes. A
          administração do bolão é responsável pela operação do aplicativo.
        </p>
        <p>
          O cadastro contém o nome do participante e, quando informados, o telefone e o e-mail.
          Esses dados servem para identificar o participante e facilitar o contato sobre o bolão. O
          sistema registra também valores de cotas, pagamentos, créditos, devoluções, saldos e
          lançamentos de premiação para apurar movimentações e preservar o histórico financeiro.
        </p>
      </section>
      <section className="stack">
        <h2>Acesso individual por e-mail</h2>
        <p>
          Quando habilitado no ambiente, o acesso individual fica disponível para participantes
          ativos com e-mail cadastrado. A autenticação usa um código de uso único, válido por cinco
          minutos, enviado pela Gmail API. O endereço do destinatário e a mensagem com o código são
          encaminhados ao Google para entrega. A integração usa permissão apenas para enviar
          mensagens.
        </p>
      </section>
      <section className="stack">
        <h2>Hospedagem e transferência internacional</h2>
        <p>
          O Render hospeda o aplicativo e processa suas requisições. O Neon fornece o banco de dados
          onde ficam os cadastros e registros do bolão. O Google fornece o Gmail usado no canal de
          contato e, quando a integração for ativada, a Gmail API para o envio de códigos. Esses
          serviços podem processar ou armazenar dados fora do Brasil, conforme a infraestrutura e a
          configuração de cada serviço. Quando aplicável, a transferência internacional está sujeita
          às regras da legislação brasileira de proteção de dados.
        </p>
      </section>
      <section className="stack">
        <h2>Segurança e armazenamento no dispositivo</h2>
        <p>
          Em produção, o aplicativo usa HTTPS. A administração e os participantes usam sessões
          separadas. O servidor verifica a autorização de cada consulta e limita as tentativas de
          autenticação. O banco guarda hashes dos tokens de sessão e uma representação do código
          protegida por segredo do servidor.
        </p>
        <p>
          Os cookies necessários à autenticação usam HttpOnly e SameSite=Strict e, em produção,
          Secure. A sessão do participante vale 30 dias a partir da autenticação. O acesso é
          revogado quando o participante é inativado, o e-mail é alterado ou removido ou a
          administração revoga as sessões.
        </p>
        <p>
          A PWA pode abrir a interface sem conexão. Consultar dados privados e registrar operações
          exige conexão. O Cache Storage guarda a página inicial e arquivos públicos. Saldos,
          extratos e jogos privados permanecem fora do cache persistente do aplicativo.
        </p>
      </section>
      <section className="stack">
        <h2>Retenção e histórico financeiro</h2>
        <p>
          A rotina de limpeza trata códigos e sessões vencidos após sete dias do vencimento e remove
          contadores de autenticação após a expiração de suas janelas. A administração pode
          consultar o último acesso bem-sucedido enquanto o cadastro é mantido.
        </p>
        <p>
          O cadastro pode ser inativado, e o sistema mantém os lançamentos e o histórico associados
          para conferência de saldos, prestação de contas e apuração de divergências. Há cópias de
          segurança criptografadas do banco de dados para recuperação do serviço. Pedidos de
          exclusão são avaliados pela administração considerando a finalidade dos registros, a
          necessidade de preservar o histórico financeiro e as obrigações legais aplicáveis.
        </p>
      </section>
      <section className="stack">
        <h2>Direitos dos titulares</h2>
        <p>
          Pelo canal de contato abaixo, você pode pedir confirmação do tratamento, acesso aos dados,
          correção e informações sobre compartilhamento. Conforme a legislação aplicável, você
          também pode solicitar anonimização, bloqueio, eliminação ou portabilidade, e exercer
          outros direitos previstos em lei. A administração pode confirmar sua identidade para
          proteger os dados antes de atender ao pedido.
        </p>
      </section>
    </>
  );
}

function TermsOfUse() {
  return (
    <>
      <section className="stack">
        <h2>Finalidade e acesso</h2>
        <p>
          O Bolão Manager é um aplicativo privado e não comercial para organizar o bolão e
          acompanhar participantes, jogos, pagamentos, saldos e premiações. O acesso às áreas
          restritas é reservado à administração e aos participantes autorizados, conforme as
          funcionalidades habilitadas. Quando habilitado, o participante ativo entra com um código
          enviado ao e-mail cadastrado e pode consultar o próprio saldo, extrato, jogos vinculados e
          perfil. A sessão vale 30 dias e pode ser revogada antes do vencimento.
        </p>
      </section>
      <section className="stack">
        <h2>Responsabilidades e credenciais</h2>
        <p>
          Cabe à administração autorizar o acesso, manter os registros do bolão, conferir os
          lançamentos e tratar divergências comunicadas pelos participantes.
        </p>
        <p>
          Os participantes devem fornecer dados corretos, comunicar alterações de contato ou
          divergências e respeitar as regras acordadas para o bolão. Quem tiver acesso deve proteger
          suas credenciais, manter senhas e códigos em sigilo, usar apenas o acesso que lhe foi
          concedido e avisar a administração em caso de suspeita de uso indevido.
        </p>
      </section>
      <section className="stack">
        <h2>Estimativas e comprovantes</h2>
        <p>
          As estimativas de premiação têm caráter informativo e podem variar conforme os resultados
          e valores oficiais. Os registros do aplicativo servem ao controle interno. A efetivação da
          aposta é comprovada pelo comprovante oficial emitido pelo operador da loteria. A
          estimativa individual não confirma prêmio recebido. Copiar a chave PIX não registra
          pagamento nem altera saldo.
        </p>
      </section>
      <section className="stack">
        <h2>Disponibilidade</h2>
        <p>
          O aplicativo pode ficar temporariamente indisponível por manutenção, falhas de conexão ou
          interrupções de infraestrutura. Se precisar consultar um registro ou comunicar uma
          divergência durante uma interrupção, use o canal de contato abaixo. A PWA pode abrir a
          interface offline. As consultas privadas e operações dependem de conexão.
        </p>
      </section>
    </>
  );
}
