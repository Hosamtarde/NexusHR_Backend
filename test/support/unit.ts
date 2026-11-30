import { ExecutionContext } from '@nestjs/common';

/**
 * A TypeORM query builder stand-in: every builder method returns the same
 * object, and the terminal methods resolve to the given results. The calls
 * are recorded so a test can check which filters were applied.
 */
export interface ChainStub {
  builder: Record<string, jest.Mock>;
  calls: { method: string; args: unknown[] }[];
  /** Arguments of every call to the given builder method. */
  argsOf(method: string): unknown[][];
}

export function chainStub(results: {
  getRawMany?: unknown[];
  getMany?: unknown[];
  getOne?: unknown;
  getCount?: number;
  getManyAndCount?: [unknown[], number];
}): ChainStub {
  const calls: { method: string; args: unknown[] }[] = [];
  const builder: Record<string, jest.Mock> = {};
  const terminal: Record<string, unknown> = {
    getRawMany: results.getRawMany ?? [],
    getMany: results.getMany ?? [],
    getOne: results.getOne ?? null,
    getCount: results.getCount ?? 0,
    getManyAndCount: results.getManyAndCount ?? [[], 0],
  };
  const proxy: Record<string, jest.Mock> = new Proxy(builder, {
    get(target, prop: string) {
      if (!(prop in target)) {
        target[prop] = jest.fn((...args: unknown[]) => {
          calls.push({ method: prop, args });
          return prop in terminal ? Promise.resolve(terminal[prop]) : proxy;
        });
      }
      return target[prop];
    },
  });
  return {
    builder: proxy,
    calls,
    argsOf: (method) =>
      calls.filter((call) => call.method === method).map((call) => call.args),
  };
}

/** Repository stub whose create/save behave like TypeORM on plain objects. */
export interface RepoStub {
  create: jest.Mock;
  save: jest.Mock;
  insert: jest.Mock;
  find: jest.Mock;
  findOne: jest.Mock;
  findAndCount: jest.Mock;
  count: jest.Mock;
  update: jest.Mock;
  delete: jest.Mock;
  remove: jest.Mock;
  createQueryBuilder: jest.Mock;
  manager: { query: jest.Mock };
}

export function repoStub(): RepoStub {
  return {
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: unknown) => Promise.resolve(value)),
    insert: jest.fn(() => Promise.resolve({})),
    find: jest.fn(() => Promise.resolve([])),
    findOne: jest.fn(() => Promise.resolve(null)),
    findAndCount: jest.fn(() => Promise.resolve([[], 0])),
    count: jest.fn(() => Promise.resolve(0)),
    update: jest.fn(() => Promise.resolve({ affected: 1 })),
    delete: jest.fn(() => Promise.resolve({ affected: 1 })),
    remove: jest.fn((value: unknown) => Promise.resolve(value)),
    createQueryBuilder: jest.fn(),
    manager: { query: jest.fn() },
  };
}

/** Builds an ExecutionContext around a fake HTTP request and response. */
export function httpContext(
  request: Record<string, unknown>,
  response: Record<string, unknown> = {},
  handler: () => void = () => undefined,
  controller: new () => unknown = class {},
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
      getNext: () => undefined,
    }),
    getHandler: () => handler,
    getClass: () => controller,
    getType: () => 'http',
    getArgs: () => [request, response],
    getArgByIndex: (index: number) => [request, response][index],
    switchToRpc: () => {
      throw new Error('not used');
    },
    switchToWs: () => {
      throw new Error('not used');
    },
  } as unknown as ExecutionContext;
}

/** Wait for pending promise callbacks (fire-and-forget calls). */
export function flushPromises(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}
