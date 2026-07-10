const assert = require('chai').assert;
const ASTEditor = require('../../src/core/ASTEditor');
const CardDetector = require('../../src/detectors/CardDetector');
const ClassNameTransformer = require('../../src/transformers/ClassNameTransformer');

describe('ASTEditor', function() {
  it('should parse simple JavaScript', async function() {
    const editor = new ASTEditor();
    editor.state.currentCode = 'const x = 1;';
    await editor.parse();
    assert.isNotNull(editor.state.ast);
    assert.strictEqual(editor.state.ast.type, 'File');
  });

  it('should parse JSX code', async function() {
    const editor = new ASTEditor();
    editor.state.currentCode = 'function App() { return <div>Hello</div>; }';
    await editor.parse();
    assert.isNotNull(editor.state.ast);
  });

  it('should generate code from AST', async function() {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = 'function App() { return <div>Hello</div>; }';
    await editor.parse();
    await editor.generate();
    assert.include(editor.state.currentCode, 'App');
    assert.include(editor.state.currentCode, 'Hello');
  });

  it('should minify output when configured', async function() {
    const editor = new ASTEditor({ minify: true });
    editor.state.currentCode = 'function App() { return <div>Hello</div>; }';
    await editor.parse();
    await editor.generate();
    assert.notInclude(editor.state.currentCode, '\n');
  });

  it('should detect card components', async function() {
    const editor = new ASTEditor();
    editor.state.currentCode = 'function Card() { return <div className="card">Content</div>; }';
    await editor.parse();
    const cards = CardDetector.detect(editor.state.ast);
    assert.isAtLeast(cards.length, 1);
  });

  it('should apply className transformation', async function() {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = 'function App() { return <div className="old">Content</div>; }';
    await editor.parse();

    const transformer = new ClassNameTransformer();
    const result = await transformer.apply(editor.state.ast, {
      oldClass: 'old',
      newClass: 'new',
      strategy: 'replace'
    });

    assert.strictEqual(result.count, 1);
    await editor.generate();
    assert.include(editor.state.currentCode, 'new');
    assert.notInclude(editor.state.currentCode, 'old');
  });

  it('should handle append strategy', async function() {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = 'function App() { return <div className="base">Content</div>; }';
    await editor.parse();

    const transformer = new ClassNameTransformer();
    await transformer.apply(editor.state.ast, {
      newClass: 'extra',
      strategy: 'append'
    });

    await editor.generate();
    assert.include(editor.state.currentCode, 'base extra');
  });

  it('should handle exact match strategy', async function() {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = 'function App() { return <div className="old">Content</div>; }';
    await editor.parse();

    const transformer = new ClassNameTransformer();
    await transformer.apply(editor.state.ast, {
      oldClass: 'old',
      newClass: 'new',
      strategy: 'exact'
    });

    await editor.generate();
    assert.include(editor.state.currentCode, 'new');
  });

  it('should validate code', async function() {
    const editor = new ASTEditor({ validate: true });
    editor.state.currentCode = 'const x = 1;';
    await editor.parse();
    await editor.generate();
    const results = await editor.validate();
    assert.isArray(results);
    results.forEach(r => assert.isTrue(r.valid, 'Validator ' + r.type + ' failed'));
  });

  it('should create backups before transform', async function() {
    const editor = new ASTEditor({ backup: true, minify: false });
    editor.state.currentCode = 'const x = 1;';
    await editor.parse();

    await editor.createBackup();
    assert.strictEqual(editor.state.backups.length, 1);

    editor.state.currentCode = 'const y = 2;';
    await editor.restoreBackup();
    assert.include(editor.state.currentCode, 'x');
  });

  it('should compute diff', async function() {
    const editor = new ASTEditor();
    editor.state.originalCode = 'const x = 1;';
    editor.state.currentCode = 'const y = 2;';
    const diff = editor.getDiff();
    assert.isAtLeast(diff.changes, 1);
    assert.strictEqual(diff.original.length, 12);
  });

  it('should count AST nodes', async function() {
    const editor = new ASTEditor();
    editor.state.currentCode = 'const x = 1; const y = 2;';
    await editor.parse();
    const count = editor.countNodes();
    assert.isAbove(count, 5);
  });

  it('should handle errors gracefully', async function() {
    const editor = new ASTEditor();
    editor.state.currentCode = 'const x = ;';
    try {
      await editor.parse();
      assert.fail('Should have thrown');
    } catch (err) {
      assert.include(err.message, 'Failed to parse');
    }
  });
});
