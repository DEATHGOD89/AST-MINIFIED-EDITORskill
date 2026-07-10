const ASTEditor = require('../src/core/ASTEditor');
const CardDetector = require('../src/detectors/CardDetector');
const ClassNameTransformer = require('../src/transformers/ClassNameTransformer');

async function main() {
  const editor = new ASTEditor({
    minify: true,
    backup: true,
    validate: true,
    validator: { syntax: true, semantic: true, runtime: false, output: true }
  });

  editor.on('loaded', (info) => console.log('Loaded: ' + info.size + ' bytes'));
  editor.on('transformed', (info) => console.log('Transformed: ' + info.operation.type));
  editor.on('saved', (info) => console.log('Saved to: ' + info.path));
  editor.on('error', (err) => console.error('Error: ' + err.message));

  const filePath = process.argv[2] || './test_input.js';
  const code = 'function Card() { return <div className="card">Content</div>; }';
  const fs = require('fs');
  fs.writeFileSync(filePath, code);

  try {
    await editor.load(filePath);

    const detector = new CardDetector();
    const cards = detector.detect(editor.state.ast);
    console.log('Cards found: ' + cards.length);

    if (cards.length > 0) {
      const transformer = new ClassNameTransformer();
      await transformer.apply(editor.state.ast, {
        oldClass: 'card',
        newClass: 'premium-card',
        strategy: 'replace'
      });

      await editor.generate();
      const diff = editor.getDiff();
      console.log('Changes: ' + diff.changes + ' (' + diff.additions + ' added, ' + diff.deletions + ' removed)');

      await editor.save('test_output.js');

      const output = fs.readFileSync('test_output.js', 'utf8');
      console.log('Output: ' + output);
    }

    console.log('Metrics: ' + JSON.stringify(editor.getMetrics(), null, 2));

    fs.unlinkSync(filePath);
    try { fs.unlinkSync('test_output.js'); } catch {}
  } catch (err) {
    console.error('Failed: ' + err.message);
    try { fs.unlinkSync(filePath); } catch {}
    try { fs.unlinkSync('test_output.js'); } catch {}
  }
}

main();
