const ASTEditor = require('../core/ASTEditor');
const CardDetector = require('../detectors/CardDetector');
const chalk = require('chalk');
const Output = require('./Output');

class CLICommands {
  constructor() {
    this.editor = null;
  }

  async findCards(filePath, options = {}) {
    this.editor = new ASTEditor();
    await this.editor.load(filePath);

    const detector = new CardDetector(options);
    const cards = detector.detect(this.editor.state.ast);

    if (options.json) {
      console.log(JSON.stringify(cards, null, 2));
    } else {
      this._printCards(cards);
    }

    return cards;
  }

  async editCard(filePath, index, newContent, options = {}) {
    this.editor = new ASTEditor();
    await this.editor.load(filePath);

    const detector = new CardDetector();
    const cards = detector.detect(this.editor.state.ast);

    if (index >= cards.length) {
      throw new Error('Card ' + index + ' not found. Found ' + cards.length + ' cards.');
    }

    const card = cards[index];
    const operation = { type: 'replaceFunction', path: card.ast, newContent };

    const results = await this.editor.transform([operation]);

    if (options.save !== false) {
      await this.editor.save(options.output);
    }

    this._printEditResult(results);
    return results;
  }

  async batchEdit(filePath, operations, options = {}) {
    this.editor = new ASTEditor();
    await this.editor.load(filePath);

    const results = await this.editor.transform(operations);

    if (options.save !== false) {
      await this.editor.save(options.output);
    }

    this._printBatchResult(results);
    return results;
  }

  async validate(filePath) {
    this.editor = new ASTEditor({ validate: true });
    await this.editor.load(filePath);

    const results = await this.editor.validate();
    this._printValidation(results);
    return results;
  }

  async diff(filePath) {
    this.editor = new ASTEditor();
    await this.editor.load(filePath);

    const diff = this.editor.getDiff();
    this._printDiff(diff);
    return diff;
  }

  async stats(filePath) {
    this.editor = new ASTEditor();
    await this.editor.load(filePath);

    const stats = {
      size: this.editor.state.currentCode.length,
      nodes: this.editor.countNodes(),
      operations: this.editor.state.operations.length,
      metrics: this.editor.getMetrics()
    };

    this._printStats(stats);
    return stats;
  }

  _printCards(cards) {
    Output.info('Found ' + cards.length + ' card(s)');
    cards.forEach((card, i) => {
      console.log('  Card ' + i + ': ' + (card.name || 'anonymous'));
      console.log('    Type: ' + (card.type || 'function'));
      if (card.code) {
        console.log('    Code: ' + card.code.substring(0, 100) + '...');
      }
    });
  }

  _printEditResult(results) {
    Output.success('Edit completed');
    results.forEach((r, i) => {
      console.log('  Operation ' + (i + 1) + ': ' + r.type + ' (' + r.count + ' modifications)');
    });
  }

  _printBatchResult(results) {
    const total = results.reduce((s, r) => s + r.count, 0);
    Output.success('Batch edit completed: ' + results.length + ' ops, ' + total + ' modifications');
  }

  _printValidation(results) {
    Output.info('Validation results');
    for (const result of results) {
      const status = result.valid ? chalk.green('PASS') : chalk.red('FAIL');
      console.log('  ' + status + ' [' + (result.type || 'unknown') + ']');
      if (result.error) console.log('    Error: ' + result.error);
      if (result.errors && result.errors.length) {
        result.errors.forEach(e => console.log('    - ' + e));
      }
      if (result.warnings && result.warnings.length) {
        result.warnings.forEach(w => console.log('    Warning: ' + w));
      }
    }
  }

  _printDiff(diff) {
    console.log('  Original: ' + diff.original.length + ' bytes');
    console.log('  Modified: ' + diff.modified.length + ' bytes');
    console.log(chalk.green('  Additions: ' + diff.additions));
    console.log(chalk.red('  Deletions: ' + diff.deletions));
    console.log('  Total changes: ' + diff.changes);
  }

  _printStats(stats) {
    console.log('  Size: ' + stats.size + ' bytes');
    console.log('  AST Nodes: ' + stats.nodes);
    console.log('  Operations: ' + stats.operations);
    if (stats.metrics) {
      for (const [key, val] of Object.entries(stats.metrics)) {
        console.log('  ' + key + ': ' + JSON.stringify(val));
      }
    }
  }
}

module.exports = CLICommands;
