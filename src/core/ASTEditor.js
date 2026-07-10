const EventEmitter = require('events');
const fs = require('fs').promises;
const BabelParser = require('./Parser');
const BabelGenerator = require('./Generator');
const ValidatorPipeline = require('./Validator');
const DiffGenerator = require('../utils/DiffGenerator');
const BackupManager = require('../utils/BackupManager');
const ClassNameTransformer = require('../transformers/ClassNameTransformer');
const ElementTransformer = require('../transformers/ElementTransformer');
const PropsTransformer = require('../transformers/PropsTransformer');
const CustomTransformer = require('../transformers/CustomTransformer');
const CardDetector = require('../detectors/CardDetector');
const HeuristicDetector = require('../detectors/HeuristicDetector');
const PatternDetector = require('../detectors/PatternDetector');

class MetricsCollector {
  constructor() {
    this.store = {};
  }

  record(name, data) {
    if (!this.store[name]) {
      this.store[name] = { count: 0, totalTime: 0, last: null };
    }
    this.store[name].count++;
    if (data.duration) this.store[name].totalTime += data.duration;
    this.store[name].last = data;
  }

  getMetrics() {
    const result = {};
    for (const [key, val] of Object.entries(this.store)) {
      result[key] = {
        count: val.count,
        avgTime: val.count > 0 ? (val.totalTime / val.count).toFixed(2) + 'ms' : '0ms',
        last: val.last
      };
    }
    return result;
  }
}

class EditorError extends Error {
  constructor(message) {
    super(message);
    this.name = 'EditorError';
  }
}
class ParseError extends EditorError {}
class TransformError extends EditorError {}
class GenerateError extends EditorError {}
class ValidationError extends EditorError {
  constructor(message, results) {
    super(message);
    this.results = results;
  }
}
class SaveError extends EditorError {}

class ASTEditor extends EventEmitter {
  constructor(config = {}) {
    super();

    this.config = {
      parser: config.parser || 'babel',
      minify: config.minify !== false,
      backup: config.backup !== false,
      validate: config.validate !== false,
      validator: {
        syntax: true,
        semantic: true,
        runtime: false,
        output: true,
        ...(config.validator || {})
      },
      ...config
    };

    this.state = {
      filePath: null,
      originalCode: null,
      currentCode: null,
      ast: null,
      modified: false,
      operations: [],
      backups: [],
      startTime: null,
      endTime: null
    };

    this.backupManager = new BackupManager();
    this.metrics = new MetricsCollector();
    this.validators = new ValidatorPipeline(this.config.validator);
    this.transformers = new Map([
      ['class', new ClassNameTransformer()],
      ['className', new ClassNameTransformer()],
      ['element', new ElementTransformer()],
      ['prop', new PropsTransformer()],
      ['props', new PropsTransformer()],
      ['custom', new CustomTransformer()]
    ]);
    this.detectors = new Map([
      ['card', CardDetector],
      ['pattern', PatternDetector],
      ['heuristic', new HeuristicDetector()]
    ]);
  }

  async load(filePath) {
    const startTime = Date.now();
    this.state.startTime = startTime;

    try {
      this.state.filePath = filePath;
      this.state.originalCode = await fs.readFile(filePath, 'utf8');
      this.state.currentCode = this.state.originalCode;

      await this.parse();

      this.metrics.record('load', {
        filePath,
        size: this.state.currentCode.length,
        duration: Date.now() - startTime
      });

      this.emit('loaded', { filePath, size: this.state.currentCode.length });
      return this;
    } catch (error) {
      this.emit('error', error);
      throw new EditorError(`Failed to load file: ${error.message}`);
    }
  }

  async parse() {
    try {
      const result = BabelParser.parse(this.state.currentCode);
      this.state.ast = result;
      this.state.modified = false;
      return true;
    } catch (error) {
      throw new ParseError(`Failed to parse: ${error.message}`);
    }
  }

  async findPatterns(patterns) {
    const results = [];
    for (const pattern of patterns) {
      const detector = this.detectors ? this.detectors.get(pattern.type) : null;
      if (!detector) continue;
      const matches = await detector.detect(this.state.ast, pattern);
      results.push({ pattern, matches, count: matches.length });
    }
    return results;
  }

