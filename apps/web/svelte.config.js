import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    // ADAPTER=static -> static SPA build with SPA fallback (Tauri shell);
    // default -> node server adapter.
    adapter:
      process.env.ADAPTER === 'static'
        ? adapterStatic({ fallback: 'index.html' })
        : adapterNode()
  }
};

export default config;
