# Architecture

```
Input Code
    |
    v
+-------------+
|   Parser    |  Babel (primary) -> Acorn (fallback) -> Heuristic fix (last resort)
+------+------+
       | AST
       v
+-------------+
|  Detectors  |  Card/Pattern/Heuristic detection
+------+------+
       |
       v
+-----------------+
|  Transformers   |  Class/Element/Props transformations
+--------+--------+
         |
         v
+-------------+
|  Generator  |  Babel generator (beautified or minified)
+------+------+
       | Code
       v
+-------------+
|  Validator  |  Syntax -> Semantic -> Runtime -> Output
+------+------+
       |
       v
+-------------+
|    Save     |  Backup -> Write -> Metrics
+-------------+
```

## Layers
1. **Parsing** — Babel parser with full JSX/TypeScript plugin support
2. **Detection** — Find components via heuristic scoring
3. **Transformation** — Modify AST nodes with strategies
4. **Generation** — Output beautified or minified code
5. **Validation** — Multi-layer: syntax, semantic, runtime, output
6. **Persistence** — Backup/restore with versioning
