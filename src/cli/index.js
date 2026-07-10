const CLICommands = require('./Commands');
const Options = require('./Options');
const Output = require('./Output');

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    console.log(Options.usage());
    process.exit(0);
  }

  const opts = Options.parse(args);

  if (!opts.command && opts.input) {
    opts.command = opts.input;
    opts.input = process.argv.slice(3).find(a => !a.startsWith('-'));
  }

  try {
    const commands = new CLICommands();

    switch (opts.command) {
      case 'find': {
        if (!opts.input) throw new Error('File path required');
        const cards = await commands.findCards(opts.input, {
          json: opts.json,
          pattern: opts.pattern ? [opts.pattern] : undefined
        });
        if (!opts.json) Output.success('Found ' + cards.length + ' cards');
        break;
      }

      case 'edit': {
        if (!opts.input) throw new Error('File path required');
        let operations = [];
        try {
          operations = JSON.parse(opts.content || process.argv[process.argv.indexOf(opts.command) + 2] || '[]');
        } catch {
          if (opts.transformer) {
            operations = [{ type: opts.transformer, oldClass: opts.pattern, newClass: opts.content || 'modified', strategy: 'replace' }];
          } else {
            operations = [{ type: 'class', oldClass: opts.pattern, newClass: opts.content || 'modified', strategy: 'replace' }];
          }
        }
        if (!Array.isArray(operations)) operations = [operations];

        opts.index !== null
          ? await commands.editCard(opts.input, opts.index, opts.content, { save: !opts.dryRun, output: opts.output })
          : await commands.batchEdit(opts.input, operations, { save: !opts.dryRun, output: opts.output });

        if (!opts.dryRun) Output.success('Saved changes');
        else Output.info('Dry run - no changes saved');
        break;
      }

      case 'batch': {
        if (!opts.input) throw new Error('File path required');
        const opsFile = process.argv[process.argv.indexOf('batch') + 2];
        let batchOps = [];
        if (opsFile && opsFile !== opts.input) {
          batchOps = require(require('path').resolve(opsFile));
        }
        await commands.batchEdit(opts.input, batchOps, { save: !opts.dryRun, output: opts.output });
        if (!opts.dryRun) Output.success('Batch edit saved');
        break;
      }

      case 'validate': {
        if (!opts.input) throw new Error('File path required');
        await commands.validate(opts.input);
        break;
      }

      case 'diff': {
        if (!opts.input) throw new Error('File path required');
        await commands.diff(opts.input);
        break;
      }

      case 'ai': {
        if (!opts.input) throw new Error('File path required');
        const AIIntegration = require('../ai/AIIntegration');
        const prompt = opts.content || opts.pattern || process.argv[process.argv.indexOf('ai') + 2];
        if (!prompt) throw new Error('AI prompt required');

        const ai = new AIIntegration({ apiKey: process.env.OPENAI_API_KEY });
        const fs = require('fs').promises;
        const code = await fs.readFile(opts.input, 'utf8');
        const result = await ai.editWithAI(code, prompt);

        if (result.success) {
          Output.success('AI edit completed (confidence: ' + Math.round((result.confidence || 0) * 100) + '%)');
          if (result.code) {
            await fs.writeFile(opts.output || opts.input, result.code, 'utf8');
            Output.success('Saved AI result');
          }
        } else {
          Output.error('AI edit failed: ' + (result.error || 'unknown'));
        }
        break;
      }

      case 'stats': {
        if (!opts.input) throw new Error('File path required');
        await commands.stats(opts.input);
        break;
      }

      default:
        Output.error('Unknown command: ' + opts.command);
        console.log(Options.usage());
        process.exit(1);
    }
  } catch (error) {
    Output.error(error.message);
    process.exit(1);
  }
}

main();
