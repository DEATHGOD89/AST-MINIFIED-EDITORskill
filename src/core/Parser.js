const babelParser = require('@babel/parser');
const acorn = require('acorn');
const acornJsx = require('acorn-jsx');

class Parser {
  static parse(code, options = {}) {
    return babelParser.parse(code, {
      sourceType: 'module',
      plugins: Parser.getPlugins(options),
      errorRecovery: true,
      allowImportExportEverywhere: true,
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
      ...options
    });
  }

  static getPlugins(options = {}) {
    const plugins = [
      'jsx',
      'typescript',
      'classProperties',
      'classPrivateProperties',
      'classPrivateMethods',
      'decorators-legacy',
      'dynamicImport',
      'exportDefaultFrom',
      'exportNamespaceFrom',
      'functionBind',
      'functionSent',
      'importAssertions',
      'importMeta',
      'logicalAssignment',
      'moduleBlocks',
      'nullishCoalescingOperator',
      'numericSeparator',
      'objectRestSpread',
      'optionalCatchBinding',
      'optionalChaining',
      'partialApplication',
      'privateIn',
      'recordAndTuple',
      'regexpUnicodeSets',
      'throwExpressions',
      'topLevelAwait',
      ...(options.extraPlugins || [])
    ];

    if (options.includePipelineOperator) {
      plugins.push(['pipelineOperator', { proposal: options.pipelineProposal || 'minimal' }]);
    }

    return plugins;
  }

  static parseWithRecovery(code) {
    try {
      return Parser.parse(code);
    } catch (err) {
      try {
        return Parser.parseAcorn(code);
      } catch (acornErr) {
        const fixed = Parser.fixCommonErrors(code);
        return Parser.parse(fixed);
      }
    }
  }

  static parseAcorn(code, options = {}) {
    const acornParser = acorn.Parser.extend(acornJsx());
    return acornParser.parse(code, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      allowReserved: true,
      allowReturnOutsideFunction: true,
      allowImportExportEverywhere: true,
      locations: true,
      ...options
    });
  }

  static fixCommonErrors(code) {
    let fixed = code;

    const openBrackets = (fixed.match(/[({[]/g) || []).length;
    const closeBrackets = (fixed.match(/[)}\]]/g) || []).length;
    if (openBrackets > closeBrackets) {
      fixed += '}'.repeat(openBrackets - closeBrackets);
    }

    fixed = fixed.replace(/,(\s*[)\]}]|$)/g, '$1');

    const openTags = fixed.match(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g) || [];
    const closeTags = fixed.match(/<\/[a-zA-Z][a-zA-Z0-9]*>/g) || [];
    const selfClosing = fixed.match(/<[a-zA-Z][a-zA-Z0-9]*\s*\/>/g) || [];

    const openNames = openTags.map(t => t.match(/<\s*([a-zA-Z]+)/)[1]);
    const closeNames = closeTags.map(t => t.match(/<\s*\/([a-zA-Z]+)/)[1]);
    const selfNames = selfClosing.map(t => t.match(/<\s*([a-zA-Z]+)/)[1]);

    openNames.forEach((name, i) => {
      if (!closeNames.includes(name) && !selfNames.includes(name)) {
        const remaining = openNames.slice(i + 1).filter(n => n === name);
        const closing = closeNames.filter(n => n === name);
        if (remaining.length >= closing.length) {
          fixed += '</' + name + '>';
        }
      }
    });

    return fixed;
  }
}

module.exports = Parser;