  async transform(operations) {
    if (!operations || operations.length === 0) {
      throw new Error('No operations provided');
    }

    const startTime = Date.now();

    if (this.config.backup) {
      await this.createBackup();
    }

    const results = [];

    try {
      for (const operation of operations) {
        const transformer = this.transformers ? this.transformers.get(operation.type) : null;
        if (!transformer) continue;

        const result = await transformer.apply(this.state.ast, operation);
        results.push(result);

        this.state.modified = true;
        this.state.operations.push({ operation, result, timestamp: new Date() });

        this.emit('transformed', { operation, result });
      }

      await this.generate();

      if (this.config.validator && this.config.validator.semantic !== false) {
        await this.validateSemantic();
      }

      this.metrics.record('transform', {
        operations: operations.length,
        duration: Date.now() - startTime,
        success: true
      });

      return results;
    } catch (error) {
      if (this.config.backup) {
        await this.restoreBackup();
      }
      this.emit('error', error);
      throw new TransformError(`Transform failed: ${error.message}`);
    }
  }

  async generate() {
    try {
      this.state.currentCode = BabelGenerator.generate(this.state.ast, {
        compact: this.config.minify,
        minified: this.config.minify,
        retainLines: !this.config.minify,
        comments: this.config.minify ? false : true
      });
      return this.state.currentCode;
    } catch (error) {
      throw new GenerateError(`Failed to generate: ${error.message}`);
    }
  }

  async validate() {
    const results = [];
    const criticalErrors = [];

    for (const validator of this.validators.getAll()) {
      const result = await validator.validate(this.state.currentCode);
      results.push(result);

      if (!result.valid && validator.isCritical) {
        criticalErrors.push(result);
      }
    }

    if (criticalErrors.length > 0) {
      throw new ValidationError(
        'Validation failed: ' + criticalErrors.map(e => e.error).join(', '),
        results
      );
    }

    return results;
  }

  async validateSemantic() {
    for (const validator of this.validators.getAll()) {
      if (validator.constructor.name === 'SemanticValidator') {
        return validator.validate(this.state.currentCode);
      }
    }
    return { valid: true };
  }

  async save(outputPath) {
    if (!this.state.modified) {
      throw new Error('No changes to save');
    }

    const startTime = Date.now();
    const targetPath = outputPath || this.state.filePath;

    await this.validate();

    if (this.config.backup) {
      await this.createBackup(targetPath + '.backup');
    }

    await fs.writeFile(targetPath, this.state.currentCode, 'utf8');

    this.state.endTime = Date.now();
    this.state.backups = [];

    this.metrics.record('save', {
      path: targetPath,
      size: this.state.currentCode.length,
      duration: Date.now() - startTime
    });

    this.emit('saved', { path: targetPath, size: this.state.currentCode.length });

    return {
      path: targetPath,
      size: this.state.currentCode.length,
      timestamp: new Date()
    };
  }

  async createBackup(path) {
    const backup = {
      code: this.state.currentCode,
      timestamp: new Date(),
      path: path || (this.state.filePath ? this.state.filePath + '.backup.' + Date.now() : null)
    };

    this.state.backups.push(backup);

    if (backup.path) {
      await fs.writeFile(backup.path, backup.code, 'utf8');
    }

    return backup;
  }

  async restoreBackup(index) {
    if (index === undefined || index === null) index = this.state.backups.length - 1;
    if (this.state.backups.length === 0) {
      throw new Error('No backups available');
    }
    if (index < 0) index = this.state.backups.length + index;
    if (index < 0 || index >= this.state.backups.length) {
      throw new Error('Invalid backup index: ' + index);
    }
    const backup = this.state.backups[index];
    this.state.currentCode = backup.code;
    await this.parse();
    this.state.modified = false;
    this.emit('restored', backup);
    return backup;
  }

  getDiff() {
    return DiffGenerator.generateSummary(this.state.originalCode, this.state.currentCode);
  }

  getMetrics() {
    return this.metrics.getMetrics();
  }

  countNodes() {
    if (!this.state.ast) return 0;
    let count = 0;
    const traverse = require('@babel/traverse').default;
    traverse(this.state.ast, { enter() { count++; } });
    return count;
  }

  static create(code) {
    const editor = new ASTEditor();
    editor.state.currentCode = code;
    editor.parse();
    return editor;
  }
}

module.exports = ASTEditor;
module.exports.EditorError = EditorError;
module.exports.ParseError = ParseError;
module.exports.TransformError = TransformError;
module.exports.GenerateError = GenerateError;
module.exports.ValidationError = ValidationError;
module.exports.SaveError = SaveError;
