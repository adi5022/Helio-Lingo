import { createNodeEngine } from '../src/node.js';
const { translate } = createNodeEngine();
for (const text of ['Check the earthing connection.', 'The system is not earthed.', 'The system is not connected to earthing.', 'The system has no earthing.', 'Inspect the earthing wire.', 'Do not touch the energized wire.', 'Do not touch the wire carrying electricity.', 'Do not touch parts carrying electric current.', 'The electrical load is high today.', 'Disconnect the electrical load first.', 'There is an extra billing fee this month.'])
  for (const tl of ['ml', 'hi']) console.log(tl, text, '=>', (await translate({ text, sourceLanguage: 'en', targetLanguage: tl })).text);
