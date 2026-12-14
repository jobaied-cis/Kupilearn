import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Tiny durable JSON document store used by the TypeScript MCP servers.
 * Data lives in KUPI_MCP_DATA_DIR (default ./.kupi-data). Writes are atomic
 * (write temp file, then rename). `memory: true` keeps everything in RAM
 * (tests, and Vercel's read-only filesystem).
 */
export class JsonStore<T> {
  private cache: Record<string, T> | null = null;
  private readonly file: string;

  constructor(
    name: string,
    private readonly opts: { memory?: boolean; dir?: string } = {},
  ) {
    this.file = path.join(opts.dir ?? process.env.KUPI_MCP_DATA_DIR ?? ".kupi-data", `${name}.json`);
  }

  private load(): Record<string, T> {
    if (this.cache) return this.cache;
    if (!this.opts.memory && existsSync(this.file)) {
      try {
        this.cache = JSON.parse(readFileSync(this.file, "utf8")) as Record<string, T>;
        return this.cache;
      } catch {
        // corrupt file: start empty rather than crash the server
      }
    }
    this.cache = {};
    return this.cache;
  }

  private persist(): void {
    if (this.opts.memory) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.cache, null, 2));
    renameSync(tmp, this.file);
  }

  get(key: string): T | undefined {
    return this.load()[key];
  }

  set(key: string, value: T): T {
    this.load()[key] = value;
    this.persist();
    return value;
  }

  values(): T[] {
    return Object.values(this.load());
  }
}
