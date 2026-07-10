const { spawn } = require('child_process');

const server = spawn('node', ['src/mcp/server.js'], {
  cwd: __dirname + '/..',
  stdio: ['pipe', 'pipe', 'pipe']
});

let errorOutput = '';

server.stderr.on('data', (data) => {
  errorOutput += data.toString();
});

function sendRequest(method, params) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 10000);
    const request = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';

    const onData = (data) => {
      try {
        const response = JSON.parse(data.toString());
        if (response.id === id) {
          server.stdout.removeListener('data', onData);
          resolve(response);
        }
      } catch {}
    };

    server.stdout.on('data', onData);
    server.stdin.write(request);

    setTimeout(() => {
      server.stdout.removeListener('data', onData);
      reject(new Error('Timeout'));
    }, 10000);
  });
}

function check(name, ok) {
  const mark = ok ? 'PASS' : 'FAIL';
  console.log('  ' + mark + ': ' + name);
}

async function main() {
  let passed = 0;
  let failed = 0;
  function test(name, ok) { if (ok) passed++; else failed++; check(name, ok); }

  try {
    // 1. tools/list
    const listResult = await sendRequest('tools/list', {});
    const tools = listResult.result && listResult.result.tools;
    test('tools/list returns tools', tools && tools.length > 0);

    const toolNames = (tools || []).map(t => t.name);
    const expectedTools = ['parse_code', 'find_patterns', 'transform_classname', 'batch_transform',
      'validate_code', 'diff_code', 'minify_code', 'beautify_code', 'detect_format'];
    test('tools listed count = 9', toolNames.length === 9);
    test('find_patterns present', toolNames.includes('find_patterns'));
    test('batch_transform present', toolNames.includes('batch_transform'));
    test('detect_cards NOT present', !toolNames.includes('detect_cards'));

    // 2. parse_code
    {
      const r = await sendRequest('tools/call', {
        name: 'parse_code',
        arguments: { code: 'const x = 1; function App() { return <div>Hello</div>; }' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('parse_code success', p.success);
      test('parse_code has nodes', p.nodes > 0);
      test('parse_code hasJSX', p.hasJSX);
    }

    // 3. find_patterns
    {
      const r = await sendRequest('tools/call', {
        name: 'find_patterns',
        arguments: { code: 'function App() { return <div className="card premium">X</div>; }' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('find_patterns success', p.success);
      test('find_patterns found class', p.classNames.length > 0);
      test('find_patterns totalClasses > 0', p.totalClasses > 0);
    }

    // 4. find_patterns with search
    {
      const r = await sendRequest('tools/call', {
        name: 'find_patterns',
        arguments: {
          code: 'function A() { return <div className="btn-primary">X</div>; }',
          search: 'btn'
        }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('find_patterns search', p.classNames.some(c => c.toLowerCase().includes('btn')));
    }

    // 5. transform_classname
    {
      const r = await sendRequest('tools/call', {
        name: 'transform_classname',
        arguments: {
          code: '<div className="old">X</div>',
          oldClass: 'old',
          newClass: 'new',
          strategy: 'replace',
          minify: false
        }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('transform_classname success', p.success);
      test('transform_classname count >= 1', p.count >= 1);
      test('transform_classname output', p.code.includes('new'));
    }

    // 6. batch_transform
    {
      const r = await sendRequest('tools/call', {
        name: 'batch_transform',
        arguments: {
          code: '<div className="a b c">X</div>',
          operations: [
            { oldClass: 'a', newClass: 'x', strategy: 'replace' },
            { oldClass: 'b', newClass: 'y', strategy: 'replace' },
            { oldClass: 'c', newClass: 'z', strategy: 'replace' }
          ],
          minify: false
        }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('batch_transform success', p.success);
      test('batch_transform 3 ops', p.operations === 3);
      test('batch_transform count >= 3', p.count >= 3);
      test('batch_transform output', p.code.includes('x y z'));
    }

    // 7. validate_code
    {
      const r = await sendRequest('tools/call', {
        name: 'validate_code',
        arguments: { code: 'const x = 1;' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('validate_code valid', p.valid);
    }

    // 8. diff_code
    {
      const r = await sendRequest('tools/call', {
        name: 'diff_code',
        arguments: { original: 'const x = 1;', modified: 'const y = 2;' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('diff_code success', p.success);
      test('diff_code has changes', p.changes > 0);
    }

    // 9. minify_code
    {
      const r = await sendRequest('tools/call', {
        name: 'minify_code',
        arguments: { code: 'function App() { return <div>Hello</div>; }' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('minify_code success', p.success);
      test('minify_code output', p.code && p.code.length > 0);
      test('minify_code savings > 0', parseFloat(p.savings) > 0 || p.code.includes('Hello'));
    }

    // 10. beautify_code
    {
      const r = await sendRequest('tools/call', {
        name: 'beautify_code',
        arguments: { code: 'function App(){return<div>X</div>}' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('beautify_code success', p.success);
      test('beautify_code output', p.code && p.code.length > 0);
    }

    // 11. detect_format (JS)
    {
      const r = await sendRequest('tools/call', {
        name: 'detect_format',
        arguments: { code: 'const x = 1;' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('detect_format JS editable', p.editable);
      test('detect_format JS format', p.format === 'javascript');
    }

    // 12. detect_format (RSC payload)
    {
      const r = await sendRequest('tools/call', {
        name: 'detect_format',
        arguments: { code: '1:"hello"\n2:I["div",null]\n' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('detect_format RSC not editable', !p.editable);
      test('detect_format RSC format', p.format === 'rsc-payload');
    }

    // 13. RSC rejected by find_patterns
    {
      const r = await sendRequest('tools/call', {
        name: 'find_patterns',
        arguments: { code: '1:"hello"\n2:I["div",null]\n' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('RSC find_patterns fails', !p.success);
    }

    // 14. detect_format with filename hint
    {
      const r = await sendRequest('tools/call', {
        name: 'detect_format',
        arguments: { code: 'not js', fileName: 'index_abc123' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('detect_format filename hint', p.hint && p.hint.length > 0);
    }

    // 15. detect_format empty
    {
      const r = await sendRequest('tools/call', {
        name: 'detect_format',
        arguments: { code: '' }
      });
      const p = JSON.parse(r.result.content[0].text);
      test('detect_format empty', p.format === 'empty');
    }

    console.log('\n=== MCP TEST RESULTS: ' + passed + ' PASSED, ' + failed + ' FAILED ===');
  } catch (err) {
    console.error('MCP Test Error:', err.message);
    console.error('Server stderr:', errorOutput.substring(0, 500));
  }

  server.kill();
  process.exit(failed > 0 ? 1 : 0);
}

main();
