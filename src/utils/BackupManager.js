const fs = require('fs').promises;
const path = require('path');

class BackupManager {
  constructor(backupDir) {
    this.backupDir = backupDir || '.backups';
    this.versions = [];
  }

  async create(content, filePath) {
    const timestamp = Date.now();
    const basename = filePath ? path.basename(filePath) : 'unknown';
    const backupPath = path.join(this.backupDir, timestamp + '-' + basename);

    await fs.mkdir(this.backupDir, { recursive: true });
    await fs.writeFile(backupPath, content, 'utf8');

    const entry = { path: backupPath, timestamp, basename, content };
    this.versions.push(entry);

    return entry;
  }

  async restore(index) {
    if (index === -1 || index === undefined) index = this.versions.length - 1;
    const entry = this.versions[index];
    if (!entry) throw new Error('Backup not found at index ' + index);
    const content = await fs.readFile(entry.path, 'utf8');
    return { ...entry, content };
  }

  async list() {
    try {
      const files = await fs.readdir(this.backupDir);
      return files.sort().map(f => ({
        name: f,
        path: path.join(this.backupDir, f),
        time: parseInt(f.split('-')[0], 10)
      }));
    } catch { return []; }
  }
}

module.exports = BackupManager;
