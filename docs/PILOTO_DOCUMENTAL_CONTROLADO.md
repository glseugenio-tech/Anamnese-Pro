# Escopo do Piloto Documental Controlado

Status: escopo alvo para `v0.3.0-documentation-pilot-rc5`.

O Anamnese Pro deve ser usado exclusivamente como ferramenta de documentacao clinica assistida por IA em ambiente controlado.

## Funcoes permitidas

- Transcricao de audio.
- Organizacao textual da anamnese.
- Estruturacao documental.
- Geracao de rascunho revisavel.
- Exportacao documental.
- Auditoria e logs.
- Revisao profissional obrigatoria.

## Funcoes proibidas

- Diagnostico.
- Hipotese diagnostica.
- Prescricao.
- Triagem.
- Classificacao de risco.
- Red flags como saida clinica.
- Conduta terapeutica.
- Recomendacao de exames.
- Encaminhamento.
- Prognostico.
- Orientacao direta ao paciente.

## Usuarios permitidos

- Medicos ou profissionais autorizados.
- Usuarios treinados para o piloto.
- Participantes em ambiente controlado.
- Acesso por convite.

## Usuarios nao permitidos

- Pacientes diretamente.
- Publico geral.
- Profissionais sem treinamento.

## Regra operacional

Qualquer saida gerada pela ferramenta deve permanecer documental, revisavel e sob responsabilidade do profissional autenticado. O sistema nao deve emitir output ativo de decisao clinica, conduta, risco, tratamento, exame, encaminhamento ou orientacao ao paciente.
