export const clinicalSpecialtyIds = [
  "clinica_medica",
  "acupuntura",
  "alergia_imunologia",
  "anestesiologia",
  "angiologia",
  "cancerologia",
  "pediatria",
  "ginecologia_obstetricia",
  "ortopedia",
  "cardiologia",
  "psiquiatria",
  "dermatologia",
  "urgencia_emergencia",
  "cirurgia_cardiovascular",
  "cirurgia_geral",
  "cirurgia_pediatrica",
  "cirurgia_plastica",
  "cirurgia_toracica",
  "cirurgia_vascular",
  "coloproctologia",
  "endocrinologia_metabologia",
  "gastroenterologia",
  "geriatria",
  "hematologia_hemoterapia",
  "homeopatia",
  "infectologia",
  "mastologia",
  "medicina_de_familia",
  "medicina_do_trabalho",
  "medicina_esportiva",
  "medicina_fisica_reabilitacao",
  "medicina_intensiva",
  "medicina_legal_pericia",
  "medicina_nuclear",
  "medicina_preventiva_social",
  "nefrologia",
  "neurocirurgia",
  "neurologia",
  "oftalmologia",
  "otorrinolaringologia",
  "patologia",
  "patologia_clinica_medicina_laboratorial",
  "pneumologia",
  "radiologia_diagnostico_imagem",
  "radioterapia",
  "reumatologia",
  "urologia"
] as const;

export type ClinicalSpecialtyId = (typeof clinicalSpecialtyIds)[number];

export type SoapInstructions = {
  subjective: string[];
  objective: string[];
  assessment: string[];
  plan: string[];
};

export type ComplaintTemplate = {
  id: string;
  complaint: string;
  aliases: string[];
  requiredFields: string[];
  suggestedQuestions: string[];
  redFlags: string[];
  missingDataChecklist: string[];
  safetyRules: string[];
};

export type ClinicalTemplate = {
  id: ClinicalSpecialtyId;
  specialty: string;
  label: string;
  commonChiefComplaints: string[];
  anamnesisTemplate: string[];
  anamnesisStructure: string[];
  requiredFields: string[];
  suggestedQuestions: string[];
  redFlags: string[];
  soapInstructions: SoapInstructions;
  soapAdaptation: SoapInstructions;
  missingDataChecklist: string[];
  reviewChecklist: string[];
  safetyRules: string[];
  complaintSpecific: Array<{
    complaint: string;
    fields: string[];
    questions: string[];
    redFlags: string[];
    missingDataChecklist: string[];
    safetyRules: string[];
  }>;
  complaintTemplates: ComplaintTemplate[];
};

const commonSafetyRules = [
  "A IA apenas sugere perguntas complementares.",
  "A IA não define conduta, diagnóstico ou prescrição.",
  "Red flags devem aparecer como 'avaliar urgência', não como diagnóstico.",
  "Informações ausentes devem ser destacadas como lacunas.",
  "Toda nota exige revisão médica obrigatória."
];

type ComplaintTemplateInput = Omit<ComplaintTemplate, "aliases" | "safetyRules"> &
  Partial<Pick<ComplaintTemplate, "aliases" | "safetyRules">>;

function complaintTemplate({
  id,
  complaint,
  aliases = [],
  requiredFields,
  suggestedQuestions,
  redFlags,
  missingDataChecklist,
  safetyRules = commonSafetyRules
}: ComplaintTemplateInput): ComplaintTemplate {
  return {
    id,
    complaint,
    aliases,
    requiredFields,
    suggestedQuestions,
    redFlags,
    missingDataChecklist,
    safetyRules
  };
}

function makeTemplate(
  template: Omit<ClinicalTemplate, "label" | "anamnesisStructure" | "soapAdaptation" | "complaintSpecific"> & {
    label?: string;
  }
): ClinicalTemplate {
  return {
    ...template,
    label: template.label ?? template.specialty,
    anamnesisStructure: template.anamnesisTemplate,
    soapAdaptation: template.soapInstructions,
    complaintSpecific: template.complaintTemplates.map((item) => ({
      complaint: item.complaint,
      fields: item.requiredFields,
      questions: item.suggestedQuestions,
      redFlags: item.redFlags,
      missingDataChecklist: item.missingDataChecklist,
      safetyRules: item.safetyRules
    }))
  };
}

const cardiologyComplaintTemplates = [
  complaintTemplate({
    id: "cardiologia_dor_toracica",
    complaint: "Dor torácica",
    aliases: ["dor no peito", "precordialgia", "aperto no peito"],
    requiredFields: [
      "início",
      "duração",
      "caráter da dor",
      "irradiação",
      "fatores de melhora/piora",
      "dispneia",
      "sudorese",
      "náuseas",
      "antecedentes cardiovasculares"
    ],
    suggestedQuestions: [
      "Quando a dor começou e quanto tempo durou?",
      "A dor irradia para braço, mandíbula, dorso ou epigástrio?",
      "A dor piora com esforço ou melhora com repouso?",
      "Há dispneia, sudorese fria, náuseas, palpitações ou síncope?",
      "Há hipertensão, diabetes, tabagismo, dislipidemia ou doença cardiovascular prévia?"
    ],
    redFlags: [
      "avaliar urgência se dor torácica em repouso, prolongada ou recorrente",
      "avaliar urgência se houver dispneia, sudorese, síncope, hipotensão ou alteração neurológica",
      "avaliar urgência se houver antecedente cardiovascular importante ou ECG alterado relatado"
    ],
    missingDataChecklist: [
      "horário de início",
      "duração",
      "irradiação",
      "sinais vitais",
      "ECG, se disponível",
      "fatores de risco cardiovasculares"
    ]
  }),
  complaintTemplate({
    id: "cardiologia_palpitacoes",
    complaint: "Palpitações",
    aliases: ["batedeira", "coração acelerado", "taquicardia"],
    requiredFields: ["início", "duração", "ritmo percebido", "gatilhos", "síncope", "dor torácica", "medicações/substâncias"],
    suggestedQuestions: [
      "O início foi súbito ou gradual?",
      "O ritmo parecia regular ou irregular?",
      "Houve síncope, dor torácica, dispneia ou tontura?",
      "Usou cafeína, estimulantes, álcool, drogas ou nova medicação?",
      "Há histórico de arritmia, tireoide ou doença cardíaca?"
    ],
    redFlags: [
      "avaliar urgência se palpitação associada a síncope ou dor torácica",
      "avaliar urgência se houver instabilidade, dispneia importante ou frequência muito elevada relatada"
    ],
    missingDataChecklist: ["FC", "PA", "duração", "regularidade", "síncope", "ECG"]
  }),
  complaintTemplate({
    id: "cardiologia_dispneia",
    complaint: "Dispneia",
    aliases: ["falta de ar", "cansaço", "dificuldade para respirar"],
    requiredFields: ["início", "progressão", "ortopneia", "dispneia paroxística noturna", "edema", "dor torácica", "saturação"],
    suggestedQuestions: [
      "A falta de ar começou de forma súbita ou progressiva?",
      "Piora ao deitar ou durante esforço?",
      "Há dor torácica, tosse, febre, chiado, edema ou ganho de peso?",
      "Qual a saturação, frequência respiratória e pressão, se aferidas?"
    ],
    redFlags: [
      "avaliar urgência se dispneia súbita ou em repouso",
      "avaliar urgência se saturação baixa, cianose, dor torácica ou rebaixamento de consciência"
    ],
    missingDataChecklist: ["saturação", "FR", "FC", "PA", "ortopneia", "edema", "dor torácica"]
  }),
  complaintTemplate({
    id: "cardiologia_sincope",
    complaint: "Síncope",
    aliases: ["desmaio", "perda de consciência"],
    requiredFields: ["circunstância", "pródromos", "duração", "recuperação", "trauma", "palpitações", "antecedente cardíaco"],
    suggestedQuestions: [
      "Ocorreu durante esforço, repouso, emoção, dor ou mudança postural?",
      "Houve pródromos, palpitações, dor torácica ou dispneia antes do evento?",
      "Quanto tempo durou e como foi a recuperação?",
      "Houve trauma, mordedura de língua, perda urinária ou confusão pós-evento?"
    ],
    redFlags: [
      "avaliar urgência se síncope durante esforço ou sem pródromos",
      "avaliar urgência se associada a dor torácica, palpitações, dispneia ou antecedente cardíaco"
    ],
    missingDataChecklist: ["contexto", "pródromos", "ECG", "PA/FC", "trauma", "histórico cardíaco"]
  }),
  complaintTemplate({
    id: "cardiologia_edema",
    complaint: "Edema",
    aliases: ["inchaço", "pernas inchadas"],
    requiredFields: ["localização", "simetria", "tempo de evolução", "dispneia", "ortopneia", "ganho de peso", "medicações"],
    suggestedQuestions: [
      "O edema é em uma perna ou nas duas?",
      "Piora ao longo do dia ou ao ficar em pé?",
      "Há falta de ar, ortopneia, dor em panturrilha ou ganho de peso?",
      "Usa anti-hipertensivos, anti-inflamatórios ou hormônios?"
    ],
    redFlags: [
      "avaliar urgência se edema unilateral doloroso com dispneia",
      "avaliar urgência se edema associado a dispneia em repouso, ortopneia importante ou hipotensão"
    ],
    missingDataChecklist: ["simetria", "dor local", "dispneia", "peso", "medicações", "sinais vitais"]
  })
];

