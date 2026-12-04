import { Brand, Navigation } from "../../components/ui";
export default function Privacy() {
  return (
    <>
      <Navigation />
      <main className="policy">
        <Brand />
        <h1>Privacidade e uso da plataforma</h1>
        <p>
          Esta página descreve o tratamento realizado pela versão atual do Vida
          Shalom. A identificação completa do responsável pelo tratamento e o
          canal de atendimento devem ser publicados pela equipe antes da
          abertura ao público.
        </p>
        <h2>Dados utilizados</h2>
        <p>
          Nome, CPF, telefone e e-mail são utilizados para matrícula,
          identificação, acesso e comunicação. Turmas, respostas, resultados e
          registros financeiros são utilizados para acompanhamento educacional e
          administração dos cursos.
        </p>
        <h2>Acesso e resultados</h2>
        <p>
          Estudantes acessam somente seus próprios dados no aplicativo.
          Professores acompanham suas turmas; administradores gerenciam a
          plataforma. Resultados só são exibidos ao estudante após aprovação do
          professor. As ferramentas apoiam o desenvolvimento humano e não
          constituem diagnóstico clínico.
        </p>
        <h2>Pagamentos</h2>
        <p>
          Pagamentos, quando habilitados, são realizados no ambiente do Mercado
          Pago. A plataforma não armazena números completos de cartão ou códigos
          de segurança.
        </p>
        <h2>Segurança e seus direitos</h2>
        <p>
          Senhas são armazenadas como hashes; links de ativação expiram e têm
          uso único. Antes do uso público, a equipe deverá definir os prazos de
          retenção, as bases legais aplicáveis, o atendimento a solicitações de
          acesso, correção e exclusão e as regras para eventuais alunos menores
          de idade.
        </p>
        <a className="outline" href="/">
          Voltar ao site
        </a>
      </main>
    </>
  );
}
