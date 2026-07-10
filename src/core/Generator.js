const babelGenerator = require('@babel/generator').default;
const escodegen = require('escodegen');

class Generator {
  static generate(ast, options = {}) {
    return babelGenerator(ast, {
      retainLines: false,
      compact: false,
      minified: false,
      comments: true,
      ...options
    }).code;
  }

  static generateMinified(ast) {
    return babelGenerator(ast, {
      compact: true,
      minified: true,
      comments: false
    }).code;
  }

  static generateEscodegen(ast, options = {}) {
    return escodegen.generate(ast, {
      format: {
        indent: { style: '  ' },
        quotes: 'single',
        semicolons: true,
        ...options.format
      },
      ...options
    });
  }

  static generateWithSourceMap(ast) {
    return babelGenerator(ast, {
      sourceMaps: true,
      retainLines: true,
      sourceFileName: 'input.js'
    });
  }
}

module.exports = Generator;
