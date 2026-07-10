const traverse = require('@babel/traverse').default;
const t = require('@babel/types');

class CardDetector {
  constructor(options = {}) {
    this.options = {
      patterns: ['useGSAP', 'card', 'Card', 'video', 'className.*card'],
      threshold: 2,
      ...options
    };
    this.cache = new Map();
  }

  detect(ast, searchPattern) {
    const cacheKey = this._cacheKey(ast, searchPattern);
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);

    const cards = [];
    const patterns = searchPattern || this.options.patterns;

    traverse(ast, {
      FunctionDeclaration: (path) => {
        const result = this.isCard(path, patterns);
        if (result.isCard) cards.push(this.extractCardInfo(path, result));
      },
      FunctionExpression: (path) => {
        const result = this.isCard(path, patterns);
        if (result.isCard) cards.push(this.extractCardInfo(path, result));
      },
      ArrowFunctionExpression: (path) => {
        const result = this.isCard(path, patterns);
        if (result.isCard) cards.push(this.extractCardInfo(path, result));
      },
      ClassDeclaration: (path) => {
        if (this.isCardComponent(path, patterns)) {
          cards.push(this.extractClassInfo(path));
        }
      }
    });

    this.cache.set(cacheKey, cards);
    return cards;
  }

  isCard(path, patterns) {
    let score = 0;
    const detections = [];
    const getAttr = (openingElement, name) => {
      for (const attr of openingElement.attributes) {
        if (t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name) && attr.name.name === name) {
          return attr.value && t.isStringLiteral(attr.value) ? attr.value.value : null;
        }
      }
      return null;
    };

    path.traverse({
      CallExpression(subPath) {
        if (t.isIdentifier(subPath.node.callee) && subPath.node.callee.name === 'useGSAP') {
          score += 3;
          detections.push('useGSAP');
        }
      }
    });

    path.traverse({
      JSXElement(subPath) {
        const name = subPath.node.openingElement.name;
        if (t.isJSXIdentifier(name)) {
          if (name.name === 'div') {
            const cn = getAttr(subPath.node.openingElement, 'className');
            if (cn && cn.includes('card')) { score += 2; detections.push('card-class'); }
          }
          if (name.name === 'video') { score += 1; detections.push('video-element'); }
          if (name.name === 'Card' || name.name.endsWith('Card')) { score += 2; detections.push('card-component'); }
        }
      }
    });

    const code = path.toString();
    for (const pattern of patterns) {
      if (code.includes(pattern)) { score += 0.5; detections.push(pattern); }
    }

    if (path.node.id && path.node.id.name && /card/i.test(path.node.id.name)) {
      score += 1.5;
      detections.push('card-named-function');
    }

    return { isCard: score >= this.options.threshold, score, detections, confidence: Math.min(score / 10, 1) };
  }

  extractCardInfo(path, detectionResult) {
    return {
      type: 'function',
      name: path.node.id ? path.node.id.name : 'anonymous',
      location: {
        start: path.node.loc ? path.node.loc.start : null,
        end: path.node.loc ? path.node.loc.end : null
      },
      code: path.toString(),
      ast: path.node,
      isCard: true,
      confidence: detectionResult ? detectionResult.confidence : 1,
      metadata: {
        hasUseGSAP: this._hasHook(path, 'useGSAP'),
        hasVideo: this._hasElement(path, 'video'),
        className: this._extractClassName(path),
        children: this._extractChildren(path)
      }
    };
  }

  extractClassInfo(path) {
    let hasRender = false;
    let renderBody = null;
    path.traverse({
      ClassMethod(subPath) {
        if (t.isIdentifier(subPath.node.key) && subPath.node.key.name === 'render') {
          hasRender = true;
          renderBody = subPath.node.body;
        }
      }
    });

    return {
      type: 'class',
      name: path.node.id ? path.node.id.name : 'anonymous',
      code: path.toString(),
      ast: path.node,
      isCard: true,
      confidence: 1,
      metadata: { hasRender, renderBody }
    };
  }

  isCardComponent(path, patterns) {
    const code = path.toString();
    for (const pattern of patterns) {
      if (code.includes(pattern)) return true;
    }
    return false;
  }

  _hasHook(path, hookName) {
    let found = false;
    path.traverse({ CallExpression(subPath) { if (t.isIdentifier(subPath.node.callee) && subPath.node.callee.name === hookName) found = true; } });
    return found;
  }

  _hasElement(path, elementName) {
    let found = false;
    path.traverse({ JSXElement(subPath) { const n = subPath.node.openingElement.name; if (t.isJSXIdentifier(n) && n.name === elementName) found = true; } });
    return found;
  }

  _extractClassName(path) {
    let className = null;
    path.traverse({
      JSXAttribute(subPath) {
        if (t.isJSXIdentifier(subPath.node.name) && subPath.node.name.name === 'className' && t.isStringLiteral(subPath.node.value)) {
          className = subPath.node.value.value;
        }
      }
    });
    return className;
  }

  _extractChildren(path) {
    const children = [];
    const extractAttrs = (openingElement) => {
      const attrs = {};
      for (const attr of openingElement.attributes) {
        if (t.isJSXAttribute(attr)) {
          const name = t.isJSXIdentifier(attr.name) ? attr.name.name : null;
          if (name) attrs[name] = attr.value && t.isStringLiteral(attr.value) ? attr.value.value : null;
        }
      }
      return attrs;
    };

    path.traverse({
      JSXElement(subPath) {
        for (const child of (subPath.node.children || [])) {
          if (t.isJSXElement(child)) {
            children.push({ type: child.openingElement.name.name, attributes: extractAttrs(child.openingElement) });
          }
        }
      }
    });
    return children;
  }

  _extractAttrs(openingElement) {
    const attrs = {};
    for (const attr of openingElement.attributes) {
      if (t.isJSXAttribute(attr)) {
        const name = t.isJSXIdentifier(attr.name) ? attr.name.name : null;
        if (name) attrs[name] = attr.value && t.isStringLiteral(attr.value) ? attr.value.value : null;
      }
    }
    return attrs;
  }

  _getAttr(openingElement, name) {
    for (const attr of openingElement.attributes) {
      if (t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name) && attr.name.name === name) {
        return attr.value && t.isStringLiteral(attr.value) ? attr.value.value : null;
      }
    }
    return null;
  }

  _cacheKey(ast, pattern) {
    return JSON.stringify(pattern) + '-' + ast.type;
  }

  static detect(ast) {
    return new CardDetector().detect(ast);
  }
}

module.exports = CardDetector;
