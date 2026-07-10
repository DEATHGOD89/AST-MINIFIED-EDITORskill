class PatternDetector {
  static detect(ast, pattern) {
    const matches = [];
    this._walk(ast, (node) => {
      if (this._matches(node, pattern)) matches.push(node);
    });
    return matches;
  }

  static _matches(node, pattern) {
    for (const key of Object.keys(pattern)) {
      if (typeof pattern[key] === 'object' && pattern[key] !== null) {
        if (!this._matches(node[key] || {}, pattern[key])) return false;
      } else if (node[key] !== pattern[key]) {
        return false;
      }
    }
    return true;
  }

  static _walk(node, fn) {
    fn(node);
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
      const child = node[key];
      if (Array.isArray(child)) child.forEach(c => c && typeof c === 'object' && this._walk(c, fn));
      else if (child && typeof child === 'object') this._walk(child, fn);
    }
  }
}

module.exports = PatternDetector;
