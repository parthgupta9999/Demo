/** @type {import('@remix-run/dev').AppConfig} */
export default {
  serverModuleFormat: "esm",
  serverPlatform: "node",
  future: {
    v2_routeConvention: true,
    v2_errorBoundary: true,
    v2_meta: true,
  },
};