const emergencyComplaintTemplates = [
  complaintTemplate({
    id: "urgencia_dor_toracica_aguda",
    complaint: "Dor torácica aguda",
    aliases: ["dor no peito aguda", "dor torácica"],
    requiredFields: ["horário exato de início", "sinais vitais", "ECG", "irradiação", "dispneia", "sudorese", "náuseas", "instabilidade"],
    suggestedQuestions: [
      "Qual o horário exato de início da dor?",
      "Há dispneia, sudorese, náuseas, síncope ou hipotensão?",
      "Há ECG, PA, FC, FR e saturação disponíveis?",
      "Há antecedente cardiovascular ou uso de anticoagulante?"
    ],
    redFlags: [
      "avaliar urgência se dor torácica aguda com instabilidade ou sintomas autonômicos",
      "avaliar urgência se alteração de ECG ou sinais vitais anormais forem relatados"
    ],
    missingDataChecklist: ["horário de início", "sinais vitais", "ECG", "saturação", "medicações", "comorbidades"]
  }),
  complaintTemplate({
    id: "urgencia_deficit_neurologico",
    complaint: "Déficit neurológico",
    aliases: ["fraqueza", "fala enrolada", "desvio de boca", "AVC"],
    requiredFields: ["último momento bem", "tipo de déficit", "lateralidade", "glicemia", "PA", "uso de anticoagulante", "cefaleia"],
    suggestedQuestions: [
      "Qual foi o último horário em que a pessoa estava bem?",
      "O déficit é fraqueza, alteração de fala, visão, sensibilidade ou equilíbrio?",
      "Há cefaleia súbita, convulsão, trauma ou rebaixamento de consciência?",
      "Há glicemia, PA e uso de anticoagulantes?"
    ],
    redFlags: [
      "avaliar urgência se déficit neurológico focal súbito",
      "avaliar urgência se cefaleia súbita intensa, convulsão ou rebaixamento de consciência"
    ],
    missingDataChecklist: ["último momento bem", "glicemia", "PA", "escala neurológica", "anticoagulante", "trauma"]
  }),
  complaintTemplate({
    id: "urgencia_trauma",
    complaint: "Trauma",
    aliases: ["acidente", "queda", "colisão"],
    requiredFields: ["mecanismo", "energia", "horário", "perda de consciência", "dor cervical", "sangramento", "anticoagulantes"],
    suggestedQuestions: [
      "Qual foi o mecanismo e a energia do trauma?",
      "Houve perda de consciência, vômitos, confusão ou convulsão?",
      "Há dor cervical, déficit neurológico, sangramento ou deformidade?",
      "Usa anticoagulante ou tem comorbidades relevantes?"
    ],
    redFlags: [
      "avaliar urgência se trauma de alta energia",
      "avaliar urgência se perda de consciência, déficit neurológico, sangramento ativo ou instabilidade"
    ],
    missingDataChecklist: ["ABCDE", "mecanismo", "perda de consciência", "sinais vitais", "anticoagulante", "dor cervical"]
  }),
  complaintTemplate({
    id: "urgencia_dispneia",
    complaint: "Dispneia",
    aliases: ["falta de ar", "desconforto respiratório"],
    requiredFields: ["início", "saturação", "FR", "uso de musculatura acessória", "dor torácica", "febre", "comorbidades"],
    suggestedQuestions: [
      "A dispneia começou de forma súbita ou progressiva?",
      "Qual a saturação e frequência respiratória?",
      "Há dor torácica, febre, tosse, chiado ou lábios arroxeados?",
      "Há asma, DPOC, cardiopatia, trombose prévia ou gestação?"
    ],
    redFlags: [
      "avaliar urgência se dispneia em repouso, saturação baixa ou cianose",
      "avaliar urgência se rebaixamento de consciência ou esforço respiratório importante"
    ],
    missingDataChecklist: ["saturação", "FR", "FC", "PA", "temperatura", "ausculta", "comorbidades"]
  }),
  complaintTemplate({
    id: "urgencia_dor_abdominal_aguda",
    complaint: "Dor abdominal aguda",
    aliases: ["dor abdominal", "abdome agudo"],
    requiredFields: ["início", "localização", "migração", "intensidade", "vômitos", "febre", "sinais peritoneais", "gestação possível"],
    suggestedQuestions: [
      "Onde começou a dor e ela migrou?",
      "Há febre, vômitos persistentes, desmaio, sangue nas fezes ou rigidez abdominal?",
      "Há possibilidade de gestação?",
      "Quais são sinais vitais e intensidade da dor?"
    ],
    redFlags: [
      "avaliar urgência se dor intensa com rigidez abdominal, síncope, hipotensão ou sangramento",
      "avaliar urgência se gestante ou possibilidade de gestação com dor abdominal importante"
    ],
    missingDataChecklist: ["sinais vitais", "localização", "peritonismo", "vômitos", "gestação", "sangramento"]
  }),
  complaintTemplate({
    id: "urgencia_febre_gravidade",
    complaint: "Febre com sinais de gravidade",
    aliases: ["febre grave", "febre alta", "sepse"],
    requiredFields: ["temperatura", "tempo de febre", "PA", "FC", "FR", "saturação", "confusão", "rigidez de nuca", "imunossupressão"],
    suggestedQuestions: [
      "Qual a maior temperatura e há quanto tempo?",
      "Há confusão, sonolência, rigidez de nuca, manchas na pele ou falta de ar?",
      "Quais são PA, FC, FR, saturação e diurese?",
      "Há imunossupressão, quimioterapia, transplante ou uso de corticoide?"
    ],
    redFlags: [
      "avaliar urgência se febre com hipotensão, confusão, dispneia ou queda do estado geral",
      "avaliar urgência se imunossuprimido, rigidez de nuca ou lesões purpúricas"
    ],
    missingDataChecklist: ["sinais vitais", "estado mental", "diurese", "rigidez de nuca", "imunossupressão", "foco infeccioso"]
  })
];

