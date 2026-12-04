# Instrumentos e aprovação

Os materiais reais serão fornecidos pelo responsável pelo projeto. O banco inicia sem questionários.

O administrador importa uma versão em **Configurações → Instrumentos versionados** e revisa questões, pesos, interpretações, fonte e responsável antes de confirmar a aprovação. Importar não aprova nem libera o uso. Versões aprovadas são imutáveis; alterações exigem nova importação. Avaliações preservam a versão original.

## Definição JSON

Campos obrigatórios:

- `scoring`: o motor atual aceita somente `weighted_sum_percent`.
- `source`: identificação da fonte/autorização.
- `responsible`: responsável metodológico.
- `scales`: lista de `{id, label}`, com identificadores únicos.
- `questions`: lista de `{id, prompt, options}`. Opções têm `{id, label, scores}`; `scores` relaciona identificador de escala a peso numérico não negativo.
- `interpretations`: uma entrada `{scale, title, body}` para cada escala.

O cálculo soma pesos das opções e divide cada escala pela soma de todas as escalas. Empates preservam todas as predominâncias empatadas; somatório zero não gera predominância. O arredondamento a duas casas pode produzir total diferente de 100 por centésimos.

Esse cálculo **não é assumido como a metodologia oficial de DISC ou temperamentos**. Materiais que exijam escolha mais/menos, inversão, normas, pesos negativos ou outro cálculo devem continuar bloqueados até que seu método seja implementado e validado. Não adaptar um instrumento validado arbitrariamente ao motor.

O formulário exige também nome, versão e tipo: `DISC`, `TEMPERAMENT`, `PROFILE`, `CROSS` ou `360`. Os tipos `CROSS` e `360` podem ser catalogados, mas sua aplicação está bloqueada. Para 360, faltam regras de avaliadores, consentimento, quantidade mínima, anonimização e agregação. Para cruzamento, faltam combinação e interpretação.

O servidor calcula o resultado no envio completo. O aluno recebe questões/opções sem pesos e só recebe o resultado após aprovação do professor. Devoluções incluem orientação e removem o resultado até novo envio. Fixtures de testes automatizados são sintéticas, sem validade avaliativa e não cadastradas no ambiente real.
