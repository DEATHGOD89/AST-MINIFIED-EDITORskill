const fs = require('fs');
const path = require('path');

const levels = { debug: 0, info: 1, warn: 2, error: 3 };

class Logger {
  constructor(options = {}) {
    this.level = options.level || 'info';
    this.logFile = options.logFile;
    this.stream = this.logFile
      ? fs.createWriteStream(path.resolve(this.logFile), { flags: 'a' })
      : null;
  }

  debug(msg) { this._log('debug', msg); }
  info(msg) { this._log('info', msg); }
  warn(msg) { this._log('warn', msg); }
  error(msg) { this._log('error', msg); }

  _log(level, msg) {
    if (levels[level] < levels[this.level]) return;
    const entry = '[' + new Date().toISOString() + '] [' + level.toUpperCase() + '] ' + msg;
    if (this.stream) this.stream.write(entry + '\n');
    if (level === 'error') console.error(entry);
    else console.log(entry);
  }

  close() {
    if (this.stream) this.stream.end();
  }
}

module.exports = Logger;
