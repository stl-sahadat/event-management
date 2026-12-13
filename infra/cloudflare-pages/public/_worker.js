export default {
  async fetch(request, env) {
    return env.NEXT_WORKER.fetch(request);
  },
};
