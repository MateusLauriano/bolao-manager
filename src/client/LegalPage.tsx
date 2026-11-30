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
        <h2>Acesso futuro por e-mail</h2>
        <p>
          O acesso individual por código de uso temporário enviado ao e-mail cadastrado está
          planejado e ainda não está disponível. Para esse acesso, a integração prevista com a Gmail
          API usará a conta remetente do aplicativo exclusivamente para enviar mensagens, sem acesso
          à leitura da caixa de entrada. O endereço do destinatário e o conteúdo da mensagem,
          incluindo o código, serão encaminhados ao Google para entrega.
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
          Em produção, o aplicativo usa HTTPS. A área administrativa exige autenticação, e o
          servidor verifica a sessão e a autorização para acessar os registros do bolão. A senha
          administrativa é armazenada como hash Argon2id, e o banco guarda um hash do token de
          sessão. O login tem limite de tentativas e a sessão expira.
        </p>
        <p>
          O navegador guarda um cookie para identificar a sessão administrativa, com os atributos
          HttpOnly e SameSite=Strict e, em produção, Secure. A PWA armazena no cache do navegador a
          página inicial, scripts, estilos e ícones. As respostas da API, que incluem os registros
          dos participantes, ficam fora desse cache.
        </p>
      </section>
      <section className="stack">
        <h2>Retenção e histórico financeiro</h2>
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
          funcionalidades disponíveis. Atualmente, o login é administrativo. O acesso individual dos
          participantes está planejado.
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
          aposta é comprovada pelo comprovante oficial emitido pelo operador da loteria.
        </p>
      </section>
      <section className="stack">
        <h2>Disponibilidade</h2>
        <p>
          O aplicativo pode ficar temporariamente indisponível por manutenção, falhas de conexão ou
          interrupções de infraestrutura. Se precisar consultar um registro ou comunicar uma
          divergência durante uma interrupção, use o canal de contato abaixo.
        </p>
      </section>
    </>
  );
}
