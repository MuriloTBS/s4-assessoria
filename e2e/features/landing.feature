Feature: Landing da S4 Assessoria

  Scenario Outline: Os números do gráfico continuam legíveis durante a rolagem
    Given acesso a landing com largura de <largura> pixels pelo endereço "#cases"
    Then chego à seção de resultados pelo endereço informado
    And o gráfico mostra os custos de 100% e 62% e a redução de 38%
    When percorro a seção de resultados
    Then o gráfico mostra os custos de 100% e 62% e a redução de 38%

    Examples:
      | largura |
      | 390     |
      | 1440    |

  Scenario: O menu móvel abre e devolve o foco ao fechar com Escape
    Given acesso a landing com largura de 390 pixels pelo endereço "#cases"
    When abro o menu móvel pelo teclado
    And avanço para o primeiro link
    Then a navegação está aberta com foco no primeiro link
    When pressiono Escape no menu móvel
    Then a navegação recolhe e devolve o foco ao botão Menu

  Scenario Outline: A âncora apresenta o serviço selecionado
    Given acesso a landing com largura de <largura> pixels pelo endereço ""
    When sigo a área de atuação "<link>"
    Then chego à âncora "<ancora>" e leio o serviço "<servico>"

    Examples:
      | largura | link       | ancora                  | servico                 |
      | 390     | Gestão     | gestao-governanca       | Consultoria Empresarial |
      | 390     | Tecnologia | tecnologia-seguranca    | Cloud Computing         |
      | 1440    | Automação  | transformacao-automacao | Transformação Digital   |

  Scenario: Um link direto para o serviço abre seus detalhes
    Given acesso a landing com largura de 390 pixels pelo endereço "#tecnologia-seguranca"
    Then chego à âncora "tecnologia-seguranca" e leio o serviço "Cloud Computing"

  Scenario: O visitante pode abrir os detalhes de um resultado
    Given acesso a landing com largura de 1440 pixels pelo endereço "#cases"
    When abro o relato de "Eficiência operacional"
    Then leio como a automação reduziu o retrabalho

  Scenario: Os dois botões de diagnóstico abrem a mesma conversa no WhatsApp
    Given acesso a landing com largura de 1440 pixels pelo endereço ""
    Then os dois links de diagnóstico têm o mesmo endereço e mensagem no WhatsApp

  Scenario Outline: Com movimento reduzido, as etapas do método podem ser lidas em sequência
    Given a preferência de movimento é "reduce"
    When acesso a landing com largura de <largura> pixels pelo endereço ""
    Then consigo ler as três etapas em ordem, com título e descrição na tela

    Examples:
      | largura |
      | 390     |
      | 1440    |

  Scenario Outline: A apresentação do método acompanha a rolagem nos dois sentidos
    Given a preferência de movimento é "no-preference"
    When acesso a landing com largura de <largura> pixels pelo endereço ""
    Then o relógio se monta e a legenda final da primeira etapa aparece conforme avanço
    And leio o título, a legenda e a descrição da etapa atual ao avançar e voltar

    Examples:
      | largura |
      | 390     |
      | 1440    |

  Scenario: No celular, os verbos saltam para a etapa escolhida
    Given a preferência de movimento é "no-preference"
    When acesso a landing com largura de 390 pixels pelo endereço ""
    And clico no verbo "Evoluir." do método
    Then a etapa "Evoluir." está completa e marcada como atual
    When clico no verbo "Construir." do método
    Then a etapa "Construir." está completa e marcada como atual
    When clico no verbo "Entender." do método
    Then a etapa "Entender." está completa e marcada como atual
    When percorro a apresentação com a rolagem
    Then a rolagem ativa a segunda etapa do método

  Scenario: No desktop, posso escolher as etapas do método pelo teclado
    Given a preferência de movimento é "no-preference"
    When acesso a landing com largura de 1440 pixels pelo endereço ""
    And coloco o foco no verbo "Entender." do método
    And avanço até "Construir." e pressiono "Enter"
    Then a etapa "Construir." está completa e marcada como atual
    When avanço até "Evoluir." e pressiono "Space"
    Then a etapa "Evoluir." está completa e marcada como atual
    When percorro a apresentação com a rolagem
    Then a rolagem ativa a segunda etapa do método

  Scenario: No desktop, mudar a preferência de movimento preserva a etapa e o foco
    Given a preferência de movimento é "no-preference"
    When acesso a landing com largura de 1440 pixels pelo endereço ""
    And coloco o foco no verbo "Evoluir." do método
    And clico no verbo "Evoluir." do método
    Then a etapa "Evoluir." está completa e marcada como atual
    When mudo a preferência de movimento para "reduce"
    Then o foco está na pergunta "A espera diminuiu?" e ela está na tela
    When mudo a preferência de movimento para "no-preference"
    Then o foco volta ao verbo "Evoluir." marcado como atual

  Scenario: A visita é registrada uma vez por carga com o mesmo identificador
    Given acesso a landing com largura de 390 pixels pelo endereço ""
    Then o cookie do visitante corresponde ao único registro enviado
    When vou até o rodapé da landing
    Then o cookie do visitante corresponde ao único registro enviado
    When recarrego a landing
    Then há dois registros, um por carga, com o mesmo identificador do cookie
