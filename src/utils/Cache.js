class CacheManager {
  constructor(options = {}) {
    this.enabled = options.enabled !== false;
    this.ttl = options.ttl || 3600000;
    this.maxSize = options.maxSize || 100;
    this.store = new Map();
  }

  async get(key) {
    if (!this.enabled) return null;
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > this.ttl) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key, value) {
    if (!this.enabled) return;
    if (this.store.size >= this.maxSize) {
      const oldest = this.store.keys().next().value;
      this.store.delete(oldest);
    }
    this.store.set(key, { value, timestamp: Date.now() });
  }

  async invalidate(key) {
    this.store.delete(key);
  }

  async clear() {
    this.store.clear();
  }

  get size() {
    return this.store.size;
  }
}

module.exports = CacheManager;
