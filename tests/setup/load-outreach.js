import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function loadScript(relativePath) {
  const code = readFileSync(join(root, relativePath), 'utf8');
  // eslint-disable-next-line no-eval
  (0, eval)(code);
}

if (!globalThis.Outreach?.TemplateEngine) {
  loadScript('utils/outreach/config/outreachConfig.js');
  loadScript('utils/outreach/config/issueDefinitions.js');
  loadScript('utils/outreach/config/issueContextTemplates.js');
  loadScript('utils/outreach/config/issueMergeGroups.js');
  loadScript('utils/outreach/config/issueCategories.js');
  loadScript('utils/outreach/tones/toneConfig.js');
  loadScript('utils/outreach/templates/intros.js');
  loadScript('utils/outreach/templates/compliments.js');
  loadScript('utils/outreach/templates/observations.js');
  loadScript('utils/outreach/templates/problems.js');
  loadScript('utils/outreach/templates/transitions.js');
  loadScript('utils/outreach/templates/ctas.js');
  loadScript('utils/outreach/generators/randomizer.js');
  loadScript('utils/outreach/generators/randomizerEngine.js');
  loadScript('utils/outreach/generators/imperfectionEngine.js');
  loadScript('utils/outreach/generators/anticlicheScorer.js');
  loadScript('utils/outreach/generators/subjectLineEngine.js');
  loadScript('utils/outreach/compliments/complimentSignals.js');
  loadScript('utils/outreach/compliments/complimentMappings.js');
  loadScript('utils/outreach/compliments/complimentCompatibility.js');
  loadScript('utils/outreach/compliments/complimentBuilder.js');
  loadScript('utils/outreach/builders/contextualMessageBuilder.js');
  loadScript('utils/outreach/generators/templateEngine.js');
  loadScript('utils/outreach/builders/outreachBuilder.js');
}
