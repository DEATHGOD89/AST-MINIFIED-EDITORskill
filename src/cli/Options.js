class Options {
  static parse(args) {
    const parsed = {
      input: null, output: null, command: null,
      transformer: null, ai: false, batch: false,
      index: null, content: null, save: true, json: false,
      pattern: null, dryRun: false
    };

    let i = 0;
    while (i < args.length) {
      switch (args[i]) {
        case '--input': case '-i': parsed.input = args[++i]; break;
        case '--output': case '-o': parsed.output = args[++i]; break;
        case '--transformer': case '-t': parsed.transformer = args[++i]; break;
        case '--ai': parsed.ai = true; break;
        case '--batch': parsed.batch = true; break;
        case '--index': parsed.index = parseInt(args[++i], 10); break;
        case '--content': parsed.content = args[++i]; break;
        case '--pattern': case '-p': parsed.pattern = args[++i]; break;
        case '--json': case '-j': parsed.json = true; break;
        case '--dry-run': parsed.dryRun = true; break;
        case '--no-save': parsed.save = false; break;
        case 'find': case 'edit': case 'batch': case 'validate': case 'diff': case 'ai': case 'stats':
          parsed.command = args[i]; break;
        default:
          if (!parsed.input) parsed.input = args[i];
          break;
      }
      i++;
    }

    return parsed;
  }

  static usage() {
    return `
Usage: ast-edit <command> [options] [input]

Commands:
  find <file>              Find card components
  edit <file> <op>         Edit file with operation
  batch <file>             Batch edit with operations file
  validate <file>          Validate file syntax
  diff <file>              Show diff from original
  ai <file>                Edit using AI
  stats <file>             Show file statistics

Options:
  -i, --input <file>       Input file
  -o, --output <file>      Output file
  -t, --transformer <t>    Transformer to apply
  -p, --pattern <pattern>  Search pattern
  --index <n>              Card index
  --content <code>         New content
  --ai                     Use AI-powered editing
  --batch                  Process multiple files
  --json, -j               JSON output
  --dry-run                Preview changes without saving
  --no-save                Don't save results
  --help                   Show this help
`;
  }
}

module.exports = Options;
