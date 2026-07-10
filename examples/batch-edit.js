const ASTEditor = require('../src/core/ASTEditor');
const ClassNameTransformer = require('../src/transformers/ClassNameTransformer');

async function main() {
  const files = ['src/Button.js', 'src/Card.js', 'src/Navbar.js'];
  const transformer = new ClassNameTransformer();

  for (const file of files) {
    try {
      const editor = new ASTEditor();
      await editor.load(file);

      await transformer.apply(editor.state.ast, {
        oldClass: 'btn-old',
        newClass: 'btn-new',
        strategy: 'replace'
      });

      await editor.save();
      console.log(`\u2713 Processed ${file}`);
    } catch (err) {
      console.error(`\u2717 Failed ${file}: ${err.message}`);
    }
  }
}

main().catch(console.error);
