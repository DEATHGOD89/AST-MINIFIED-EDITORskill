const chalk = require('chalk');

class Output {
  static success(message) {
    console.log(chalk.green('\u2713 ' + message));
  }

  static error(message) {
    console.error(chalk.red('\u2717 ' + message));
  }

  static info(message) {
    console.log(chalk.blue('\u2139 ' + message));
  }

  static warn(message) {
    console.log(chalk.yellow('\u26A0 ' + message));
  }

  static table(data) {
    console.table(data);
  }

  static json(data) {
    console.log(JSON.stringify(data, null, 2));
  }

  static diff(changes) {
    if (!changes || changes.length === 0) {
      console.log(chalk.gray('  No changes'));
      return;
    }
    for (const change of changes) {
      const prefix = change.type === 'add' ? '+' : change.type === 'remove' ? '-' : ' ';
      const color = change.type === 'add' ? chalk.green : change.type === 'remove' ? chalk.red : chalk.gray;
      console.log(color('  ' + prefix + ' ' + change.line));
    }
  }
}

module.exports = Output;
