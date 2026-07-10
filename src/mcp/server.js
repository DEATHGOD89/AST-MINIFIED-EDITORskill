const { Server } = require('@modelcontextprotocol/sdk/server');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ErrorCode,
  McpError
} = require('@modelcontextprotocol/sdk/types.js');

const ASTEditor = require('../core/ASTEditor');
const ClassNameTransformer = require('../transformers/ClassNameTransformer');
const BabelParser = require('../core/Parser');
const ValidatorPipeline = require('../core/Validator');
const DiffGenerator = require('../utils/DiffGenerator');

function detectFormat(code) {
  if (!code || code.length < 10) return { format: 'empty', editable: false };

  const trimmed = code.trim();

  if (/^\d+:"/.test(trimmed) || /^\d+I\[/.test(trimmed)) {
    return {
      format: 'rsc-payload',
      editable: false,
      hint: 'This is a React Server Components payload (RSC flight data), not executable JavaScript. Edit the .js chunk files in _next/static/chunks/ instead.'
    };
  }

  if (/"\$S/.test(code) || /"\$L/.test(code) || /"\$F/.test(code)) {
    return {
      format: 'rsc-payload',
      editable: false,
      hint: 'This is a React Server Components payload (RSC flight data), not executable JavaScript.'
    };
  }

  try {
    BabelParser.parse(code);
    return { format: 'javascript', editable: true };
  } catch {
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed);
        return { format: 'json', editable: false, hint: 'This is JSON data, not JavaScript.' };
      } catch (_) { /* not JSON */ }
    }
    if (/<(!DOCTYPE|html|head|body)/i.test(trimmed)) {
      return { format: 'html', editable: false, hint: 'This is HTML, not JavaScript.' };
    }
    return {
      format: 'unknown',
      editable: false,
      hint: 'Cannot parse as JavaScript. This file may not be a JS chunk.'
    };
  }
}

class ASTEditorMCPServer {
  constructor() {
    this.server = new Server(
      { name: 'ast-editor-mcp', version: '2.0.0' },
      { capabilities: { tools: {} } }
    );
    this.setupHandlers();
  }

  setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'parse_code',
          description: 'Parse JavaScript/JSX code into AST and return summary info. Auto-detects RSC payloads and non-JS files.',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'JavaScript/JSX code to parse' }
            },
            required: ['code']
          }
        },
        {
          name: 'find_patterns',
          description: 'Find all className values, function names, and component names in code. Use this first to discover what to edit.',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'JavaScript/JSX code to analyze' },
              search: { type: 'string', description: 'Optional substring to search for in classNames and identifiers (e.g. "card", "btn", "wrapper")' }
            },
            required: ['code']
          }
        },
        {
          name: 'transform_classname',
          description: 'Transform className attributes in JSX code (replace, append, prepend, exact match)',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'JavaScript/JSX code to transform' },
              oldClass: { type: 'string', description: 'Class name to match (substring or exact depending on strategy)' },
              newClass: { type: 'string', description: 'New class name' },
              strategy: {
                type: 'string',
                enum: ['replace', 'append', 'prepend', 'exact'],
                description: 'replace=substring replace, append=add to end, prepend=add to start, exact=only if matches exactly',
                default: 'replace'
              },
              minify: { type: 'boolean', description: 'Minify output (default: true)', default: true }
            },
            required: ['code', 'newClass']
          }
        },
        {
          name: 'batch_transform',
          description: 'Apply multiple class name transformations in a single pass (faster than calling transform_classname multiple times)',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'JavaScript/JSX code to transform' },
              operations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    oldClass: { type: 'string', description: 'Class name to match' },
                    newClass: { type: 'string', description: 'New class name' },
                    strategy: { type: 'string', enum: ['replace', 'append', 'prepend', 'exact'], default: 'replace' }
                  },
                  required: ['newClass']
                },
                description: 'Array of class name transformations to apply'
              },
              minify: { type: 'boolean', description: 'Minify output (default: true)', default: true }
            },
            required: ['code', 'operations']
          }
        },
        {
          name: 'validate_code',
          description: 'Validate JavaScript/JSX code syntax, semantics, and output quality',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'Code to validate' }
            },
            required: ['code']
          }
        },
        {
          name: 'diff_code',
          description: 'Show diff between original and modified code (additions/deletions)',
          inputSchema: {
            type: 'object',
            properties: {
              original: { type: 'string', description: 'Original code' },
              modified: { type: 'string', description: 'Modified code' }
            },
            required: ['original', 'modified']
          }
        },
        {
          name: 'minify_code',
          description: 'Minify JavaScript/JSX code via AST round-trip (strips whitespace/comments)',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'Code to minify' }
            },
            required: ['code']
          }
        },
        {
          name: 'beautify_code',
          description: 'Beautify/format JavaScript/JSX code via AST round-trip (adds readable formatting)',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'Code to beautify' }
            },
            required: ['code']
          }
        },
        {
          name: 'detect_format',
          description: 'Detect file format (JavaScript, RSC payload, JSON, HTML) without crashing. Check this first before other tools.',
          inputSchema: {
            type: 'object',
            properties: {
              code: { type: 'string', description: 'File content to check' },
              fileName: { type: 'string', description: 'Optional filename for better detection hints' }
            },
            required: ['code']
          }
        }
      ]
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'parse_code': return await this.handleParseCode(args);
          case 'find_patterns': return await this.handleFindPatterns(args);
          case 'transform_classname': return await this.handleTransformClassname(args);
          case 'batch_transform': return await this.handleBatchTransform(args);
          case 'validate_code': return await this.handleValidateCode(args);
          case 'diff_code': return await this.handleDiffCode(args);
          case 'detect_format': return await this.handleDetectFormat(args);
          case 'minify_code': return await this.handleMinifyCode(args);
          case 'beautify_code': return await this.handleBeautifyCode(args);
          default:
            throw new McpError(ErrorCode.MethodNotFound, 'Unknown tool: ' + name);
        }
      } catch (error) {
        if (error instanceof McpError) throw error;
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ success: false, error: error.message })
          }],
          isError: true
        };
      }
    });
  }

  _requireJS(code) {
    const info = detectFormat(code);
    if (!info.editable) {
      throw new Error(info.hint + ' (format: ' + info.format + ')');
    }
    return info;
  }

  async handleParseCode(args) {
    const info = this._requireJS(args.code);
    const ast = BabelParser.parse(args.code);
    const nodes = this._countNodes(ast);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          format: info.format,
          nodes,
          type: ast.type,
          programBody: ast.program ? ast.program.body.length : 'unknown',
          hasJSX: args.code.includes('<') && args.code.includes('>')
        }, null, 2)
      }]
    };
  }

  async handleFindPatterns(args) {
    this._requireJS(args.code);
    const ast = BabelParser.parse(args.code);
    const search = (args.search || '').toLowerCase();
    const classNames = new Set();
    const identifiers = new Set();

    const traverse = require('@babel/traverse').default;
    traverse(ast, {
      JSXAttribute(path) {
        const attr = path.node.name;
        if (attr && attr.name === 'className' && path.node.value && path.node.value.value) {
          const val = path.node.value.value;
          classNames.add(val);
          if (search && val.toLowerCase().includes(search)) {
            classNames.add('★ ' + val);
          }
        }
      },
      FunctionDeclaration(path) {
        if (path.node.id) identifiers.add(path.node.id.name);
      },
      VariableDeclarator(path) {
        if (path.node.id && path.node.id.name) identifiers.add(path.node.id.name);
      }
    });

    const filtered = search
      ? [...classNames].filter(c => c.toLowerCase().includes(search) || c.startsWith('★'))
      : [...classNames];

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          classNames: [...new Set(filtered)].slice(0, 200),
          identifiers: [...identifiers].filter(id =>
            !search || id.toLowerCase().includes(search)
          ).slice(0, 100),
          totalClasses: classNames.size,
          hasJSX: classNames.size > 0
        }, null, 2)
      }]
    };
  }

  async handleTransformClassname(args) {
    this._requireJS(args.code);
    const editor = new ASTEditor({ minify: args.minify !== false });
    editor.state.currentCode = args.code;
    await editor.parse();

    const transformer = new ClassNameTransformer();
    const result = await transformer.apply(editor.state.ast, {
      oldClass: args.oldClass || '',
      newClass: args.newClass,
      strategy: args.strategy || 'replace'
    });

    await editor.generate();
    const diff = DiffGenerator.generateSummary(args.code, editor.state.currentCode);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          count: result.count,
          code: editor.state.currentCode,
          diff: {
            changes: diff.changes,
            additions: diff.additions,
            deletions: diff.deletions
          },
          modifications: result.modifications
        }, null, 2)
      }]
    };
  }

  async handleBatchTransform(args) {
    this._requireJS(args.code);
    const editor = new ASTEditor({ minify: args.minify !== false });
    editor.state.currentCode = args.code;
    await editor.parse();

    const transformer = new ClassNameTransformer();
    const allModifications = [];
    let totalCount = 0;

    for (const op of args.operations || []) {
      const result = await transformer.apply(editor.state.ast, {
        oldClass: op.oldClass || '',
        newClass: op.newClass,
        strategy: op.strategy || 'replace'
      });
      totalCount += result.count;
      allModifications.push(...result.modifications);
    }

    await editor.generate();
    const diff = DiffGenerator.generateSummary(args.code, editor.state.currentCode);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          count: totalCount,
          operations: args.operations.length,
          code: editor.state.currentCode,
          diff: {
            changes: diff.changes,
            additions: diff.additions,
            deletions: diff.deletions
          },
          modifications: allModifications
        }, null, 2)
      }]
    };
  }

  async handleValidateCode(args) {
    const info = detectFormat(args.code);
    if (!info.editable) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            success: true,
            valid: false,
            format: info.format,
            error: info.hint
          }, null, 2)
        }]
      };
    }

    const validator = new ValidatorPipeline();
    try {
      const results = await validator.validate(args.code);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            success: true,
            valid: true,
            results: results.map(r => ({
              type: r.type,
              valid: r.valid,
              critical: r.critical,
              warnings: r.warnings || [],
              errors: r.errors || []
            }))
          }, null, 2)
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            success: true,
            valid: false,
            error: error.message
          }, null, 2)
        }]
      };
    }
  }

  async handleDiffCode(args) {
    const diff = DiffGenerator.generateSummary(args.original, args.modified);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          changes: diff.changes,
          additions: diff.additions,
          deletions: diff.deletions,
          lines: diff.lines.filter(l => l.type !== 'keep').slice(0, 100)
        }, null, 2)
      }]
    };
  }

  async handleDetectFormat(args) {
    const info = detectFormat(args.code);
    const hintFromName = args.fileName
      ? (!args.fileName.endsWith('.js') && !args.fileName.endsWith('.jsx')
        ? ' (filename: ' + args.fileName + ' does not end with .js)'
        : '')
      : '';
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          format: info.format,
          editable: info.editable,
          hint: (info.hint || '') + hintFromName
        }, null, 2)
      }]
    };
  }

  async handleMinifyCode(args) {
    this._requireJS(args.code);
    const editor = new ASTEditor({ minify: true });
    editor.state.currentCode = args.code;
    await editor.parse();
    await editor.generate();

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          code: editor.state.currentCode,
          originalSize: args.code.length,
          minifiedSize: editor.state.currentCode.length,
          savings: ((1 - editor.state.currentCode.length / args.code.length) * 100).toFixed(1) + '%'
        }, null, 2)
      }]
    };
  }

  async handleBeautifyCode(args) {
    this._requireJS(args.code);
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = args.code;
    await editor.parse();
    await editor.generate();

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          code: editor.state.currentCode,
          originalSize: args.code.length,
          beautifiedSize: editor.state.currentCode.length
        }, null, 2)
      }]
    };
  }

  _countNodes(ast) {
    let count = 0;
    const traverse = require('@babel/traverse').default;
    traverse(ast, { enter() { count++; } });
    return count;
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('AST Editor MCP server running on stdio');
  }
}

const server = new ASTEditorMCPServer();
server.run().catch(console.error);

module.exports = ASTEditorMCPServer;
