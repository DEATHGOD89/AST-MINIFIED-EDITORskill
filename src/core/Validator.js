const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const vm = require('vm');

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

class ValidatorPipeline {
  constructor(config = {}) {
    this.config = {
      syntax: true,
      semantic: true,
      runtime: false,
      output: true,
      ...config
    };

    this.validators = [];

    if (this.config.syntax) this.validators.push(new SyntaxValidator());
    if (this.config.semantic) this.validators.push(new SemanticValidator());
    if (this.config.runtime) this.validators.push(new RuntimeValidator());
    if (this.config.output) this.validators.push(new OutputValidator());
  }

  async validate(code) {
    const results = [];
    const criticalErrors = [];

    for (const validator of this.validators) {
      const result = await validator.validate(code);
      results.push(result);

      if (!result.valid && validator.isCritical) {
        criticalErrors.push(result);
      }
    }

    if (criticalErrors.length > 0) {
      throw new ValidationError(
        'Critical validation failed: ' + criticalErrors.map(e => e.error).join(', ')
      );
    }

    return results;
  }

  getAll() {
    return this.validators;
  }
}

class SyntaxValidator {
  isCritical = true;

  async validate(code) {
    try {
      parser.parse(code, {
        sourceType: 'module',
        plugins: ['jsx', 'typescript'],
        errorRecovery: true
      });
      return { valid: true, type: 'syntax' };
    } catch (error) {
      return { valid: false, type: 'syntax', critical: true, error: error.message };
    }
  }
}

class SemanticValidator {
  isCritical = true;

  async validate(code) {
    const errors = [];
    const warnings = [];

    const undefinedVars = this.findUndefinedVariables(code);
    if (undefinedVars.length > 0) {
      warnings.push('Undefined variables: ' + undefinedVars.join(', '));
    }

    const unusedImports = this.findUnusedImports(code);
    if (unusedImports.length > 0) {
      warnings.push('Unused imports: ' + unusedImports.join(', '));
    }

    return {
      valid: errors.length === 0,
      type: 'semantic',
      critical: true,
      errors,
      warnings
    };
  }

  findUndefinedVariables(code) {
    let ast;
    try {
      ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] });
    } catch { return []; }

    const defined = new Set();
    const used = new Set();

    traverse(ast, {
      VariableDeclarator(path) {
        if (path.node.id && path.node.id.name) defined.add(path.node.id.name);
      },
      FunctionDeclaration(path) {
        if (path.node.id) defined.add(path.node.id.name);
      },
      ClassDeclaration(path) {
        if (path.node.id) defined.add(path.node.id.name);
      },
      Identifier(path) {
        if (path.isReferencedIdentifier()) used.add(path.node.name);
      }
    });

    const globals = ['console', 'require', 'module', 'exports', 'window', 'document', 'null', 'true', 'false',
      'setTimeout', 'setInterval', 'clearTimeout', 'Promise', 'Symbol', 'Object', 'Array',
      'String', 'Number', 'Boolean', 'Function', 'Map', 'Set', 'Error', 'RegExp', 'Buffer',
      'process', '__dirname', '__filename', 'global', 'globalThis'];

    return [...used].filter(name => !defined.has(name) && !globals.includes(name));
  }

  findUnusedImports(code) {
    let ast;
    try {
      ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] });
    } catch { return []; }

    const imports = new Set();
    const used = new Set();

    traverse(ast, {
      ImportSpecifier(path) {
        imports.add(path.node.imported ? path.node.imported.name : path.node.local.name);
      },
      ImportDefaultSpecifier(path) {
        imports.add(path.node.local.name);
      },
      Identifier(path) {
        if (path.isReferencedIdentifier()) used.add(path.node.name);
      }
    });

    return [...imports].filter(name => !used.has(name));
  }
}

class RuntimeValidator {
  isCritical = false;

  async validate(code) {
    try {
      const sandbox = {
        console: { log: () => {}, error: () => {}, warn: () => {} },
        React: { createElement: () => ({}), useState: () => [], useEffect: () => {}, useRef: () => ({ current: null }) },
        useGSAP: () => {},
        require: () => ({}),
        setTimeout: (fn) => fn(),
        Promise: Promise,
        module: { exports: {} },
        exports: {}
      };

      vm.createContext(sandbox);
      vm.runInContext(code, sandbox, { timeout: 5000, displayErrors: true });

      return { valid: true, type: 'runtime' };
    } catch (error) {
      return { valid: false, type: 'runtime', critical: false, error: error.message };
    }
  }
}

class OutputValidator {
  isCritical = true;

  async validate(code) {
    const errors = [];

    if (!code || code.length === 0) {
      errors.push('Output is empty');
    }

    if (code.length < 10) {
      errors.push('Output too small, likely corrupted');
    }

    const invalidChars = code.match(/[^\x20-\x7E\n\r\t]/g);
    if (invalidChars && invalidChars.length > 0) {
      errors.push('Found invalid characters: ' + invalidChars.slice(0, 5).join(', '));
    }

    if (!this.hasBalancedBrackets(code)) {
      errors.push('Unbalanced brackets');
    }

    const firstError = errors.length > 0 ? errors[0] : null;
    return { valid: errors.length === 0, type: 'output', critical: true, errors, error: firstError };
  }

  hasBalancedBrackets(code) {
    const stack = [];
    const pairs = { '(': ')', '[': ']', '{': '}' };
    for (const char of code) {
      if (pairs[char]) { stack.push(char); }
      else if (Object.values(pairs).includes(char)) {
        const last = stack.pop();
        if (!last || pairs[last] !== char) return false;
      }
    }
    return stack.length === 0;
  }
}

module.exports = ValidatorPipeline;
module.exports.ValidationError = ValidationError;
