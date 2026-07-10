const AIIntegration = require('../src/ai/AIIntegration');
const fs = require('fs');

async function main() {
  const ai = new AIIntegration({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'gpt-4'
  });

  const code = `
function Welcome({ name }) {
  return <h1>Hello, {name}</h1>;
}
`;

  const result = await ai.editWithAI(
    code,
    'Change all h1 elements to h2 and add a className prop "title"'
  );

  console.log('AI Result:');
  console.log(JSON.stringify(result, null, 2));

  if (result.success && result.code) {
    console.log('\nTransformed code:');
    console.log(result.code);
  }
}

main().catch(console.error);
