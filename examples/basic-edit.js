const ASTEditor = require('../src/core/ASTEditor');
const ClassNameTransformer = require('../src/transformers/ClassNameTransformer');

async function main() {
  const code = 'function App() { return <div className="old-container">Hello</div>; }';

  const editor = new ASTEditor({ minify: false });
  editor.state.currentCode = code;
  await editor.parse();

  const transformer = new ClassNameTransformer();
  const t = await transformer.apply(editor.state.ast, {
    oldClass: 'old-container',
    newClass: 'new-container',
    strategy: 'replace'
  });

  await editor.generate();

  console.log('Before: ' + code);
  console.log('After:  ' + editor.state.currentCode);
  console.log('Modified: ' + t.count + ' className(s)');
}

main().catch(console.error);
