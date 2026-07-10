const assert = require('chai').assert;
const fs = require('fs');
const path = require('path');
const ASTEditor = require('../../src/core/ASTEditor');
const CardDetector = require('../../src/detectors/CardDetector');
const ClassNameTransformer = require('../../src/transformers/ClassNameTransformer');

describe('Full Pipeline Integration', function() {
  const testFile = path.resolve(__dirname, '../fixtures/test_component.js');
  const outputFile = path.resolve(__dirname, '../fixtures/test_output.js');

  before(function() {
    const code = `
      function Card({ title, content }) {
        useGSAP(() => {
          // animation
        });
        return (
          <div className="card-wrapper">
            <h2 className="card-title">{title}</h2>
            <div className="card-content">{content}</div>
            <video src="promo.mp4" />
          </div>
        );
      }

      function SimpleComponent() {
        return <div>Hello</div>;
      }
    `;
    fs.mkdirSync(path.dirname(testFile), { recursive: true });
    fs.writeFileSync(testFile, code);
  });

  after(function() {
    try { fs.unlinkSync(testFile); } catch {}
    try { fs.unlinkSync(outputFile); } catch {}
  });

  it('should load, detect, transform, validate, and save', async function() {
    const editor = new ASTEditor({ minify: false });

    await editor.load(testFile);
    assert.strictEqual(editor.state.filePath, testFile);

    const cards = CardDetector.detect(editor.state.ast);
    assert.isAtLeast(cards.length, 1);

    const card = cards.find(c => c.name === 'Card');
    assert.isNotNull(card, 'Card component should be found');
    assert.isTrue(card.metadata.hasUseGSAP);
    assert.isTrue(card.metadata.hasVideo);

    const transformer = new ClassNameTransformer();
    const result = await transformer.apply(editor.state.ast, {
      oldClass: 'card-wrapper',
      newClass: 'premium-card',
      strategy: 'replace'
    });
    assert.strictEqual(result.count, 1);

    await transformer.apply(editor.state.ast, {
      oldClass: 'card-title',
      newClass: 'premium-title',
      strategy: 'replace'
    });

    await transformer.apply(editor.state.ast, {
      oldClass: 'card-content',
      newClass: 'premium-content',
      strategy: 'replace'
    });

    await editor.generate();
    assert.include(editor.state.currentCode, 'premium-card');
    assert.notInclude(editor.state.currentCode, 'card-wrapper');

    editor.state.modified = true;
    await editor.save(outputFile);
    assert.isTrue(fs.existsSync(outputFile));

    const saved = fs.readFileSync(outputFile, 'utf8');
    assert.include(saved, 'premium-card');
    assert.include(saved, 'premium-title');
    assert.include(saved, 'premium-content');
    assert.include(saved, 'SimpleComponent');
  });

  it('should compute accurate diff', async function() {
    const editor = new ASTEditor();
    await editor.load(testFile);

    const original = editor.state.currentCode;

    const transformer = new ClassNameTransformer();
    await transformer.apply(editor.state.ast, {
      oldClass: 'card',
      newClass: 'box',
      strategy: 'replace'
    });

    await editor.generate();
    const diff = editor.getDiff();
    assert.isAtLeast(diff.changes, 1);
  });

  it('should collect metrics', async function() {
    const editor = new ASTEditor();
    await editor.load(testFile);

    const transformer = new ClassNameTransformer();
    await transformer.apply(editor.state.ast, {
      oldClass: 'card-wrapper',
      newClass: 'new-wrapper',
      strategy: 'replace'
    });

    await editor.generate();

    const metrics = editor.getMetrics();
    assert.property(metrics, 'load');
    assert.isAtLeast(metrics.load.count, 1);
  });
});
