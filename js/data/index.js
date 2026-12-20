// Registre des banques de questions.
// Ajouter une banque : créer js/data/<famille>.js exportant un tableau de
// questions, l'importer ici et l'ajouter à BANKS sous l'id de la famille
// déclarée dans js/config.js.
import { reasoningBank } from './reasoning.js';
import { numericBank } from './numeric.js';
import { verbalBank } from './verbal.js';
import { memoryBank } from './memory.js';
import { speedBank } from './speed.js';

export const BANKS = {
  reasoning: reasoningBank,
  numeric: numericBank,
  verbal: verbalBank,
  memory: memoryBank,
  speed: speedBank,
};
