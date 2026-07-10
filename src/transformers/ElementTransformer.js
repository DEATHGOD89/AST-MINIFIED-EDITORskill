class ElementTransformer {
  constructor(elementMap) {
    this.elementMap = elementMap;
  }

  transform(ast) {
    this._walk(ast, (node) => {
      if (
        node.type === 'JSXElement' &&
        node.openingElement &&
        this.elementMap[node.openingElement.name?.name]
      ) {
        const newName = this.elementMap[node.openingElement.name.name];
        node.openingElement.name.name = newName;
        if (node.closingElement) node.closingElement.name.name = newName;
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

module.exports = ElementTransformer;