const gynecologyComplaintTemplates = [
  complaintTemplate({
    id: "go_dor_pelvica",
    complaint: "Dor pélvica",
    aliases: ["dor baixo ventre", "dor em baixo da barriga"],
    requiredFields: ["DUM", "possibilidade de gestação", "início", "localização", "sangramento", "corrimento", "febre"],
    suggestedQuestions: [
      "Qual foi a data da última menstruação?",
      "Há possibilidade de gestação?",
      "Há sangramento, corrimento, febre, náuseas ou dor à relação?",
      "A dor é súbita, unilateral ou progressiva?"
    ],
    redFlags: [
      "avaliar urgência se dor pélvica intensa, súbita ou com síncope",
      "avaliar urgência se houver gestação possível, sangramento importante ou febre"
    ],
    missingDataChecklist: ["DUM", "teste de gestação", "sangramento", "febre", "corrimento", "sinais vitais"]
  }),
  complaintTemplate({
    id: "go_sangramento_vaginal",
    complaint: "Sangramento vaginal",
    aliases: ["metrorragia", "sangramento uterino"],
    requiredFields: ["volume", "duração", "DUM", "gestação possível", "dor pélvica", "tontura/síncope", "uso de anticoagulante"],
    suggestedQuestions: [
      "Qual o volume do sangramento e há coágulos?",
      "Há possibilidade de gestação ou atraso menstrual?",
      "Há dor pélvica, tontura, desmaio ou palidez?",
      "Usa anticoagulante ou método contraceptivo?"
    ],
    redFlags: [
      "avaliar urgência se sangramento intenso, síncope, hipotensão ou gestação possível",
      "avaliar urgência se dor pélvica intensa associada"
    ],
    missingDataChecklist: ["volume", "DUM", "gestação", "sinais vitais", "dor", "anticoagulante"]
  }),
  complaintTemplate({
    id: "go_atraso_menstrual",
    complaint: "Atraso menstrual",
    aliases: ["menstruação atrasada", "amenorreia"],
    requiredFields: ["DUM", "regularidade dos ciclos", "teste de gestação", "método contraceptivo", "sintomas de gestação", "dor/sangramento"],
    suggestedQuestions: [
      "Qual foi a data da última menstruação?",
      "Os ciclos costumam ser regulares?",
      "Fez teste de gestação? Quando?",
      "Há dor pélvica, sangramento, náuseas ou sensibilidade mamária?"
    ],
    redFlags: [
      "avaliar urgência se atraso menstrual com dor pélvica intensa, sangramento ou síncope",
      "avaliar urgência se gestação confirmada com dor ou sangramento"
    ],
    missingDataChecklist: ["DUM", "teste de gestação", "dor", "sangramento", "contracepção", "ciclo"]
  }),
  complaintTemplate({
    id: "go_gestante_com_dor",
    complaint: "Gestante com dor",
    aliases: ["dor na gestação", "gestante com dor abdominal"],
    requiredFields: ["idade gestacional", "local da dor", "sangramento", "contrações", "movimentos fetais", "perda de líquido", "PA"],
    suggestedQuestions: [
      "Qual a idade gestacional?",
      "Há sangramento, perda de líquido, contrações ou febre?",
      "Os movimentos fetais estão presentes, se aplicável?",
      "Qual a PA e há cefaleia, escotomas ou edema importante?"
    ],
    redFlags: [
      "avaliar urgência em gestante com dor intensa, sangramento, perda de líquido ou redução de movimentos fetais",
      "avaliar urgência se hipertensão, cefaleia intensa ou sintomas visuais"
    ],
    missingDataChecklist: ["idade gestacional", "PA", "sangramento", "perda de líquido", "movimentos fetais", "contrações"]
  }),
  complaintTemplate({
    id: "go_perda_liquido",
    complaint: "Perda de líquido",
    aliases: ["bolsa rota", "líquido vaginal"],
    requiredFields: ["gestação", "idade gestacional", "hora de início", "cor/odor", "febre", "contrações", "movimentos fetais"],
    suggestedQuestions: [
      "Está gestante? Qual a idade gestacional?",
      "Quando começou a perda e qual a cor/odor?",
      "Há febre, dor, contrações ou sangramento?",
      "Os movimentos fetais estão presentes?"
    ],
    redFlags: [
      "avaliar urgência se gestante com perda de líquido",
      "avaliar urgência se febre, sangramento, odor fétido ou redução de movimentos fetais"
    ],
    missingDataChecklist: ["idade gestacional", "hora de início", "cor/odor", "febre", "sangramento", "movimentos fetais"]
  }),
  complaintTemplate({
    id: "go_corrimento",
    complaint: "Corrimento",
    aliases: ["secreção vaginal", "corrimento vaginal"],
    requiredFields: ["cor", "odor", "prurido", "dor pélvica", "sangramento", "gestação", "exposição sexual"],
    suggestedQuestions: [
      "Qual a cor, odor e quantidade do corrimento?",
      "Há prurido, dor pélvica, febre ou sangramento?",
      "Há possibilidade de gestação?",
      "Houve nova parceria sexual ou exposição a IST?"
    ],
    redFlags: [
      "avaliar urgência se corrimento com febre, dor pélvica intensa ou gestação",
      "avaliar urgência se sangramento importante ou sinais sistêmicos"
    ],
    missingDataChecklist: ["cor/odor", "prurido", "dor pélvica", "febre", "gestação", "IST"]
  })
];

