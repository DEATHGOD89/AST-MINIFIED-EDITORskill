const diff = require('diff');

class DiffGenerator {
  static generate(oldCode, newCode) {
    return diff.diffLines(oldCode, newCode);
  }

  static generateSummary(oldCode, newCode) {
    const changes = diff.diffLines(oldCode, newCode);
    let additions = 0;
    let deletions = 0;
    let lineNum = 1;
    const lines = [];

    for (const change of changes) {
      const count = change.count || 1;
      if (change.added) additions += count;
      else if (change.removed) deletions += count;

      const chunk = change.value.split('\n').filter(l => l !== '');
      for (const line of chunk) {
        lines.push({
          type: change.added ? 'add' : change.removed ? 'remove' : 'keep',
          line,
          lineNum
        });
        if (!change.removed) lineNum++;
      }
    }

    return {
      differences: changes,
      changes: additions + deletions,
      additions,
      deletions,
      lines,
      original: { length: oldCode.length },
      modified: { length: newCode.length }
    };
  }
}

module.exports = DiffGenerator;
