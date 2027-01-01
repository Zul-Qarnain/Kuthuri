import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';
import adapterVercel from '@sveltejs/adapter-vercel';
import adapterCloudflare from '@sveltejs/adapter-cloudflare';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    // ADAPTER selects the deployment target:
    //   (unset) -> node server (default)
    //   static  -> static SPA build with fallback (legacy/static hosting)
    //   vercel  -> Vercel serverless functions
    //   cloudflare -> Cloudflare Pages/Workers
    adapter: (() => {
      switch (process.env.ADAPTER) {
        case 'static':
          return adapterStatic({ fallback: 'index.html' });
        case 'vercel':
          // Pin a Vercel Node runtime: the adapter refuses local builds on
          // unsupported Node versions (e.g. 24) without an explicit runtime.
          return adapterVercel({ runtime: 'nodejs22.x' });
        case 'cloudflare':
          return adapterCloudflare();
        default:
          return adapterNode();
      }
    })()
  }
};

export default config;