const pediatricsComplaintTemplates = [
  complaintTemplate({
    id: "ped_febre",
    complaint: "Febre",
    aliases: ["temperatura", "febril"],
    requiredFields: ["idade", "temperatura máxima", "duração", "estado geral", "hidratação", "diurese", "vacinação", "sinais de alarme"],
    suggestedQuestions: [
      "Qual a idade e a maior temperatura aferida?",
      "Há quanto tempo há febre?",
      "Como estão aceitação alimentar, hidratação e diurese?",
      "Há sonolência, irritabilidade intensa, manchas na pele, rigidez de nuca ou desconforto respiratório?",
      "Vacinação está em dia?"
    ],
    redFlags: [
      "avaliar urgência se lactente jovem com febre",
      "avaliar urgência se queda do estado geral, sonolência, rigidez de nuca, petéquias ou desidratação"
    ],
    missingDataChecklist: ["idade", "temperatura", "duração", "estado geral", "diurese", "vacinação", "sinais vitais"]
  }),
  complaintTemplate({
    id: "ped_tosse",
    complaint: "Tosse",
    aliases: ["tosse seca", "tosse com catarro"],
    requiredFields: ["duração", "febre", "dispneia", "chiado", "saturação", "alimentação", "vacinação"],
    suggestedQuestions: [
      "Há quanto tempo está tossindo?",
      "Há febre, chiado, falta de ar ou cansaço para mamar/comer?",
      "Qual a saturação, se medida?",
      "Há engasgo, vômitos após tosse ou contato com doentes?"
    ],
    redFlags: [
      "avaliar urgência se desconforto respiratório, cianose, saturação baixa ou prostração",
      "avaliar urgência se lactente com recusa alimentar importante"
    ],
    missingDataChecklist: ["FR", "saturação", "tiragens", "febre", "alimentação", "vacinação"]
  }),
  complaintTemplate({
    id: "ped_vomitos_diarreia",
    complaint: "Vômitos/diarreia",
    aliases: ["vômitos", "diarreia", "gastroenterite"],
    requiredFields: ["frequência", "duração", "sangue", "febre", "hidratação", "diurese", "aceitação oral"],
    suggestedQuestions: [
      "Quantos episódios de vômitos e diarreia nas últimas 24 horas?",
      "Há sangue ou muco nas fezes?",
      "Está urinando normalmente?",
      "Consegue ingerir líquidos? Há sonolência ou boca seca?"
    ],
    redFlags: [
      "avaliar urgência se sinais de desidratação, sangue nas fezes, vômitos persistentes ou rebaixamento",
      "avaliar urgência se lactente pequeno com baixa diurese"
    ],
    missingDataChecklist: ["diurese", "hidratação", "frequência", "sangue", "febre", "peso"]
  }),
  complaintTemplate({
    id: "ped_dificuldade_respiratoria",
    complaint: "Dificuldade respiratória",
    aliases: ["falta de ar", "respiração cansada", "chiado"],
    requiredFields: ["início", "FR", "saturação", "tiragens", "cianose", "febre", "alimentação"],
    suggestedQuestions: [
      "Há tiragem, batimento de asa nasal ou gemência?",
      "Qual a saturação e frequência respiratória?",
      "Há cianose, sonolência ou dificuldade para mamar/comer?",
      "Tem asma, prematuridade ou internações respiratórias?"
    ],
    redFlags: [
      "avaliar urgência se tiragem intensa, cianose, saturação baixa ou exaustão",
      "avaliar urgência se recusa alimentar ou sonolência"
    ],
    missingDataChecklist: ["FR", "saturação", "tiragens", "cianose", "estado geral", "alimentação"]
  }),
  complaintTemplate({
    id: "ped_irritabilidade",
    complaint: "Irritabilidade",
    aliases: ["choro", "choro inconsolável"],
    requiredFields: ["idade", "duração", "febre", "dor", "alimentação", "diurese", "trauma", "estado neurológico"],
    suggestedQuestions: [
      "Há quanto tempo está irritado ou chorando?",
      "Há febre, vômitos, trauma, queda ou sonolência?",
      "Está mamando/comendo e urinando normalmente?",
      "O choro é inconsolável ou alterna com períodos de melhora?"
    ],
    redFlags: [
      "avaliar urgência se choro inconsolável, sonolência, febre em lactente ou sinais neurológicos",
      "avaliar urgência se trauma, vômitos persistentes ou desidratação"
    ],
    missingDataChecklist: ["idade", "temperatura", "estado geral", "alimentação", "diurese", "trauma"]
  }),
  complaintTemplate({
    id: "ped_recusa_alimentar",
    complaint: "Recusa alimentar",
    aliases: ["não quer comer", "não mama", "recusa mamadeira"],
    requiredFields: ["idade", "duração", "hidratação", "diurese", "febre", "vômitos", "respiração", "perda de peso"],
    suggestedQuestions: [
      "Há quanto tempo está recusando alimentação?",
      "Quantas fraldas molhadas ou micções teve hoje?",
      "Há febre, vômitos, diarreia, dor ou dificuldade respiratória?",
      "Houve perda de peso ou prostração?"
    ],
    redFlags: [
      "avaliar urgência se lactente com baixa diurese, sonolência ou sinais de desidratação",
      "avaliar urgência se recusa alimentar associada a desconforto respiratório"
    ],
    missingDataChecklist: ["idade", "diurese", "hidratação", "febre", "peso", "respiração"]
  })
];

const psychiatryComplaintTemplates = [
  complaintTemplate({
    id: "psiq_ansiedade",
    complaint: "Ansiedade",
    aliases: ["crise de ansiedade", "pânico", "nervosismo"],
    requiredFields: ["início", "gatilhos", "sintomas físicos", "prejuízo funcional", "uso de substâncias", "risco suicida"],
    suggestedQuestions: [
      "Quando começou e quais gatilhos percebe?",
      "Há palpitações, falta de ar, tremores, sensação de morte ou evitação?",
      "Há prejuízo no trabalho, estudo, sono ou relações?",
      "Há uso de álcool, estimulantes, cannabis ou outras substâncias?",
      "Há pensamento de morte ou autoagressão?"
    ],
    redFlags: [
      "avaliar urgência se houver ideação suicida, autoagressão ou risco a terceiros",
      "avaliar urgência se sintomas físicos sugerirem instabilidade clínica"
    ],
    missingDataChecklist: ["risco suicida", "substâncias", "sono", "gatilhos", "funcionamento", "tratamento prévio"]
  }),
  complaintTemplate({
    id: "psiq_humor_deprimido",
    complaint: "Humor deprimido",
    aliases: ["depressão", "tristeza", "desânimo"],
    requiredFields: ["duração", "anedonia", "sono", "apetite", "energia", "culpa", "ideação suicida", "funcionamento"],
    suggestedQuestions: [
      "Há quanto tempo está com humor deprimido?",
      "Perdeu interesse ou prazer nas atividades?",
      "Como estão sono, apetite, energia e concentração?",
      "Há pensamento de morte, plano ou tentativa prévia?",
      "Há sintomas de mania/hipomania em algum período?"
    ],
    redFlags: [
      "avaliar urgência se houver ideação suicida com plano ou intenção",
      "avaliar urgência se incapacidade de autocuidado, psicose ou agitação importante"
    ],
    missingDataChecklist: ["risco suicida", "plano", "tentativas prévias", "mania", "psicose", "rede de apoio"]
  }),
  complaintTemplate({
    id: "psiq_ideacao_suicida",
    complaint: "Ideação suicida",
    aliases: ["pensamento suicida", "quer morrer", "autoextermínio"],
    requiredFields: ["ideação", "plano", "intenção", "meios disponíveis", "tentativas prévias", "proteção", "rede de apoio"],
    suggestedQuestions: [
      "Você tem pensado em morrer ou se machucar?",
      "Existe plano, intenção ou meio disponível?",
      "Já houve tentativa anterior?",
      "Está sozinho ou há alguém de confiança por perto?",
      "Há uso de álcool/substâncias, psicose, impulsividade ou agitação?"
    ],
    redFlags: [
      "avaliar urgência se houver plano, intenção, meio disponível ou tentativa recente",
      "avaliar urgência se houver psicose, intoxicação, agitação ou ausência de rede de apoio"
    ],
    missingDataChecklist: ["plano", "intenção", "meios", "tentativas", "rede de apoio", "substâncias"]
  }),
  complaintTemplate({
    id: "psiq_insonia",
    complaint: "Insônia",
    aliases: ["dificuldade para dormir", "sono ruim"],
    requiredFields: ["tipo", "duração", "rotina", "substâncias", "humor", "ansiedade", "risco suicida", "medicações"],
    suggestedQuestions: [
      "A dificuldade é para iniciar, manter ou despertar precoce?",
      "Há ronco, pausas respiratórias, dor, ansiedade ou humor deprimido?",
      "Usa cafeína, álcool, estimulantes ou telas à noite?",
      "Há pensamento de morte ou sintomas de mania/hipomania?"
    ],
    redFlags: [
      "avaliar urgência se insônia associada a ideação suicida, mania, psicose ou intoxicação",
      "avaliar urgência se privação grave de sono com desorganização"
    ],
    missingDataChecklist: ["risco suicida", "mania", "substâncias", "medicações", "apneia", "rotina de sono"]
  }),
  complaintTemplate({
    id: "psiq_uso_substancias",
    complaint: "Uso de substâncias",
    aliases: ["álcool", "drogas", "dependência química"],
    requiredFields: ["substância", "quantidade", "frequência", "último uso", "abstinência", "risco", "comorbidades"],
    suggestedQuestions: [
      "Qual substância usa, em que quantidade e com que frequência?",
      "Quando foi o último uso?",
      "Há sintomas de abstinência, intoxicação ou perda de controle?",
      "Houve prejuízos, acidentes, violência ou risco suicida?",
      "Usa mais de uma substância ou medicações sedativas?"
    ],
    redFlags: [
      "avaliar urgência se intoxicação, abstinência grave, confusão, convulsão ou risco suicida",
      "avaliar urgência se risco de violência, vulnerabilidade ou incapacidade de autocuidado"
    ],
    missingDataChecklist: ["substância", "último uso", "abstinência", "risco suicida", "comorbidades", "rede de apoio"]
  })
];

