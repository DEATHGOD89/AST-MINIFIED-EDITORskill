class PropsTransformer {
  constructor(propMap) {
    this.propMap = propMap;
  }

  transform(ast) {
    this._walk(ast, (node) => {
      if (node.type === 'JSXAttribute' && this.propMap[node.name?.name]) {
        node.name.name = this.propMap[node.name.name];
      }
    });
    return ast;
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

module.exports = PropsTransformer;
