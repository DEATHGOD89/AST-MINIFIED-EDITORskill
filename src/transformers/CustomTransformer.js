class CustomTransformer {
  constructor(visitor) {
    this.visitor = visitor;
  }

  transform(ast) {
    this._walk(ast, (node, path) => {
      const handler = this.visitor[node.type];
      if (handler) handler(node, path);
    });
    return ast;
  }

  _walk(node, fn, path = []) {
    fn(node, path);
    const keys = Object.keys(node);
    for (const key of keys) {
      if (key === 'parent') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        child.forEach((c, i) => c && typeof c === 'object' && this._walk(c, fn, [...path, key, i]));
      } else if (child && typeof child === 'object') {
        this._walk(child, fn, [...path, key]);
      }
    }
  }
}

module.exports = CustomTransformer;
