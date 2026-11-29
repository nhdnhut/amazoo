/* Background upkeep for the Node server (see instrumentation-node.ts). The
   import sits inside the runtime check so the edge bundle never includes it. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startUpkeep } = await import('./instrumentation-node');
    startUpkeep();
  }
}
