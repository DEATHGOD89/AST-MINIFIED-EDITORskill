const assert = require('chai').assert;
const ValidatorPipeline = require('../../src/core/Validator');

describe('ValidatorPipeline', function() {
  it('should validate correct syntax', async function() {
    const v = new ValidatorPipeline();
    const results = await v.validate('const x = 1;');
    assert.isArray(results);
    results.forEach(r => assert.isTrue(r.valid, 'Failed: ' + JSON.stringify(r)));
  });

  it('should reject invalid syntax', async function() {
    const v = new ValidatorPipeline();
    try {
      await v.validate('const x = ;');
      assert.fail('Should have thrown');
    } catch (err) {
      assert.include(err.message, 'validation failed');
    }
  });

  it('should detect unbalanced brackets', async function() {
    const v = new ValidatorPipeline({ syntax: false, semantic: false });
    try {
      await v.validate('const x = 1; {');
      assert.fail('Should have thrown');
    } catch (err) {
      assert.include(err.message, 'Unbalanced brackets');
    }
  });

  it('should detect undefined variables', async function() {
    const v = new ValidatorPipeline({ syntax: false, semantic: true, output: false });
    const results = await v.validate('console.log(unknownVar);');
    assert.strictEqual(results.length, 1);
    assert.isTrue(results[0].valid);
    assert.isAtLeast(results[0].warnings.length, 1);
    assert.include(results[0].warnings[0], 'unknownVar');
  });
});