function genericSpecialtyTemplate(
  id: ClinicalSpecialtyId,
  specialty: string,
  commonChiefComplaints = ["dor", "febre", "alteração funcional", "seguimento", "resultado de exame"]
) {
  return makeTemplate({
    id,
    specialty,
    commonChiefComplaints,
    anamnesisTemplate: [
      "Queixa principal e contexto do atendimento",
      "História do problema atual com cronologia",
      "Antecedentes, cirurgias, alergias e medicações",
      "Sintomas associados e dados negativos relevantes",
      "Exame físico ou dados objetivos relatados",
      "Exames prévios e condutas já realizadas"
    ],
    requiredFields: [
      "queixa principal",
      "início e evolução",
      "sintomas associados",
      "antecedentes relevantes",
      "medicações",
      "alergias",
      "exame físico",
      "exames prévios"
    ],
    suggestedQuestions: [
      "Quando o quadro começou e como evoluiu?",
      "Quais sintomas associados estão presentes ou foram negados?",
      "Há antecedentes, cirurgias, alergias ou medicações em uso?",
      "Quais exames ou tratamentos já foram realizados?",
      "Há sinais de gravidade, piora rápida ou limitação funcional importante?"
    ],
    redFlags: [
      "avaliar urgência se houver instabilidade clínica, dor intensa ou piora rápida",
      "avaliar urgência se houver alteração de consciência, dispneia, sangramento ou déficit neurológico",
      "avaliar urgência se houver febre com queda do estado geral ou imunossupressão"
    ],
    soapInstructions: {
      subjective: ["relato do paciente", "HDA", "antecedentes e sintomas associados"],
      objective: ["exame físico relatado", "sinais vitais", "exames prévios quando informados"],
      assessment: ["problemas provisórios para revisão", "sinais de alerta presentes ou ausentes quando relatados"],
      plan: ["rascunho para revisão médica", "complementar anamnese e exame conforme lacunas"]
    },
    missingDataChecklist: [
      "sinais vitais",
      "alergias",
      "medicações",
      "antecedentes",
      "exame físico",
      "exames prévios",
      "sinais de gravidade"
    ],
    reviewChecklist: [
      "confirmar identificação",
      "revisar alergias e medicações",
      "validar sinais de gravidade",
      "conferir exames prévios",
      "revisar SOAP antes de salvar"
    ],
    safetyRules: commonSafetyRules,
    complaintTemplates: []
  });
}

