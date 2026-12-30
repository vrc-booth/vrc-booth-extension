import { flushSync, mount, unmount, type Component } from "svelte";

export async function act<T>(action: () => T | Promise<T>) {
  const result = await action();
  flushSync();
  return result;
}

// Mount through Svelte's client runtime, including when the target is a ShadowRoot.
export function createRoot(target: HTMLElement) {
  let instance: ReturnType<typeof mount> | undefined;
  return {
    render<C extends Record<string, unknown>>(component: Component<C>, props?: C) {
      if (instance) void unmount(instance);
      instance = mount(component, { target, props: props ?? ({} as C) });
    },
    unmount() {
      if (instance) void unmount(instance);
      instance = undefined;
    },
  };
}
export type Root = ReturnType<typeof createRoot>;
