class HeuristicDetector {
  constructor(rules = []) {
    this.rules = rules;
  }

  detect(ast) {
    const results = [];
    this._walk(ast, (node) => {
      for (const rule of this.rules) {
        if (rule.match(node)) results.push({ node, rule: rule.name });
      }
    });
    return results;
  }

  addRule(rule) {
    this.rules.push(rule);
  }

  _walk(node, fn) {
    fn(node);
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
      const child = node[key];
      if (Array.isArray(child)) child.forEach(c => c && typeof c === 'object' && this._walk(c, fn));
      else if (child && typeof child === 'object') this._walk(child, fn);
    }
  }
}

module.exports = HeuristicDetector;