export const clinicalTemplates: Record<ClinicalSpecialtyId, ClinicalTemplate> = {
  clinica_medica: makeTemplate({
    id: "clinica_medica",
    specialty: "Clínica médica",
    commonChiefComplaints: ["dor", "febre", "fadiga", "perda de peso", "tontura", "tosse", "dispneia"],
    anamnesisTemplate: [
      "Identificação e motivo principal da consulta",
      "História da doença atual com cronologia",
      "Revisão dirigida de sistemas",
      "Antecedentes pessoais e familiares",
      "Medicações em uso, alergias e hábitos",
      "Dados objetivos relatados ou aferidos"
    ],
    requiredFields: ["queixa principal", "início e evolução", "sintomas associados", "comorbidades", "medicações", "alergias", "sinais vitais"],
    suggestedQuestions: [
      "Quando o quadro começou e como evoluiu?",
      "Quais sintomas associados estão presentes ou foram negados?",
      "Quais medicações usa atualmente?",
      "Há alergias, comorbidades, cirurgias ou internações recentes?",
      "Há febre, perda ponderal, dispneia, dor intensa ou alteração funcional?"
    ],
    redFlags: [
      "avaliar urgência se alteração de consciência, hipotensão, dispneia importante ou dor intensa",
      "avaliar urgência se febre com queda do estado geral, rigidez de nuca ou imunossupressão",
      "avaliar urgência se perda ponderal importante, sangramento ou déficit neurológico"
    ],
    soapInstructions: {
      subjective: ["HDA cronológica", "sintomas associados", "antecedentes e hábitos relevantes"],
      objective: ["sinais vitais", "exame físico relatado", "exames prévios informados"],
      assessment: ["problemas clínicos provisórios", "sinais de alerta presentes ou ausentes quando relatados"],
      plan: ["rascunho para revisão médica", "complementar anamnese e exame conforme lacunas"]
    },
    missingDataChecklist: ["sinais vitais", "alergias", "medicações", "comorbidades", "exame físico", "sinais de gravidade"],
    reviewChecklist: ["confirmar identidade", "confirmar alergias", "revisar medicações", "validar red flags", "revisar SOAP antes de salvar"],
    safetyRules: commonSafetyRules,
    complaintTemplates: []
  }),
  pediatria: makeTemplate({
    id: "pediatria",
    specialty: "Pediatria",
    commonChiefComplaints: ["febre", "tosse", "vômitos/diarreia", "dificuldade respiratória", "irritabilidade", "recusa alimentar"],
    anamnesisTemplate: [
      "Identificação da criança e responsável",
      "Queixa principal pelo responsável/paciente",
      "HDA com evolução e sinais de gravidade",
      "Idade, peso, alimentação, hidratação, diurese e evacuações",
      "Vacinação, desenvolvimento e antecedentes perinatais",
      "Medicações, alergias e contexto familiar"
    ],
    requiredFields: ["idade", "peso", "responsável", "temperatura", "hidratação/diurese", "vacinação", "alergias", "estado geral"],
    suggestedQuestions: [
      "Qual a idade e o peso atual?",
      "Como estão aceitação alimentar, hidratação e diurese?",
      "A vacinação está em dia?",
      "Há sonolência, irritabilidade persistente ou desconforto respiratório?",
      "Quais medicações foram usadas?"
    ],
    redFlags: [
      "avaliar urgência se lactente jovem com febre",
      "avaliar urgência se desconforto respiratório, cianose, prostração ou desidratação",
      "avaliar urgência se convulsão, rigidez de nuca, petéquias ou recusa alimentar importante"
    ],
    soapInstructions: {
      subjective: ["relato do responsável", "HDA", "alimentação, sono, eliminações e vacinação"],
      objective: ["peso", "temperatura", "estado geral", "sinais de hidratação/respiração quando relatados"],
      assessment: ["problemas pediátricos provisórios", "red flags como avaliar urgência"],
      plan: ["rascunho para revisão pediátrica", "complementar anamnese e exame antes de decisão"]
    },
    missingDataChecklist: ["peso", "temperatura", "vacinação", "hidratação", "diurese", "estado geral", "alergias"],
    reviewChecklist: ["confirmar responsável", "revisar peso/doses antes de qualquer prescrição externa", "validar sinais de gravidade", "confirmar vacinação"],
    safetyRules: commonSafetyRules,
    complaintTemplates: pediatricsComplaintTemplates
  }),
  ginecologia_obstetricia: makeTemplate({
    id: "ginecologia_obstetricia",
    specialty: "Ginecologia e obstetrícia",
    commonChiefComplaints: ["dor pélvica", "sangramento vaginal", "atraso menstrual", "gestante com dor", "perda de líquido", "corrimento"],
    anamnesisTemplate: [
      "Queixa principal e HDA ginecológica/obstétrica",
      "DUM, ciclo menstrual e possibilidade de gestação",
      "História obstétrica",
      "Contracepção e vida sexual quando pertinente",
      "Sangramento, corrimento, dor pélvica e sintomas urinários",
      "Exames, rastreamentos, medicações e alergias"
    ],
    requiredFields: ["DUM", "possibilidade de gestação", "história obstétrica", "sangramento", "dor pélvica", "corrimento", "contracepção", "alergias"],
    suggestedQuestions: [
      "Qual foi a data da última menstruação?",
      "Há possibilidade de gestação?",
      "Há sangramento, corrimento, odor, prurido ou dor pélvica?",
      "Qual método contraceptivo usa?",
      "Há histórico de gestação, parto, aborto ou complicações?"
    ],
    redFlags: [
      "avaliar urgência se gestante com dor, sangramento ou perda de líquido",
      "avaliar urgência se dor pélvica intensa com síncope, febre ou instabilidade",
      "avaliar urgência se sangramento vaginal intenso ou sinais de choque"
    ],
    soapInstructions: {
      subjective: ["HDA ginecológica/obstétrica", "DUM", "história menstrual e obstétrica"],
      objective: ["sinais vitais", "exame ginecológico/obstétrico relatado", "exames prévios"],
      assessment: ["problemas ginecológicos/obstétricos provisórios", "lacunas sobre gestação e urgência"],
      plan: ["rascunho para revisão médica", "não definir conduta obstétrica autônoma"]
    },
    missingDataChecklist: ["DUM", "gestação", "história obstétrica", "sangramento", "dor pélvica", "corrimento", "sinais vitais"],
    reviewChecklist: ["confirmar DUM", "confirmar gestação", "validar sangramento/dor", "revisar sinais vitais", "revisar necessidade de avaliação presencial"],
    safetyRules: commonSafetyRules,
    complaintTemplates: gynecologyComplaintTemplates
  }),
  ortopedia: makeTemplate({
    id: "ortopedia",
    specialty: "Ortopedia",
    commonChiefComplaints: ["dor articular", "trauma", "entorse", "lombalgia", "fratura suspeita", "limitação funcional"],
    anamnesisTemplate: [
      "Queixa musculoesquelética principal",
      "Mecanismo de trauma ou início insidioso",
      "Localização, intensidade, irradiação e evolução",
      "Capacidade funcional e apoio",
      "Sinais neurovasculares",
      "Antecedentes ortopédicos, cirurgias e imagem prévia"
    ],
    requiredFields: ["local da dor", "mecanismo", "tempo de evolução", "capacidade de apoio", "parestesia", "perda de força", "deformidade", "imagem"],
    suggestedQuestions: [
      "Houve trauma? Qual foi o mecanismo?",
      "Consegue apoiar, caminhar ou movimentar o segmento?",
      "Há formigamento, perda de força, palidez ou alteração de temperatura?",
      "Há deformidade, edema ou hematoma?",
      "Já fez raio-X, ultrassom ou ressonância?"
    ],
    redFlags: [
      "avaliar urgência se déficit neurovascular, deformidade importante ou dor desproporcional",
      "avaliar urgência se trauma de alta energia, ferida exposta ou incapacidade de apoio",
      "avaliar urgência se febre com dor articular intensa"
    ],
    soapInstructions: {
      subjective: ["dor, mecanismo e funcionalidade", "sintomas neurovasculares"],
      objective: ["inspeção, mobilidade, status neurovascular e exames se relatados"],
      assessment: ["problema musculoesquelético provisório", "red flags como avaliar urgência"],
      plan: ["rascunho para revisão ortopédica", "não definir imobilização/conduta final sem avaliação"]
    },
    missingDataChecklist: ["mecanismo", "capacidade funcional", "exame neurovascular", "deformidade", "edema", "imagem", "escala de dor"],
    reviewChecklist: ["confirmar mecanismo", "confirmar neurovascular", "revisar imagem", "validar capacidade de apoio", "revisar sinais de urgência"],
    safetyRules: commonSafetyRules,
    complaintTemplates: []
  }),
  cardiologia: makeTemplate({
    id: "cardiologia",
    specialty: "Cardiologia",
    commonChiefComplaints: ["dor torácica", "palpitações", "dispneia", "síncope", "edema"],
    anamnesisTemplate: [
      "Queixa cardiovascular principal",
      "Cronologia e caracterização do sintoma",
      "Sintomas associados cardiovasculares e respiratórios",
      "Fatores de risco e antecedentes cardiovasculares",
      "Medicações, adesão, alergias e substâncias",
      "Sinais vitais, ECG e exames prévios quando disponíveis"
    ],
    requiredFields: ["início", "duração", "irradiação", "dispneia", "sudorese", "náuseas", "antecedentes cardiovasculares", "PA/FC"],
    suggestedQuestions: [
      "Quando começou e quanto tempo durou?",
      "Há irradiação, dispneia, sudorese, náuseas, síncope ou palpitações?",
      "Piora com esforço ou melhora com repouso?",
      "Há hipertensão, diabetes, tabagismo, dislipidemia ou cardiopatia?",
      "Há ECG, PA, FC e saturação disponíveis?"
    ],
    redFlags: [
      "avaliar urgência se dor torácica em repouso ou com instabilidade",
      "avaliar urgência se síncope, dispneia importante, hipotensão ou ECG alterado",
      "avaliar urgência se palpitação com síncope ou dor torácica"
    ],
    soapInstructions: {
      subjective: ["caracterização cardiovascular", "fatores de risco", "antecedentes e medicações"],
      objective: ["PA, FC, saturação, ausculta, ECG e exames se informados"],
      assessment: ["problemas cardiovasculares provisórios", "red flags como avaliar urgência"],
      plan: ["rascunho para revisão médica", "não definir conduta cardiológica autônoma"]
    },
    missingDataChecklist: ["início", "duração", "irradiação", "dispneia", "sudorese", "náuseas", "sinais vitais", "ECG"],
    reviewChecklist: ["confirmar sintomas de urgência", "confirmar sinais vitais", "revisar ECG/exames", "confirmar fatores de risco", "validar necessidade de avaliação imediata"],
    safetyRules: commonSafetyRules,
    complaintTemplates: cardiologyComplaintTemplates
  }),
  psiquiatria: makeTemplate({
    id: "psiquiatria",
    specialty: "Psiquiatria",
    commonChiefComplaints: ["ansiedade", "humor deprimido", "ideação suicida", "insônia", "uso de substâncias"],
    anamnesisTemplate: [
      "Queixa principal e contexto psicossocial",
      "História do episódio atual",
      "Humor, ansiedade, sono, apetite, energia e cognição",
      "Risco de auto/heteroagressão",
      "Uso de substâncias",
      "Antecedentes psiquiátricos, tratamentos e rede de apoio"
    ],
    requiredFields: ["risco suicida", "risco a terceiros", "uso de substâncias", "sono", "apetite", "tratamentos prévios", "rede de apoio"],
    suggestedQuestions: [
      "Há pensamento de morte, ideação suicida, plano ou tentativa prévia?",
      "Há risco de agressão a terceiros?",
      "Como estão sono, apetite, energia e concentração?",
      "Há uso de álcool, cannabis, estimulantes ou outras substâncias?",
      "Já fez tratamento psiquiátrico ou psicoterapia?"
    ],
    redFlags: [
      "avaliar urgência se ideação suicida com plano, intenção ou meio disponível",
      "avaliar urgência se risco a terceiros, psicose, intoxicação ou abstinência grave",
      "avaliar urgência se incapacidade de autocuidado ou agitação intensa"
    ],
    soapInstructions: {
      subjective: ["relato do paciente", "sintomas afetivos/ansiosos/psicóticos", "contexto e funcionamento"],
      objective: ["exame do estado mental quando relatado", "comportamento observado", "risco informado"],
      assessment: ["hipóteses sindrômicas/problemas provisórios", "risco como avaliar urgência"],
      plan: ["rascunho para revisão psiquiátrica", "não prescrever autonomamente"]
    },
    missingDataChecklist: ["ideação suicida", "plano", "risco a terceiros", "substâncias", "estado mental", "rede de apoio"],
    reviewChecklist: ["confirmar risco suicida", "confirmar risco a terceiros", "revisar substâncias", "validar rede de apoio", "revisar plano de segurança com médico"],
    safetyRules: commonSafetyRules,
    complaintTemplates: psychiatryComplaintTemplates
  }),
  dermatologia: makeTemplate({
    id: "dermatologia",
    specialty: "Dermatologia",
    commonChiefComplaints: ["lesão de pele", "prurido", "manchas", "ferida", "queda de cabelo", "erupção cutânea"],
    anamnesisTemplate: [
      "Queixa cutânea principal",
      "Localização, distribuição e evolução",
      "Morfologia descrita e sintomas associados",
      "Exposições, medicamentos, cosméticos e alergênicos",
      "Antecedentes dermatológicos e familiares",
      "Fotos, exames ou biópsias prévias"
    ],
    requiredFields: ["localização", "tempo de evolução", "morfologia", "prurido/dor", "sangramento/secreção", "exposições", "medicações", "alergias"],
    suggestedQuestions: [
      "Onde começou e como se espalhou?",
      "Coça, dói, sangra ou elimina secreção?",
      "Houve novo medicamento, cosmético, alimento ou exposição ocupacional?",
      "Há febre ou comprometimento de mucosas?",
      "Já teve lesão semelhante?"
    ],
    redFlags: [
      "avaliar urgência se febre, mucosas acometidas, bolhas extensas ou dor intensa",
      "avaliar urgência se lesão rapidamente progressiva, necrose, púrpura ou sinais sistêmicos",
      "avaliar urgência se reação cutânea após nova medicação com sintomas gerais"
    ],
    soapInstructions: {
      subjective: ["cronologia e sintomas da lesão", "exposições e tratamentos prévios"],
      objective: ["morfologia, localização, distribuição, fotos e exames se informados"],
      assessment: ["problemas dermatológicos provisórios", "red flags como avaliar urgência"],
      plan: ["rascunho para revisão dermatológica", "não definir terapêutica autônoma"]
    },
    missingDataChecklist: ["morfologia", "localização", "distribuição", "mucosas", "febre", "exposições", "medicações", "foto/exame"],
    reviewChecklist: ["confirmar mucosas", "confirmar nova medicação", "revisar foto/exame", "validar sinais sistêmicos", "revisar alergias"],
    safetyRules: commonSafetyRules,
    complaintTemplates: []
  }),
  urgencia_emergencia: makeTemplate({
    id: "urgencia_emergencia",
    specialty: "Urgência e emergência",
    commonChiefComplaints: ["dor torácica aguda", "déficit neurológico", "trauma", "dispneia", "dor abdominal aguda", "febre com sinais de gravidade"],
    anamnesisTemplate: [
      "Queixa principal e prioridade clínica",
      "ABCDE e sinais vitais",
      "Cronologia do evento agudo",
      "Sintomas de gravidade",
      "Comorbidades, medicações e alergias",
      "Intervenções prévias e necessidade de reavaliação"
    ],
    requiredFields: ["tempo de início", "sinais vitais", "nível de consciência", "dor/intensidade", "dispneia", "sangramento", "alergias", "medicações"],
    suggestedQuestions: [
      "Qual foi o horário exato de início?",
      "Há alteração de consciência, dispneia, dor intensa ou sangramento?",
      "Quais são PA, FC, FR, saturação, temperatura e glicemia?",
      "Tem alergias, comorbidades ou usa anticoagulante?",
      "Recebeu alguma intervenção antes da chegada?"
    ],
    redFlags: [
      "avaliar urgência se alteração de ABCDE, instabilidade ou rebaixamento de consciência",
      "avaliar urgência se dor torácica aguda, déficit neurológico súbito, trauma grave ou dispneia em repouso",
      "avaliar urgência se febre com hipotensão, confusão, imunossupressão ou sinais meníngeos"
    ],
    soapInstructions: {
      subjective: ["relato breve e cronológico do evento agudo", "sintomas de gravidade"],
      objective: ["ABCDE, sinais vitais, escala de dor, glicemia e exame dirigido se informados"],
      assessment: ["problemas provisórios por prioridade", "risco/gravidade sem diagnóstico definitivo"],
      plan: ["rascunho para revisão imediata", "reavaliação seriada e complementação de dados"]
    },
    missingDataChecklist: ["ABCDE", "sinais vitais", "nível de consciência", "horário de início", "alergias", "medicações", "glicemia"],
    reviewChecklist: ["confirmar ABCDE", "confirmar sinais vitais", "validar horário de início", "revisar alergias/medicações", "revisar necessidade de avaliação imediata"],
    safetyRules: commonSafetyRules,
    complaintTemplates: emergencyComplaintTemplates
  }),
  acupuntura: genericSpecialtyTemplate("acupuntura", "Acupuntura", ["dor crônica", "cefaleia", "lombalgia", "ansiedade", "náuseas"]),
  alergia_imunologia: genericSpecialtyTemplate("alergia_imunologia", "Alergia e imunologia", ["rinite", "urticária", "asma", "alergia medicamentosa", "anafilaxia prévia"]),
  anestesiologia: genericSpecialtyTemplate("anestesiologia", "Anestesiologia", ["avaliação pré-anestésica", "dor perioperatória", "histórico anestésico", "alergias", "comorbidades"]),
  angiologia: genericSpecialtyTemplate("angiologia", "Angiologia", ["edema", "dor em membros", "varizes", "alteração de cor", "ferida vascular"]),
  cancerologia: genericSpecialtyTemplate("cancerologia", "Cancerologia", ["seguimento oncológico", "perda de peso", "dor", "efeito adverso", "resultado de exame"]),
  cirurgia_cardiovascular: genericSpecialtyTemplate("cirurgia_cardiovascular", "Cirurgia cardiovascular", ["avaliação cirúrgica", "dor torácica", "dispneia", "valvopatia", "pós-operatório"]),
  cirurgia_geral: genericSpecialtyTemplate("cirurgia_geral", "Cirurgia geral", ["dor abdominal", "hérnia", "pós-operatório", "ferida operatória", "náuseas/vômitos"]),
  cirurgia_pediatrica: genericSpecialtyTemplate("cirurgia_pediatrica", "Cirurgia pediátrica", ["dor abdominal infantil", "hérnia", "fimose", "malformação", "pós-operatório"]),
  cirurgia_plastica: genericSpecialtyTemplate("cirurgia_plastica", "Cirurgia plástica", ["ferida", "cicatriz", "queimadura", "reconstrução", "pós-operatório"]),
  cirurgia_toracica: genericSpecialtyTemplate("cirurgia_toracica", "Cirurgia torácica", ["dor torácica", "dispneia", "nódulo pulmonar", "derrame pleural", "pós-operatório"]),
  cirurgia_vascular: genericSpecialtyTemplate("cirurgia_vascular", "Cirurgia vascular", ["dor em membro", "edema", "ferida vascular", "varizes", "isquemia"]),
  coloproctologia: genericSpecialtyTemplate("coloproctologia", "Coloproctologia", ["sangramento anal", "dor anal", "constipação", "diarreia", "hemorroidas"]),
  endocrinologia_metabologia: genericSpecialtyTemplate("endocrinologia_metabologia", "Endocrinologia e metabologia", ["diabetes", "tireoide", "obesidade", "alteração hormonal", "dislipidemia"]),
  gastroenterologia: genericSpecialtyTemplate("gastroenterologia", "Gastroenterologia", ["dor abdominal", "refluxo", "diarreia", "constipação", "náuseas/vômitos"]),
  geriatria: genericSpecialtyTemplate("geriatria", "Geriatria", ["queda", "confusão", "fragilidade", "polifarmácia", "perda funcional"]),
  hematologia_hemoterapia: genericSpecialtyTemplate("hematologia_hemoterapia", "Hematologia e hemoterapia", ["anemia", "sangramento", "trombose", "linfonodos", "alteração de hemograma"]),
  homeopatia: genericSpecialtyTemplate("homeopatia", "Homeopatia", ["queixa crônica", "seguimento", "sono", "dor", "sintomas recorrentes"]),
  infectologia: genericSpecialtyTemplate("infectologia", "Infectologia", ["febre", "infecção recorrente", "IST", "ferida infectada", "exposição ocupacional"]),
  mastologia: genericSpecialtyTemplate("mastologia", "Mastologia", ["nódulo mamário", "dor mamária", "descarga papilar", "alteração de pele", "rastreamento"]),
  medicina_de_familia: genericSpecialtyTemplate("medicina_de_familia", "Medicina de família e comunidade", ["seguimento longitudinal", "dor", "prevenção", "comorbidades", "saúde mental"]),
  medicina_do_trabalho: genericSpecialtyTemplate("medicina_do_trabalho", "Medicina do trabalho", ["exame ocupacional", "acidente de trabalho", "dor relacionada ao trabalho", "exposição ocupacional", "retorno ao trabalho"]),
  medicina_esportiva: genericSpecialtyTemplate("medicina_esportiva", "Medicina esportiva", ["lesão esportiva", "dor ao treino", "retorno ao esporte", "fadiga", "avaliação física"]),
  medicina_fisica_reabilitacao: genericSpecialtyTemplate("medicina_fisica_reabilitacao", "Medicina física e reabilitação", ["dor crônica", "limitação funcional", "reabilitação", "espasticidade", "fraqueza"]),
  medicina_intensiva: genericSpecialtyTemplate("medicina_intensiva", "Medicina intensiva", ["instabilidade", "sepse", "insuficiência respiratória", "choque", "suporte intensivo"]),
  medicina_legal_pericia: genericSpecialtyTemplate("medicina_legal_pericia", "Medicina legal e perícia médica", ["perícia", "nexo causal", "incapacidade", "lesão corporal", "relatório médico"]),
  medicina_nuclear: genericSpecialtyTemplate("medicina_nuclear", "Medicina nuclear", ["cintilografia", "PET-CT", "tireoide", "dor óssea", "seguimento oncológico"]),
  medicina_preventiva_social: genericSpecialtyTemplate("medicina_preventiva_social", "Medicina preventiva e social", ["rastreamento", "vacinação", "risco cardiovascular", "saúde coletiva", "prevenção"]),
  nefrologia: genericSpecialtyTemplate("nefrologia", "Nefrologia", ["doença renal", "edema", "hipertensão", "alteração de creatinina", "diálise"]),
  neurocirurgia: genericSpecialtyTemplate("neurocirurgia", "Neurocirurgia", ["cefaleia", "trauma craniano", "dor lombar", "déficit neurológico", "tumor do sistema nervoso"]),
  neurologia: genericSpecialtyTemplate("neurologia", "Neurologia", ["cefaleia", "convulsão", "tontura", "fraqueza", "alteração de memória"]),
  oftalmologia: genericSpecialtyTemplate("oftalmologia", "Oftalmologia", ["dor ocular", "baixa visão", "olho vermelho", "trauma ocular", "secreção"]),
  otorrinolaringologia: genericSpecialtyTemplate("otorrinolaringologia", "Otorrinolaringologia", ["dor de garganta", "rinossinusite", "otalgia", "tontura", "perda auditiva"]),
  patologia: genericSpecialtyTemplate("patologia", "Patologia", ["resultado anatomopatológico", "biópsia", "lesão", "seguimento", "correlação clínica"]),
  patologia_clinica_medicina_laboratorial: genericSpecialtyTemplate("patologia_clinica_medicina_laboratorial", "Patologia clínica e medicina laboratorial", ["exame alterado", "hemograma", "bioquímica", "sorologia", "controle laboratorial"]),
  pneumologia: genericSpecialtyTemplate("pneumologia", "Pneumologia", ["tosse", "dispneia", "asma", "DPOC", "nódulo pulmonar"]),
  radiologia_diagnostico_imagem: genericSpecialtyTemplate("radiologia_diagnostico_imagem", "Radiologia e diagnóstico por imagem", ["laudo de imagem", "achado incidental", "dor", "trauma", "seguimento de exame"]),
  radioterapia: genericSpecialtyTemplate("radioterapia", "Radioterapia", ["planejamento radioterápico", "efeito adverso", "dor", "seguimento oncológico", "lesão de pele"]),
  reumatologia: genericSpecialtyTemplate("reumatologia", "Reumatologia", ["dor articular", "rigidez matinal", "edema articular", "autoimunidade", "fadiga"]),
  urologia: genericSpecialtyTemplate("urologia", "Urologia", ["dor lombar", "sintoma urinário", "hematúria", "próstata", "cólica renal"])
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getClinicalTemplate(id: ClinicalSpecialtyId) {
  return clinicalTemplates[id];
}

export function getComplaintTemplate(
  specialtyId: ClinicalSpecialtyId,
  chiefComplaint: string
): ComplaintTemplate | null {
  const normalizedComplaint = normalizeText(chiefComplaint);

  if (!normalizedComplaint) {
    return null;
  }

  const template = clinicalTemplates[specialtyId];

  return (
    template.complaintTemplates.find((complaint) => {
      const labels = [complaint.complaint, ...complaint.aliases].map(normalizeText);
      return labels.some(
        (label) =>
          normalizedComplaint.includes(label) || label.includes(normalizedComplaint)
      );
    }) ?? null
  );
}

export function getTemplateGuidance(
  specialtyId: ClinicalSpecialtyId,
  chiefComplaint: string
) {
  const template = getClinicalTemplate(specialtyId);
  const complaint = getComplaintTemplate(specialtyId, chiefComplaint);

  return {
    template,
    complaint,
    suggestedQuestions: complaint?.suggestedQuestions ?? template.suggestedQuestions,
    missingDataChecklist: complaint?.missingDataChecklist ?? template.missingDataChecklist,
    redFlags: complaint?.redFlags ?? template.redFlags,
    requiredFields: complaint?.requiredFields ?? template.requiredFields,
    safetyRules: complaint?.safetyRules ?? template.safetyRules
  };
}

export function renderClinicalTemplateForPrompt(template: ClinicalTemplate) {
  const complaintSpecific = template.complaintTemplates.length
    ? template.complaintTemplates
        .map(
          (item) =>
            [
              `Queixa: ${item.complaint}`,
              `Campos: ${item.requiredFields.join(", ")}`,
              `Perguntas: ${item.suggestedQuestions.join(" | ")}`,
              `Red flags: ${item.redFlags.join(" | ")}`,
              `Lacunas: ${item.missingDataChecklist.join(" | ")}`
            ].join("\n")
        )
        .join("\n\n")
    : "nao informado";

  return [
    `Especialidade: ${template.specialty}`,
    `Estrutura de anamnese: ${template.anamnesisTemplate.join(" | ")}`,
    `Queixas comuns: ${template.commonChiefComplaints.join(" | ")}`,
    `Campos obrigatorios sugeridos: ${template.requiredFields.join(" | ")}`,
    `Perguntas complementares sugeridas: ${template.suggestedQuestions.join(" | ")}`,
    `Red flags como avaliar urgencia: ${template.redFlags.join(" | ")}`,
    `SOAP - Subjetivo: ${template.soapInstructions.subjective.join(" | ")}`,
    `SOAP - Objetivo: ${template.soapInstructions.objective.join(" | ")}`,
    `SOAP - Avaliacao: ${template.soapInstructions.assessment.join(" | ")}`,
    `SOAP - Plano: ${template.soapInstructions.plan.join(" | ")}`,
    `Checklist antes de revisar: ${template.reviewChecklist.join(" | ")}`,
    `Checklist de dados ausentes: ${template.missingDataChecklist.join(" | ")}`,
    `Regras de seguranca: ${template.safetyRules.join(" | ")}`,
    `Queixas especificas: ${complaintSpecific}`
  ].join("\n");
}
