# Usage

## CLI

```bash
# Find card components
npx ast-edit find ./chunk.js
npx ast-edit find ./chunk.js --json

# Edit with operation
npx ast-edit edit ./chunk.js '{"type":"class","oldClass":"old","newClass":"new","strategy":"replace"}'

# Validate file
npx ast-edit validate ./chunk.js

# Show diff
npx ast-edit diff ./chunk.js

# AI-powered edit
export OPENAI_API_KEY=sk-...
npx ast-edit ai ./chunk.js --prompt "Change all card classes to premium"

# Show stats
npx ast-edit stats ./chunk.js
```

## Programmatic

```javascript
const ASTEditor = require('./src/core/ASTEditor');
const ClassNameTransformer = require('./src/transformers/ClassNameTransformer');
const CardDetector = require('./src/detectors/CardDetector');

async function main() {
  const editor = new ASTEditor({ minify: true });
  await editor.load('input.js');

  // Find cards
  const cards = CardDetector.detect(editor.state.ast);

  // Transform
  const transformer = new ClassNameTransformer();
  await transformer.apply(editor.state.ast, {
    oldClass: 'card',
    newClass: 'premium-card',
    strategy: 'replace'
  });

  // Generate and save
  await editor.generate();
  await editor.save('output.js');
}
```
