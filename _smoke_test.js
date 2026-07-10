const ASTEditor = require('./src/core/ASTEditor');
const ClassNameTransformer = require('./src/transformers/ClassNameTransformer');
const CardDetector = require('./src/detectors/CardDetector');

async function main() {
  let passed = 0;
  let failed = 0;
  function check(name, ok) {
    if (ok) { passed++; console.log('  PASS  ' + name); }
    else { failed++; console.log('  FAIL  ' + name); }
  }

  console.log('Smoke Test: AST-MINIFIED-EDITOR\n');

  // 1. Parse
  try {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = 'const x = 1; function App() { return <div className="test">Hi</div>; }';
    await editor.parse();
    check('Parse JSX', editor.state.ast.type === 'File');
  } catch (e) { check('Parse JSX', false); }

  // 2. Parse with recovery
  try {
    const Parser = require('./src/core/Parser');
    const ast = Parser.parseWithRecovery('const x = 1;');
    check('Parse with recovery', !!ast);
  } catch (e) { check('Parse with recovery', false); }

  // 3. Transform className
  try {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = 'function App() { return <div className="old">C</div>; }';
    await editor.parse();
    const t = new ClassNameTransformer();
    const r = await t.apply(editor.state.ast, { oldClass: 'old', newClass: 'new', strategy: 'replace' });
    await editor.generate();
    check('Transform className', r.count === 1 && editor.state.currentCode.includes('new'));
  } catch (e) { check('Transform className', false); }

  // 4. Batch transform (3 ops)
  try {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = '<div className="a b c">X</div>';
    await editor.parse();
    const t = new ClassNameTransformer();
    await t.apply(editor.state.ast, { oldClass: 'a', newClass: 'x', strategy: 'replace' });
    await t.apply(editor.state.ast, { oldClass: 'b', newClass: 'y', strategy: 'replace' });
    await t.apply(editor.state.ast, { oldClass: 'c', newClass: 'z', strategy: 'replace' });
    await editor.generate();
    check('Batch transform', editor.state.currentCode.includes('x y z'));
  } catch (e) { check('Batch transform', false); }

  // 5. Append strategy
  try {
    const editor = new ASTEditor({ minify: false });
    editor.state.currentCode = '<div className="base">X</div>';
    await editor.parse();
    const t = new ClassNameTransformer();
    await t.apply(editor.state.ast, { newClass: 'extra', strategy: 'append' });
    await editor.generate();
    check('Append strategy', editor.state.currentCode.includes('base extra'));
  } catch (e) { check('Append strategy', false); }

  // 6. Validate
  try {
    const Validator = require('./src/core/Validator');
    const v = new Validator();
    const r = await v.validate('const x = 1;');
    check('Validate', r.length > 0 && r.every(x => x.valid));
  } catch (e) { check('Validate', false); }

  // 7. RSC payload rejection (detect_format-like)
  try {
    const Parser = require('./src/core/Parser');
    let threw = false;
    try { Parser.parse('1:"hello"\n2:I["div",null]\n'); } catch { threw = true; }
    check('RSC payload rejected', threw);
  } catch (e) { check('RSC payload rejected', false); }

  // 8. Diff
  try {
    const Diff = require('./src/utils/DiffGenerator');
    const d = Diff.generateSummary('abc', 'xyz');
    check('Diff generator', d.changes > 0 && d.additions > 0 && d.deletions > 0);
  } catch (e) { check('Diff generator', false); }

  // 9. Card detection
  try {
    const Parser = require('./src/core/Parser');
    const ast = Parser.parse('function Card() { return <div className="card">X</div>; }');
    const cards = CardDetector.detect(ast);
    check('Card detection', cards.length >= 1);
  } catch (e) { check('Card detection', false); }

  // 10. Backup and restore
  try {
    const editor = new ASTEditor();
    editor.state.currentCode = 'const x = 1;';
    await editor.parse();
    await editor.createBackup();
    editor.state.currentCode = 'const y = 2;';
    await editor.restoreBackup();
    check('Backup and restore', editor.state.currentCode.includes('x'));
  } catch (e) { check('Backup and restore', false); }

  // 11. Minify round-trip
  try {
    const editor = new ASTEditor({ minify: true });
    editor.state.currentCode = 'function App() { return <div>Hello</div>; }';
    await editor.parse();
    await editor.generate();
    check('Minify round-trip', !editor.state.currentCode.includes('\n'));
  } catch (e) { check('Minify round-trip', false); }

  // 12. Metrics
  try {
    const editor = new ASTEditor();
    editor.state.currentCode = 'const x = 1;';
    await editor.parse();
    const m = editor.getMetrics();
    check('Metrics collection', typeof m === 'object');
  } catch (e) { check('Metrics collection', false); }

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => { console.error('Smoke test crashed:', e.message); process.exit(1); });
