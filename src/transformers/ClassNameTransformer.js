const traverse = require('@babel/traverse').default;
const t = require('@babel/types');

class ClassNameTransformer {
  async apply(ast, operation) {
    const { oldClass, newClass, strategy = 'replace' } = operation;
    let count = 0;
    const modifications = [];

    traverse(ast, {
      JSXAttribute(path) {
        if (!t.isJSXIdentifier(path.node.name) || path.node.name.name !== 'className') return;
        if (!t.isStringLiteral(path.node.value)) return;

        const currentValue = path.node.value.value;
        let newValue;

        switch (strategy) {
          case 'replace': newValue = currentValue.replace(oldClass, newClass); break;
          case 'append': newValue = currentValue + ' ' + newClass; break;
          case 'prepend': newValue = newClass + ' ' + currentValue; break;
          case 'exact': newValue = currentValue === oldClass ? newClass : currentValue; break;
          default: newValue = currentValue;
        }

        if (newValue && newValue !== currentValue) {
          path.node.value = t.stringLiteral(newValue);
          count++;
          modifications.push({ oldValue: currentValue, newValue, location: path.node.loc });
        }
      }
    });

    return { type: 'className', count, modifications, strategy };
  }

  async addClassToElements(ast, className, elementTypes) {
    elementTypes = elementTypes || ['div'];
    let count = 0;

    traverse(ast, {
      JSXElement(path) {
        const name = path.node.openingElement.name;
        if (!t.isJSXIdentifier(name) || !elementTypes.includes(name.name)) return;

        const hasClassName = (path.node.openingElement.attributes || []).some(attr =>
          t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name) && attr.name.name === 'className'
        );

        if (!hasClassName) {
          path.node.openingElement.attributes.push(
            t.jsxAttribute(t.jsxIdentifier('className'), t.stringLiteral(className))
          );
          count++;
        }
      }
    });

    return { type: 'addClass', count, className, elementTypes };
  }

  static create(mapping) {
    const t = new ClassNameTransformer();
    t._mapping = mapping;
    t._legacyTransform = true;
    return t;
  }

  transform(ast) {
    if (this._legacyTransform && this._mapping) {
      for (const [from, to] of Object.entries(this._mapping)) {
        this._walk(ast, (node) => {
          if (node.type === 'Literal' && typeof node.value === 'string') {
            if (node.value.includes(from)) {
              node.value = node.value.replace(new RegExp(from, 'g'), to);
            }
          }
        });
      }
    }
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

module.exports = ClassNameTransformer;
