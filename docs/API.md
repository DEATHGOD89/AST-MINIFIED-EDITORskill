# API Reference

## Core

### `ASTEditor(config)`
- `new ASTEditor(config)` — Create editor with config
- `editor.load(filePath)` — Load and parse file
- `editor.parse()` — Parse current code into AST
- `editor.transform(operations)` — Apply transformations
- `editor.generate()` — Generate code from AST
- `editor.validate()` — Run validation pipeline
- `editor.save(outputPath)` — Save changes to disk
- `editor.createBackup(path)` — Create backup
- `editor.restoreBackup(index)` — Restore from backup
- `editor.getDiff()` — Get diff summary
- `editor.getMetrics()` — Get performance metrics
- `editor.countNodes()` — Count AST nodes

### `Parser`
- `Parser.parse(code)` — Parse with Babel (JSX/TS)
- `Parser.parseWithRecovery(code)` — Parse with fallback chain
- `Parser.parseAcorn(code)` — Parse with Acorn
- `Parser.fixCommonErrors(code)` — Fix syntax errors heuristically

### `Generator`
- `Generator.generate(ast, opts)` — Generate beautified code
- `Generator.generateMinified(ast)` — Generate minified code
- `Generator.generateWithSourceMap(ast, code)` — Generate with source map

### `Validator`
- `new ValidatorPipeline(config)` — Create validator pipeline
- `validator.validate(code)` — Run all validators
- `validator.getAll()` — Get validator instances

## Detectors

### `CardDetector(options)`
- `detector.detect(ast, patterns?)` — Find card components
- `CardDetector.detect(ast)` — Static shorthand

### `PatternDetector.detect(ast, pattern)` — Search by AST pattern
### `HeuristicDetector` — Rule-based detection engine

## Transformers

### `ClassNameTransformer`
- `transformer.apply(ast, op)` — Apply className transform
- `transformer.addClassToElements(ast, name, types)` — Add class to elements

## AI

### `AIIntegration(config)`
- `ai.editWithAI(code, request, context?)` — AI-powered code edit
