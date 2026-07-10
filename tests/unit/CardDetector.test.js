const assert = require('chai').assert;
const BabelParser = require('../../src/core/Parser');
const CardDetector = require('../../src/detectors/CardDetector');

describe('CardDetector', function() {
  it('should detect card by className', function() {
    const code = 'function App() { return <div className="card premium">Content</div>; }';
    const ast = BabelParser.parse(code);
    const cards = CardDetector.detect(ast);
    assert.isAtLeast(cards.length, 1);
    assert.strictEqual(cards[0].metadata.className, 'card premium');
  });

  it('should detect card by component name', function() {
    const code = 'function CardComponent() { return <div>Content</div>; }';
    const ast = BabelParser.parse(code);
    const cards = CardDetector.detect(ast);
    assert.isAtLeast(cards.length, 1);
    assert.strictEqual(cards[0].name, 'CardComponent');
  });

  it('should detect card with useGSAP', function() {
    const code = 'function App() { useGSAP(() => {}); return <div>Content</div>; }';
    const ast = BabelParser.parse(code);
    const cards = CardDetector.detect(ast);
    assert.isAtLeast(cards.length, 1);
  });

  it('should detect card with video element', function() {
    const code = 'function VideoCard() { return <div><video src="test.mp4"></video></div>; }';
    const ast = BabelParser.parse(code);
    const cards = CardDetector.detect(ast);
    assert.isAtLeast(cards.length, 1);
  });

  it('should return empty for non-card code', function() {
    const code = 'function helper(a, b) { return a + b; }';
    const ast = BabelParser.parse(code);
    const cards = CardDetector.detect(ast);
    assert.strictEqual(cards.length, 0);
  });

  it('should extract card metadata', function() {
    const code = 'function App() { useGSAP(() => {}); return <div className="card"><video src="x.mp4"></video></div>; }';
    const ast = BabelParser.parse(code);
    const cards = CardDetector.detect(ast);
    assert.isAtLeast(cards.length, 1);
    const card = cards[0];
    assert.isTrue(card.metadata.hasUseGSAP);
    assert.isTrue(card.metadata.hasVideo);
  });
});
